import {
  calculateAgentFee,
  calculateAnnualAmortization,
  calculateMatchdayRevenue,
  getNationSponsorCap,
} from './finances';
import { Club, League, Player } from './types';

export type ScrComplianceStatus = 'Compliant' | 'LuxuryTax' | 'RedZone';

export interface ScrComplianceReport {
  thresholdPct: number; // 70 (UEFA European comp) or 85 (Domestic only)
  redZonePct: number; // thresholdPct + 15
  annualWages: number;
  annualAmortization: number;
  agentFees: number;
  annualOperatingRevenue: number;
  netDisposalProfitForScr: number;
  squadCost: number;
  relevantRevenue: number;
  scrPct: number;
  pendingInstallmentsTotal: number;
  installmentsDebtRatio: number;
  ssrInsolvent: boolean;
  status: ScrComplianceStatus;
  projectedFine: number;
  projectedPointsDeduction: number;
  transferEmbargo: boolean;
  headCoachWage?: number;
  isExemptUnder30mStaff?: boolean;
  significantBreach?: boolean;
}

export interface ScrDeltaInput {
  additionalAnnualWage?: number;
  additionalAmortization?: number;
  additionalAgentFee?: number;
  additionalInstallments?: number;
  additionalCashOutflow?: number;
}

/**
 * Computes live UEFA (70%) / Domestic Premier League (85%) Squad Cost Ratio (SCR)
 * and Sustainability & Systemic Resilience (SSR) solvency check.
 */
export function computeClubScrReport(
  club: Club,
  clubPlayers: Player[],
  league?: League,
  delta?: ScrDeltaInput
): ScrComplianceReport {
  const thresholdPct = club.isInEuropeanCompetition ? 70 : 85;
  const redZonePct = thresholdPct + 15;

  const annualWages =
    clubPlayers.reduce((sum, p) => {
      const share = p.onLoanFromClubId ? 0.6 : p.loanToClubId ? 0.4 : 1.0;
      return sum + p.wageWeekly * 52 * share;
    }, 0) + (delta?.additionalAnnualWage ?? 0);

  const playerAmortSum = clubPlayers.reduce((sum, p) => sum + (p.annualAmortization ?? 0), 0);
  const annualAmortization =
    Math.max(playerAmortSum, club.finances.seasonAmortizationTotal ?? 0) +
    (delta?.additionalAmortization ?? 0);

  const agentFees =
    (club.finances.seasonAgentFeesTotal ?? 0) + (delta?.additionalAgentFee ?? 0);

  const sponsorCap = getNationSponsorCap(league?.country);
  const annualSponsor = Math.min(club.finances.weeklySponsorIncome * 52, sponsorCap);
  const annualTv =
    (club.finances.weeklyTvIncome + Math.round((league?.prestige ?? 72) * 1200)) * 52;
  const { gateRevenue: perHomeGate } = calculateMatchdayRevenue(club, false, false);
  const homeMatchCount = league && league.standings.length > 0 ? Math.max(15, league.standings.length - 1) : 19;
  const annualOperatingRevenue = Math.max(
    5_000_000,
    annualSponsor + annualTv + perHomeGate * homeMatchCount
  );

  const netDisposalProfitForScr = Math.max(0, club.finances.seasonNetDisposalProfit ?? 0);
  const relevantRevenue = annualOperatingRevenue + netDisposalProfitForScr;
  const squadCost = annualWages + annualAmortization + agentFees;
  const scrPct = Math.round((squadCost / Math.max(1, relevantRevenue)) * 1000) / 10;

  const existingInstallments = (club.finances.installmentsDue ?? []).reduce(
    (s, inst) => s + inst.amount,
    0
  );
  const pendingInstallmentsTotal = existingInstallments + (delta?.additionalInstallments ?? 0);
  const installmentsDebtRatio =
    Math.round((pendingInstallmentsTotal / Math.max(1, relevantRevenue)) * 1000) / 1000;

  const projectedBalance = club.finances.balance - (delta?.additionalCashOutflow ?? 0);
  const ssrInsolvent =
    projectedBalance < -relevantRevenue * 0.25 || installmentsDebtRatio > 1.0;

  let status: ScrComplianceStatus = 'Compliant';
  let projectedFine = 0;
  let projectedPointsDeduction = 0;
  let transferEmbargo = false;

  if (scrPct > redZonePct || ssrInsolvent) {
    status = 'RedZone';
    const overageRatio = Math.max(0, (scrPct - thresholdPct) / 100);
    projectedFine = Math.round(relevantRevenue * overageRatio * 0.35);
    projectedPointsDeduction = 6 + Math.max(0, Math.floor((scrPct - redZonePct) / 5));
    transferEmbargo = true;
  } else if (scrPct > thresholdPct) {
    status = 'LuxuryTax';
    const overage = ((scrPct - thresholdPct) / 100) * relevantRevenue;
    projectedFine = Math.round(overage * 0.25);
  }

  const headCoachWage =
    club.financialLedger?.headCoachAnnualWageEur ?? Math.round(club.prestige * 42_000);
  const isExemptUnder30mStaff =
    club.financialLedger?.isExemptUnder30mStaff ?? annualWages + headCoachWage < 30_000_000;
  const priorBreaches = club.financialLedger?.priorScrBreaches3y ?? 0;
  const significantBreach =
    !isExemptUnder30mStaff &&
    (scrPct > 90 ||
      (scrPct > 80 && priorBreaches >= 1) ||
      (scrPct > 70 && priorBreaches >= 2));

  return {
    thresholdPct,
    redZonePct,
    annualWages: Math.round(annualWages),
    annualAmortization: Math.round(annualAmortization),
    agentFees: Math.round(agentFees),
    annualOperatingRevenue: Math.round(annualOperatingRevenue),
    netDisposalProfitForScr: Math.round(netDisposalProfitForScr),
    squadCost: Math.round(squadCost),
    relevantRevenue: Math.round(relevantRevenue),
    scrPct,
    pendingInstallmentsTotal: Math.round(pendingInstallmentsTotal),
    installmentsDebtRatio,
    ssrInsolvent,
    status,
    projectedFine,
    projectedPointsDeduction,
    transferEmbargo,
    headCoachWage,
    isExemptUnder30mStaff,
    significantBreach,
  };
}

/**
 * Pre-bid compliance gate preventing clubs (AI or User) from completing deals
 * that push SCR into the Red Zone or create unsustainable installment debt > 100% revenue.
 */
export function canClubAffordTransferScr(
  club: Club,
  clubPlayers: Player[],
  league: League | undefined,
  upfrontCash: number,
  totalFee: number,
  annualWage: number,
  contractYears: number,
  deferredAmount: number
): { allowed: boolean; report: ScrComplianceReport; reason?: string } {
  const agentFee = calculateAgentFee(totalFee, annualWage);
  const totalCashNow = upfrontCash + agentFee;

  if (club.finances.transferBudget < upfrontCash) {
    return {
      allowed: false,
      report: computeClubScrReport(club, clubPlayers, league),
      reason: 'Insufficient transfer budget for upfront cash component.',
    };
  }
  if (club.finances.balance - totalCashNow < -5_000_000 && club.finances.balance < totalCashNow) {
    return {
      allowed: false,
      report: computeClubScrReport(club, clubPlayers, league),
      reason: 'SSR solvency check failed: insufficient club cash liquidity for upfront + agent fee.',
    };
  }

  const additionalAmortization = calculateAnnualAmortization(totalFee, contractYears);
  const projected = computeClubScrReport(club, clubPlayers, league, {
    additionalAnnualWage: annualWage,
    additionalAmortization,
    additionalAgentFee: agentFee,
    additionalInstallments: deferredAmount,
    additionalCashOutflow: totalCashNow,
  });

  if (projected.installmentsDebtRatio > 1.0) {
    return {
      allowed: false,
      report: projected,
      reason: `Blocked by SSR rule: future installments (${(projected.installmentsDebtRatio * 100).toFixed(0)}% of revenue) would exceed 100% annual revenue.`,
    };
  }

  if (projected.scrPct > projected.redZonePct) {
    return {
      allowed: false,
      report: projected,
      reason: `Blocked by SCR rule (${projected.scrPct}% > Red Zone ${projected.redZonePct}% under ${projected.thresholdPct}% cap).`,
    };
  }

  return { allowed: true, report: projected };
}
