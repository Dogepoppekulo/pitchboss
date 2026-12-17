import { calculateAgentFee, calculateAnnualAmortization, calculateMatchdayRevenue, getNationSponsorCap } from './finances';
import { Club, League, Player, PositionGroup, getPositionGroup } from './types';

export interface PlayerAccountingAsset {
  playerId: string;
  acquisitionFeeEur: number;
  contractYearsRemaining: number;
  amortizationYearsCap5: number;
  annualAmortizationEur: number;
  remainingBookValueEur: number;
  annualGrossWageEur: number;
  agentFeeAmortizedEur: number;
  isOnPreviousUefaListA: boolean;
  isAcademyGraduate: boolean;
}

export interface ClubFinancialLedger {
  clubId: string;
  fiscalYearCloseMonth: 6;
  bankBalanceEur: number;
  overduePayablesEur: number;
  oldestOverdueDays: number;
  rolling36mTransferProfitLossEur: number;
  rolling36mImpairmentEur: number;
  adjustedOperatingRevenue12mEur: number;
  squadCostNumerator12mEur: number;
  footballEarnings3yEur: number;
  equityInjections3yEur: number;
  relatedPartyExcludedProfitEur: number;
  isExemptUnder30mStaff: boolean;
  netLoanBalance12mEur?: number;
  headCoachAnnualWageEur?: number;
  previousUefaListAPlayerIds?: string[];
  priorScrBreaches3y?: number;
  lastSolvencyCheckDate?: string;
  uefaPrizeDisbursementSuspended?: boolean;
}

export interface SettlementAgreementState {
  clubId: string;
  signedDateISO: string;
  durationYears: 2 | 3 | 4;
  currentSeasonIndex: number;
  annualDeficitTargetsEur: number[];
  unconditionalFineEur: number;
  conditionalFineRemainingEur: number;
  breachToleranceEur: number;
  listATransferBalanceRule: 'NONE' | 'CONDITIONAL' | 'UNCONDITIONAL';
  listACostSavingsFactorOnProfit: number;
  listACostSavingsMultiplier?: number;
  lastIntermediateBreachEur?: number;
  exclusionWindowSeasonsRemaining?: number;
  pendingExclusionSeasons: number;
  earlyExitEligible: boolean;
  active?: boolean;
  summaryNote?: string;
}

export type GentlemanAgreementType =
  | 'VERBAL_EXIT_PRICE'
  | 'EXIT_ON_UCL_CLUB_BID'
  | 'PLAYING_TIME_FLOOR'
  | 'RENEWAL_COMMITMENT'
  | 'CLUB_NON_AGGRESSION_PACT'
  | 'INFORMAL_LOAN_BUY_INTENT';

export type AgreementStatus =
  | 'ACTIVE'
  | 'CONDITION_MET_AWAITING_PLAYER'
  | 'FULFILLED'
  | 'WAIVED_BY_PLAYER_REJECTION'
  | 'EXPIRED_STAFF_CHANGE'
  | 'BROKEN_BY_CLUB';

export interface GentlemanAgreement {
  id: string;
  type: GentlemanAgreementType;
  clubId: string;
  targetPlayerId?: string;
  targetPositionGroup?: PositionGroup;
  counterpartyClubId?: string;
  agreedPriceEur?: number;
  minMinutesShareRatio?: number;
  createdAtISO: string;
  expiresAtISO: string;
  status: AgreementStatus;
  cohesionImpactWeight: number;
}

export interface ClfsrComplianceSnapshot {
  solvencyOk: boolean;
  overduePayablesEur: number;
  oldestOverdueDays: number;
  art97Aggravator: boolean;
  prizePayoutSuspended: boolean;
  footballEarnings3yEur: number;
  equityInjections3yEur: number;
  stabilityAllowedDeficitEur: number;
  stabilityCompliant: boolean;
  scrPct: number;
  uefaScrCapPct: 70;
  domesticPlScrPct: number | null;
  domesticPlStatus: 'COMPLIANT' | 'LUXURY_WARNING' | 'CRITICAL_BREACH' | null;
  scrMitigatedByFootballEarningsSurplus: boolean;
  isExemptUnder30mStaff: boolean;
  significantScrBreach: boolean;
  numeratorEur: number;
  denominatorEur: number;
  playerWages12mEur: number;
  headCoachWage12mEur: number;
  amortization12mEur: number;
  netLoanBalance12mEur: number;
  agentFees12mEur: number;
  operatingRevenue12mEur: number;
  tradingComponent36mDiv3Eur: number;
  impairment36mDiv3Eur: number;
  listABalanceEur: number;
  listARestricted: boolean;
  listARestrictionLatent: boolean;
  listACostSavingsMultiplier: number;
  daysToJune30Close: number;
}

export interface PreDealComplianceProjection {
  allowed: boolean;
  riskLevel: 'SAFE' | 'WARNING' | 'CRITICAL';
  annualAmortizationEur: number;
  agentFeeEur: number;
  projectedScrPct: number;
  uefaCapPct: number;
  projectedFootballEarnings3yEur: number;
  listATransferBalanceDeltaEur: number;
  projectedListABalanceEur: number;
  warnings: string[];
}

export interface June30CfcbVerdict {
  clubId: string;
  status:
    | 'COMPLIANT'
    | 'EARLY_EXIT'
    | 'SA_ON_TRACK'
    | 'SA_MINOR_BREACH_FINE'
    | 'SA_MAJOR_BREACH_EXCLUSION'
    | 'NEW_SETTLEMENT_OPENED';
  conditionalFineTriggeredEur: number;
  exclusionSeasonsImposed: number;
  updatedLedger: ClubFinancialLedger;
  updatedSettlement?: SettlementAgreementState;
  summary: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function daysUntilJune30Close(currentDateISO: string): number {
  const year = Number(currentDateISO.slice(0, 4));
  const month = Number(currentDateISO.slice(5, 7));
  const closeYear = month <= 6 ? year : year + 1;
  const curMs = Date.parse(`${currentDateISO}T00:00:00Z`);
  const closeMs = Date.parse(`${closeYear}-06-30T00:00:00Z`);
  if (!Number.isFinite(curMs) || !Number.isFinite(closeMs)) return 180;
  return Math.max(0, Math.round((closeMs - curMs) / 86_400_000));
}

/**
 * Builds persistent UEFA Article 94 PlayerAccountingAsset (amortization strictly capped at 5 years;
 * academy graduates carry 0 book value).
 */
export function buildPlayerAccountingAsset(
  player: Player,
  isOnPreviousUefaListA: boolean
): PlayerAccountingAsset {
  const years = clamp(Math.round(player.contractYearsLeft || 3), 1, 8);
  const cap5 = Math.min(years, 5);
  const isAcademy = Boolean(player.isHomegrown);
  const remainingBook = isAcademy ? 0 : Math.max(0, player.bookValue ?? 0);
  const annualAmort = isAcademy
    ? 0
    : calculateAnnualAmortization(remainingBook, cap5);
  const annualGrossWageEur = Math.max(0, Math.round(player.wageWeekly * 52));
  return {
    playerId: player.id,
    acquisitionFeeEur: remainingBook,
    contractYearsRemaining: years,
    amortizationYearsCap5: cap5,
    annualAmortizationEur: annualAmort,
    remainingBookValueEur: remainingBook,
    annualGrossWageEur,
    agentFeeAmortizedEur: Math.round(annualGrossWageEur * 0.05),
    isOnPreviousUefaListA,
    isAcademyGraduate: isAcademy,
  };
}

/**
 * On contract renewal, remainingBookValueEur is spread over Math.min(newContractYears, 5).
 */
export function recalculateBookValueOnRenewal(
  asset: PlayerAccountingAsset,
  newContractYears: number
): PlayerAccountingAsset {
  const cap5 = clamp(Math.round(newContractYears), 1, 5);
  const nextAnnualAmort =
    asset.remainingBookValueEur > 0 ? Math.round(asset.remainingBookValueEur / cap5) : 0;
  return {
    ...asset,
    contractYearsRemaining: Math.max(1, Math.round(newContractYears)),
    amortizationYearsCap5: cap5,
    annualAmortizationEur: nextAnnualAmort,
  };
}

/**
 * Computes net disposal profit/loss; related-party / intra-group transactions yield €0 UEFA credit.
 */
export function computeDisposalGainLoss(
  grossFeeEur: number,
  sellOnPct: number,
  agentFeeEur: number,
  remainingBookValueEur: number,
  isRelatedParty: boolean
): { uefaCreditEur: number; excludedRelatedPartyProfitEur: number } {
  if (grossFeeEur <= 0) return { uefaCreditEur: 0, excludedRelatedPartyProfitEur: 0 };
  const sellOnShare = Math.round((grossFeeEur * clamp(sellOnPct, 0, 50)) / 100);
  const rawGain =
    grossFeeEur - sellOnShare - Math.max(0, agentFeeEur) - Math.max(0, remainingBookValueEur);
  if (isRelatedParty) {
    return {
      uefaCreditEur: 0,
      excludedRelatedPartyProfitEur: Math.max(0, rawGain),
    };
  }
  return {
    uefaCreditEur: rawGain,
    excludedRelatedPartyProfitEur: 0,
  };
}

export function computeAdjustedOperatingRevenue12m(
  club: Club,
  league?: League
): number {
  const sponsorCap = getNationSponsorCap(league?.country);
  const annualSponsor = Math.min(club.finances.weeklySponsorIncome * 52, sponsorCap);
  const annualTv =
    (club.finances.weeklyTvIncome + Math.round((league?.prestige ?? 72) * 1200)) * 52;
  const { gateRevenue: perHomeGate } = calculateMatchdayRevenue(club, false, false);
  const homeMatchCount =
    league && league.standings.length > 0 ? Math.max(15, league.standings.length - 1) : 19;
  return Math.max(5_000_000, annualSponsor + annualTv + perHomeGate * homeMatchCount);
}

/**
 * Evaluates all 3 CLFSR Edition 2026 pillars (Solvency, Stability, SCR 70%/85%/115%)
 * plus Settlement Agreement List A Transfer Balance constraints.
 */
export function evaluateClfsrCompliance(
  club: Club,
  clubPlayers: Player[],
  league: League | undefined,
  currentDateISO: string
): ClfsrComplianceSnapshot {
  const ledger = club.financialLedger;
  const sa = club.settlementAgreement;

  const playerWages12mEur = clubPlayers.reduce((sum, p) => {
    const share = p.onLoanFromClubId ? 0.6 : p.loanToClubId ? 0.4 : 1.0;
    return sum + Math.round(p.wageWeekly * 52 * share);
  }, 0);
  const headCoachWage12mEur =
    ledger?.headCoachAnnualWageEur ?? Math.round(club.prestige * 42_000);
  const amortization12mEur = Math.max(
    clubPlayers.reduce((sum, p) => sum + (p.annualAmortization ?? 0), 0),
    club.finances.seasonAmortizationTotal ?? 0
  );
  const netLoanBalance12mEur = ledger?.netLoanBalance12mEur ?? 0;
  const agentFees12mEur = club.finances.seasonAgentFeesTotal ?? 0;

  const totalStaffCost = playerWages12mEur + headCoachWage12mEur;
  const isExemptUnder30mStaff =
    ledger?.isExemptUnder30mStaff ?? totalStaffCost < 30_000_000;

  const numeratorEur = Math.max(
    0,
    playerWages12mEur +
      headCoachWage12mEur +
      amortization12mEur +
      netLoanBalance12mEur +
      agentFees12mEur
  );

  const operatingRevenue12mEur =
    ledger?.adjustedOperatingRevenue12mEur ??
    computeAdjustedOperatingRevenue12m(club, league);
  const rolling36mTrading =
    ledger?.rolling36mTransferProfitLossEur ??
    (club.finances.seasonNetDisposalProfit ?? 0) * 1.5;
  const rolling36mImpairment = ledger?.rolling36mImpairmentEur ?? 0;

  // Edition 2026 denominator: Operating Revenue + 1/3*(36m Trading - 36m Impairment)
  const tradingComponent36mDiv3Eur = Math.round(rolling36mTrading / 3);
  const impairment36mDiv3Eur = Math.round(rolling36mImpairment / 3);
  const denominatorEur = Math.max(
    5_000_000,
    operatingRevenue12mEur + tradingComponent36mDiv3Eur - impairment36mDiv3Eur
  );

  const scrPct = Math.round((numeratorEur / denominatorEur) * 1000) / 10;
  const priorBreaches = ledger?.priorScrBreaches3y ?? 0;
  const significantScrBreach =
    !isExemptUnder30mStaff &&
    (scrPct > 90 ||
      (scrPct > 80 && priorBreaches >= 1) ||
      (scrPct > 70 && priorBreaches >= 2));

  const domesticPlScrPct = league?.country === 'England' ? scrPct : null;
  const domesticPlStatus: 'COMPLIANT' | 'LUXURY_WARNING' | 'CRITICAL_BREACH' | null =
    domesticPlScrPct === null
      ? null
      : domesticPlScrPct > 115
        ? 'CRITICAL_BREACH'
        : domesticPlScrPct > 85
          ? 'LUXURY_WARNING'
          : 'COMPLIANT';

  // Pillar 1: Solvency (No Overdue Payables)
  const overduePayablesEur = ledger?.overduePayablesEur ?? 0;
  const oldestOverdueDays = ledger?.oldestOverdueDays ?? 0;
  const solvencyOk = overduePayablesEur <= 0;
  const art97Aggravator = overduePayablesEur > 0 && oldestOverdueDays > 90;

  // Pillar 2: Football Earnings Stability (€5M base -> €60M equity -> €90M Art. 88)
  const footballEarnings3yEur = ledger?.footballEarnings3yEur ?? 0;
  const equityInjections3yEur = ledger?.equityInjections3yEur ?? 0;
  const art88Eligible =
    !sa?.active &&
    priorBreaches === 0 &&
    solvencyOk &&
    club.finances.balance >= 0 &&
    equityInjections3yEur > 60_000_000;
  const maxStabilityCap = art88Eligible ? 90_000_000 : 60_000_000;
  const stabilityAllowedDeficitEur = Math.min(
    maxStabilityCap,
    5_000_000 + Math.max(0, equityInjections3yEur)
  );
  const stabilityCompliant =
    footballEarnings3yEur >= -stabilityAllowedDeficitEur;

  // CFCB discretionary mitigation (Bologna / Napoli 2026 precedent):
  // slight SCR > 70% (<= 80%, non-significant) backed by solid Football Earnings surplus (>= €5M)
  const scrMitigatedByFootballEarningsSurplus =
    !isExemptUnder30mStaff &&
    scrPct > 70 &&
    scrPct <= 80 &&
    !significantScrBreach &&
    footballEarnings3yEur >= 5_000_000 &&
    solvencyOk;

  const listABalanceEur = club.listATransferBalanceEur ?? 0;
  const saHasListARule = Boolean(sa?.active && sa.listATransferBalanceRule !== 'NONE');
  const inEurope = club.isInEuropeanCompetition !== false;
  const listARestrictionLatent = saHasListARule && !inEurope;
  const listARestricted =
    saHasListARule &&
    inEurope &&
    (sa?.listATransferBalanceRule === 'UNCONDITIONAL' ||
      !stabilityCompliant ||
      (scrPct > 70 && !scrMitigatedByFootballEarningsSurplus));
  const listACostSavingsMultiplier = sa?.listACostSavingsMultiplier ?? 1.0;

  return {
    solvencyOk,
    overduePayablesEur,
    oldestOverdueDays,
    art97Aggravator,
    prizePayoutSuspended: Boolean(ledger?.uefaPrizeDisbursementSuspended || !solvencyOk),
    footballEarnings3yEur,
    equityInjections3yEur,
    stabilityAllowedDeficitEur,
    stabilityCompliant,
    scrPct,
    uefaScrCapPct: 70,
    domesticPlScrPct,
    domesticPlStatus,
    scrMitigatedByFootballEarningsSurplus,
    isExemptUnder30mStaff,
    significantScrBreach,
    numeratorEur,
    denominatorEur,
    playerWages12mEur,
    headCoachWage12mEur,
    amortization12mEur,
    netLoanBalance12mEur,
    agentFees12mEur,
    operatingRevenue12mEur,
    tradingComponent36mDiv3Eur,
    impairment36mDiv3Eur,
    listABalanceEur,
    listARestricted,
    listARestrictionLatent,
    listACostSavingsMultiplier,
    daysToJune30Close: daysUntilJune30Close(currentDateISO),
  };
}

/**
 * Pre-Deal Compliance Simulator: projects 5Y capped amortization, SCR Edition 2026 impact,
 * Football Earnings 30 June target impact, and List A Transfer Balance delta before submitting a bid.
 */
export function simulatePreDealCompliance(
  club: Club,
  clubPlayers: Player[],
  league: League | undefined,
  deal: {
    totalFeeEur: number;
    annualWageEur: number;
    contractYears: number;
    isLoan?: boolean;
    loanFeeEur?: number;
  },
  currentDateISO: string
): PreDealComplianceProjection {
  const base = evaluateClfsrCompliance(club, clubPlayers, league, currentDateISO);
  const annualAmortizationEur = deal.isLoan
    ? 0
    : calculateAnnualAmortization(deal.totalFeeEur, deal.contractYears);
  const agentFeeEur = calculateAgentFee(deal.totalFeeEur, deal.annualWageEur);
  const loanCost = deal.isLoan ? deal.loanFeeEur ?? 0 : 0;

  const nextNumerator =
    base.numeratorEur +
    deal.annualWageEur +
    annualAmortizationEur +
    agentFeeEur +
    loanCost;
  const projectedScrPct =
    Math.round((nextNumerator / Math.max(1, base.denominatorEur)) * 1000) / 10;
  const uefaCapPct = club.isInEuropeanCompetition ? 70 : league?.country === 'England' ? 85 : 85;

  const year1Cost = deal.annualWageEur + annualAmortizationEur + agentFeeEur + loanCost;
  const projectedFootballEarnings3yEur = base.footballEarnings3yEur - year1Cost;
  const listATransferBalanceDeltaEur = -year1Cost;
  const projectedListABalanceEur = base.listABalanceEur + listATransferBalanceDeltaEur;

  const warnings: string[] = [];
  let riskLevel: 'SAFE' | 'WARNING' | 'CRITICAL' = 'SAFE';

  if (!base.isExemptUnder30mStaff && projectedScrPct > uefaCapPct) {
    const mitigated =
      club.isInEuropeanCompetition === true &&
      projectedScrPct <= 80 &&
      projectedFootballEarnings3yEur >= 5_000_000 &&
      base.solvencyOk &&
      !(league?.country === 'England' && projectedScrPct > 85);

    if (projectedScrPct > 90 || (league?.country === 'England' && projectedScrPct > 115)) {
      riskLevel = 'CRITICAL';
      warnings.push(
        `Significant SCR breach (${projectedScrPct}% exceeds ${uefaCapPct}% limit / red line).`
      );
    } else if (mitigated) {
      warnings.push(
        `Projected SCR ${projectedScrPct}% (>70%) mitigated by Football Earnings surplus (€${(projectedFootballEarnings3yEur / 1_000_000).toFixed(1)}M).`
      );
    } else {
      riskLevel = 'WARNING';
      warnings.push(`Projected SCR ${projectedScrPct}% exceeds ${uefaCapPct}% cap.`);
    }
  }

  if (base.listARestricted && projectedListABalanceEur < 0) {
    riskLevel = 'CRITICAL';
    warnings.push(
      `List A Transfer Balance negative (€${(projectedListABalanceEur / 1_000_000).toFixed(2)}M): cannot register new signing in UEFA List A without outgoing List A sales.`
    );
  } else if (base.listARestrictionLatent && projectedListABalanceEur < 0) {
    if (riskLevel === 'SAFE') riskLevel = 'WARNING';
    warnings.push(
      `Latent List A Transfer Balance (€${(projectedListABalanceEur / 1_000_000).toFixed(2)}M): will restrict UEFA List A upon next European qualification.`
    );
  }

  const sa = club.settlementAgreement;
  if (sa?.active) {
    const targetDeficit = sa.annualDeficitTargetsEur[sa.currentSeasonIndex] ?? 0;
    if (projectedFootballEarnings3yEur < -Math.max(targetDeficit, 5_000_000)) {
      if (riskLevel === 'SAFE') riskLevel = 'WARNING';
      warnings.push(
        `Threatens 30 June Settlement Agreement target (max deficit €${(targetDeficit / 1_000_000).toFixed(1)}M).`
      );
    }
  }

  return {
    allowed: riskLevel !== 'CRITICAL',
    riskLevel,
    annualAmortizationEur,
    agentFeeEur,
    projectedScrPct,
    uefaCapPct,
    projectedFootballEarnings3yEur,
    listATransferBalanceDeltaEur,
    projectedListABalanceEur,
    warnings,
  };
}

/**
 * Evaluates Solvency checkpoints (15 July, 15 October, 15 January):
 * any overdue payables suspend UEFA prize disbursements; >90d triggers Art. 97 aggravator.
 */
export function evaluateSolvencyWindow(
  ledger: ClubFinancialLedger,
  dateISO: string
): {
  ledger: ClubFinancialLedger;
  compliant: boolean;
  art97Aggravator: boolean;
  message?: string;
} {
  const compliant = ledger.overduePayablesEur <= 0;
  const art97Aggravator = !compliant && ledger.oldestOverdueDays > 90;
  const updated: ClubFinancialLedger = {
    ...ledger,
    lastSolvencyCheckDate: dateISO,
    uefaPrizeDisbursementSuspended: !compliant,
  };
  return {
    ledger: updated,
    compliant,
    art97Aggravator,
    message: compliant
      ? undefined
      : `CFCB Solvency breach on ${dateISO}: €${(ledger.overduePayablesEur / 1_000_000).toFixed(2)}M overdue (${ledger.oldestOverdueDays}d)${art97Aggravator ? ' — Art. 97 >90d aggravator!' : '.'}`,
  };
}

/**
 * 30 June Fiscal Year-End CFCB Verdict:
 * - Evaluates Settlement Agreement annual targets, Early Exit, proportional conditional fines (<=€20M),
 *   and 3-year window UEFA exclusion (>€20M breach).
 * - For non-SA clubs, opens a new 3-year Settlement Agreement if Football Earnings breach exceeds allowed equity cap.
 */
export function evaluateJune30CfcbVerdict(
  club: Club,
  ledger: ClubFinancialLedger,
  settlement?: SettlementAgreementState
): June30CfcbVerdict {
  const effectiveEarnings = ledger.footballEarnings3yEur - ledger.relatedPartyExcludedProfitEur;
  const maxAllowedDeficit = Math.min(
    !settlement?.active && (ledger.priorScrBreaches3y ?? 0) === 0 && ledger.equityInjections3yEur > 60_000_000
      ? 90_000_000
      : 60_000_000,
    5_000_000 + Math.max(0, ledger.equityInjections3yEur)
  );

  if (settlement && settlement.active !== false) {
    const idx = clamp(settlement.currentSeasonIndex, 0, Math.max(0, settlement.annualDeficitTargetsEur.length - 1));
    const targetMaxDeficit = settlement.annualDeficitTargetsEur[idx] ?? 0;
    const allowedFloor = -(targetMaxDeficit + (targetMaxDeficit > 0 ? Math.min(55_000_000, ledger.equityInjections3yEur) : 0));
    const shortfall = effectiveEarnings < allowedFloor ? allowedFloor - effectiveEarnings : 0;

    // Early Exit: full 3Y Football Earnings compliance achieved 1 year ahead of schedule
    if (
      shortfall === 0 &&
      settlement.earlyExitEligible &&
      effectiveEarnings >= -maxAllowedDeficit &&
      idx + 1 >= settlement.durationYears - 1
    ) {
      return {
        clubId: club.id,
        status: 'EARLY_EXIT',
        conditionalFineTriggeredEur: 0,
        exclusionSeasonsImposed: 0,
        updatedLedger: ledger,
        updatedSettlement: {
          ...settlement,
          active: false,
          conditionalFineRemainingEur: 0,
          listATransferBalanceRule: 'NONE',
          summaryNote: 'Early Exit achieved: Settlement Agreement terminated.',
        },
        summary: `${club.name} achieved Early Exit from its CFCB Settlement Agreement.`,
      };
    }

    if (shortfall === 0) {
      const nextIdx = idx + 1;
      const finished = nextIdx >= settlement.durationYears;
      return {
        clubId: club.id,
        status: finished ? 'COMPLIANT' : 'SA_ON_TRACK',
        conditionalFineTriggeredEur: 0,
        exclusionSeasonsImposed: 0,
        updatedLedger: ledger,
        updatedSettlement: {
          ...settlement,
          currentSeasonIndex: nextIdx,
          active: !finished,
          listACostSavingsMultiplier: 1.0,
          lastIntermediateBreachEur: 0,
          listATransferBalanceRule: finished ? 'NONE' : settlement.listATransferBalanceRule,
        },
        summary: finished
          ? `${club.name} completed its Settlement Agreement and exited CFCB monitoring.`
          : `${club.name} met its 30 June Settlement Agreement intermediate target.`,
      };
    }

    // Major breach > €20M tolerance -> agreement dissolved + 1-season UEFA exclusion over next 3 years
    if (shortfall > settlement.breachToleranceEur) {
      return {
        clubId: club.id,
        status: 'SA_MAJOR_BREACH_EXCLUSION',
        conditionalFineTriggeredEur: settlement.conditionalFineRemainingEur,
        exclusionSeasonsImposed: 1,
        updatedLedger: ledger,
        updatedSettlement: {
          ...settlement,
          active: false,
          conditionalFineRemainingEur: 0,
          pendingExclusionSeasons: settlement.pendingExclusionSeasons + 1,
          exclusionWindowSeasonsRemaining: 3,
          lastIntermediateBreachEur: shortfall,
          summaryNote: 'Breach > €20M: UEFA competition exclusion imposed (3-year latent window).',
        },
        summary: `${club.name} breached its Settlement Agreement by €${(shortfall / 1_000_000).toFixed(1)}M (>€20M): 1-season UEFA exclusion imposed.`,
      };
    }

    // Minor breach <= €20M -> proportional conditional fine; if > €10M, trigger 50% List A Cost Savings cut
    const ratio = shortfall / Math.max(1, settlement.breachToleranceEur);
    const fineDue = Math.min(
      settlement.conditionalFineRemainingEur,
      Math.round(settlement.conditionalFineRemainingEur * 0.4 * ratio)
    );
    const triggers50PctCut = shortfall > 10_000_000;
    const nextListARule = triggers50PctCut
      ? 'UNCONDITIONAL'
      : settlement.listATransferBalanceRule;
    return {
      clubId: club.id,
      status: 'SA_MINOR_BREACH_FINE',
      conditionalFineTriggeredEur: fineDue,
      exclusionSeasonsImposed: 0,
      updatedLedger: {
        ...ledger,
        bankBalanceEur: ledger.bankBalanceEur - fineDue,
      },
      updatedSettlement: {
        ...settlement,
        currentSeasonIndex: idx + 1,
        conditionalFineRemainingEur: Math.max(0, settlement.conditionalFineRemainingEur - fineDue),
        active: idx + 1 < settlement.durationYears,
        listATransferBalanceRule: nextListARule,
        listACostSavingsMultiplier: triggers50PctCut ? 0.5 : 1.0,
        lastIntermediateBreachEur: shortfall,
        summaryNote: triggers50PctCut
          ? `Intermediate shortfall €${(shortfall / 1_000_000).toFixed(1)}M (>€10M): 50% List A Cost Savings cut active.`
          : settlement.summaryNote,
      },
      summary: triggers50PctCut
        ? `${club.name} incurred €${(fineDue / 1_000_000).toFixed(2)}M conditional fine and a 50% List A Cost Savings cut (shortfall >€10M).`
        : `${club.name} incurred €${(fineDue / 1_000_000).toFixed(2)}M conditional CFCB fine for minor Settlement shortfall.`,
    };
  }

  // Non-SA club exceeding 3Y Football Earnings cap -> open 3-year Settlement Agreement
  if (effectiveEarnings < -maxAllowedDeficit) {
    const excess = Math.abs(effectiveEarnings) - maxAllowedDeficit;
    const totalFine = Math.min(35_000_000, Math.max(2_000_000, Math.round(excess * 0.45)));
    const uncond = Math.round(totalFine * 0.3);
    const newSa: SettlementAgreementState = {
      clubId: club.id,
      signedDateISO: '2027-06-30',
      durationYears: 3,
      currentSeasonIndex: 0,
      annualDeficitTargetsEur: [5_000_000, 0, 0],
      unconditionalFineEur: uncond,
      conditionalFineRemainingEur: totalFine - uncond,
      breachToleranceEur: 20_000_000,
      listATransferBalanceRule: 'CONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: '3-year CFCB Settlement Agreement opened after 30 June audit.',
    };
    return {
      clubId: club.id,
      status: 'NEW_SETTLEMENT_OPENED',
      conditionalFineTriggeredEur: uncond,
      exclusionSeasonsImposed: 0,
      updatedLedger: {
        ...ledger,
        bankBalanceEur: ledger.bankBalanceEur - uncond,
      },
      updatedSettlement: newSa,
      summary: `${club.name} entered a 3-year CFCB Settlement Agreement (€${(uncond / 1_000_000).toFixed(2)}M unconditional fine).`,
    };
  }

  return {
    clubId: club.id,
    status: 'COMPLIANT',
    conditionalFineTriggeredEur: 0,
    exclusionSeasonsImposed: 0,
    updatedLedger: ledger,
    summary: `${club.name} passed 30 June CLFSR Football Earnings audit.`,
  };
}

/**
 * Gentleman's Agreement deterministic state machine preventing FM-style promise bugs:
 * 1. Player rejecting buyer terms transitions to WAIVED_BY_PLAYER_REJECTION (0 morale/cohesion penalty).
 * 2. Playing time checks position-group share rather than non-existent formation slots.
 * 3. Staff/director change can expire verbal agreements; culpable breaks penalize morale & cohesion.
 */
export function evaluateGentlemanAgreementEvent(
  agreement: GentlemanAgreement,
  event:
    | { type: 'OFFER_ACCEPTED_BY_CLUB_PLAYER_REJECTED' }
    | { type: 'TRANSFER_COMPLETED' }
    | { type: 'CLUB_DECLINED_QUALIFYING_OFFER' }
    | { type: 'PLAYING_TIME_CHECK'; actualMinutesShareRatio: number; playerGroup: PositionGroup }
    | { type: 'STAFF_OR_DIRECTOR_CHANGED' }
    | { type: 'NON_AGGRESSION_VIOLATED' }
    | { type: 'TIME_EXPIRED'; currentDateISO: string }
): {
  agreement: GentlemanAgreement;
  moraleDelta: number;
  cohesionDelta: number;
  requiresReleaseClauseNextRenewal: boolean;
} {
  if (agreement.status !== 'ACTIVE' && agreement.status !== 'CONDITION_MET_AWAITING_PLAYER') {
    return {
      agreement,
      moraleDelta: 0,
      cohesionDelta: 0,
      requiresReleaseClauseNextRenewal: false,
    };
  }

  switch (event.type) {
    case 'OFFER_ACCEPTED_BY_CLUB_PLAYER_REJECTED':
      return {
        agreement: { ...agreement, status: 'WAIVED_BY_PLAYER_REJECTION' },
        moraleDelta: 0,
        cohesionDelta: 0,
        requiresReleaseClauseNextRenewal: false,
      };
    case 'TRANSFER_COMPLETED':
      return {
        agreement: { ...agreement, status: 'FULFILLED' },
        moraleDelta: 2,
        cohesionDelta: 1,
        requiresReleaseClauseNextRenewal: false,
      };
    case 'CLUB_DECLINED_QUALIFYING_OFFER': {
      const weight = clamp(agreement.cohesionImpactWeight, 0.2, 2);
      return {
        agreement: { ...agreement, status: 'BROKEN_BY_CLUB' },
        moraleDelta: -Math.round(16 * weight),
        cohesionDelta: -Math.round(8 * weight),
        requiresReleaseClauseNextRenewal: true,
      };
    }
    case 'PLAYING_TIME_CHECK': {
      const targetGroup = agreement.targetPositionGroup ?? event.playerGroup;
      if (targetGroup !== event.playerGroup) {
        return {
          agreement,
          moraleDelta: 0,
          cohesionDelta: 0,
          requiresReleaseClauseNextRenewal: false,
        };
      }
      const floor = agreement.minMinutesShareRatio ?? 0.5;
      if (event.actualMinutesShareRatio >= floor) {
        return {
          agreement: { ...agreement, status: 'FULFILLED' },
          moraleDelta: 4,
          cohesionDelta: 2,
          requiresReleaseClauseNextRenewal: false,
        };
      }
      const weight = clamp(agreement.cohesionImpactWeight, 0.2, 2);
      return {
        agreement: { ...agreement, status: 'BROKEN_BY_CLUB' },
        moraleDelta: -Math.round(14 * weight),
        cohesionDelta: -Math.round(6 * weight),
        requiresReleaseClauseNextRenewal: true,
      };
    }
    case 'STAFF_OR_DIRECTOR_CHANGED':
      return {
        agreement: { ...agreement, status: 'EXPIRED_STAFF_CHANGE' },
        moraleDelta: -3,
        cohesionDelta: -1,
        requiresReleaseClauseNextRenewal: false,
      };
    case 'NON_AGGRESSION_VIOLATED':
      return {
        agreement: { ...agreement, status: 'BROKEN_BY_CLUB' },
        moraleDelta: 0,
        cohesionDelta: -4,
        requiresReleaseClauseNextRenewal: true,
      };
    case 'TIME_EXPIRED':
      if (event.currentDateISO >= agreement.expiresAtISO) {
        if (agreement.type === 'CLUB_NON_AGGRESSION_PACT') {
          return {
            agreement: { ...agreement, status: 'FULFILLED' },
            moraleDelta: 0,
            cohesionDelta: 0,
            requiresReleaseClauseNextRenewal: false,
          };
        }
        const weight = clamp(agreement.cohesionImpactWeight, 0.2, 2);
        return {
          agreement: { ...agreement, status: 'BROKEN_BY_CLUB' },
          moraleDelta: -Math.round(10 * weight),
          cohesionDelta: -Math.round(5 * weight),
          requiresReleaseClauseNextRenewal: true,
        };
      }
      return {
        agreement,
        moraleDelta: 0,
        cohesionDelta: 0,
        requiresReleaseClauseNextRenewal: false,
      };
  }
}

/**
 * Seeds authentic 2026/27 CFCB Financial Ledgers, Settlement Agreements
 * (Roma, Marseille, Barcelona, Aston Villa, Chelsea, Lyon, Juventus, Newcastle, Strasbourg, Nice, Santa Clara),
 * and initial Gentleman's Agreements across real clubs & players.
 */
export function createInitial2027FfpAndAgreements(
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  leagues: League[],
  currentDateISO: string
): {
  clubs: Record<string, Club>;
  gentlemanAgreements: GentlemanAgreement[];
} {
  const leagueById = new Map(leagues.map((l) => [l.id, l]));
  const playersByClub = new Map<string, Player[]>();
  for (const p of Object.values(players)) {
    const arr = playersByClub.get(p.clubId) ?? [];
    arr.push(p);
    playersByClub.set(p.clubId, arr);
  }

  const realSaPresets: Record<string, Omit<SettlementAgreementState, 'clubId'>> = {
    'real-club-45': {
      signedDateISO: '2026-06-30',
      durationYears: 3,
      currentSeasonIndex: 0,
      annualDeficitTargetsEur: [5_000_000, 0, 0],
      unconditionalFineEur: 6_000_000,
      conditionalFineRemainingEur: 14_000_000,
      breachToleranceEur: 20_000_000,
      listATransferBalanceRule: 'UNCONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: 'Juventus 3Y SA (30 Jun 2026): €20M (€6M uncond / €14M cond), List A restriction 2026/27.',
    },
    'real-club-5': {
      signedDateISO: '2025-06-27',
      durationYears: 4,
      currentSeasonIndex: 1,
      annualDeficitTargetsEur: [60_000_000, 5_000_000, 0, 0],
      unconditionalFineEur: 20_000_000,
      conditionalFineRemainingEur: 60_000_000,
      breachToleranceEur: 20_000_000,
      listATransferBalanceRule: 'UNCONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: 'Chelsea 4Y SA (27 Jun 2025): €80M (€20M uncond / €60M cond), latent List A restriction.',
    },
    'real-club-241': {
      signedDateISO: '2025-07-03',
      durationYears: 2,
      currentSeasonIndex: 1,
      annualDeficitTargetsEur: [30_000_000, 5_000_000],
      unconditionalFineEur: 15_000_000,
      conditionalFineRemainingEur: 45_000_000,
      breachToleranceEur: 20_000_000,
      listATransferBalanceRule: 'CONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      pendingExclusionSeasons: 0,
      earlyExitEligible: false,
      active: true,
      summaryNote: 'FC Barcelona 2Y SA (3 Jul 2025): €60M (€15M uncond / €45M cond), Final Target 2026/27.',
    },
    'real-club-2': {
      signedDateISO: '2025-07-04',
      durationYears: 3,
      currentSeasonIndex: 1,
      annualDeficitTargetsEur: [30_000_000, 5_000_000, 0],
      unconditionalFineEur: 12_500_000,
      conditionalFineRemainingEur: 30_000_000,
      breachToleranceEur: 20_000_000,
      listATransferBalanceRule: 'UNCONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: 'Aston Villa 3Y SA + SCR 2026: unconditional List A restriction for 2026/27.',
    },
    'real-club-66': {
      signedDateISO: '2025-07-04',
      durationYears: 4,
      currentSeasonIndex: 1,
      annualDeficitTargetsEur: [30_000_000, 5_000_000, 0, 0],
      unconditionalFineEur: 12_500_000,
      conditionalFineRemainingEur: 37_500_000,
      breachToleranceEur: 20_000_000,
      listATransferBalanceRule: 'CONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: 'Olympique Lyonnais 4Y SA (Jul 2025): €50M (€12.5M uncond), List A targets until 2028/29.',
    },
    'real-club-13': {
      signedDateISO: '2026-06-30',
      durationYears: 3,
      currentSeasonIndex: 0,
      annualDeficitTargetsEur: [5_000_000, 0, 0],
      unconditionalFineEur: 6_000_000,
      conditionalFineRemainingEur: 7_000_000,
      breachToleranceEur: 20_000_000,
      listATransferBalanceRule: 'CONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: 'Newcastle United 3Y SA (30 Jun 2026): €10M SA + €3M SCR, targets through 2028/29.',
    },
    'real-club-219': {
      signedDateISO: '2022-09-02',
      durationYears: 4,
      currentSeasonIndex: 3,
      annualDeficitTargetsEur: [15_000_000, 10_000_000, 5_000_000, 0],
      unconditionalFineEur: 10_000_000,
      conditionalFineRemainingEur: 10_000_000,
      breachToleranceEur: 20_000_000,
      listATransferBalanceRule: 'UNCONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      pendingExclusionSeasons: 0,
      earlyExitEligible: false,
      active: true,
      summaryNote: 'Olympique de Marseille: missed 2025/26 SA target + SCR >70%; conditional 1Y UEFA exclusion.',
    },
    'real-club-52': {
      signedDateISO: '2022-09-02',
      durationYears: 4,
      currentSeasonIndex: 3,
      annualDeficitTargetsEur: [20_000_000, 15_000_000, 5_000_000, 0],
      unconditionalFineEur: 6_000_000,
      conditionalFineRemainingEur: 5_000_000,
      breachToleranceEur: 20_000_000,
      listATransferBalanceRule: 'CONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      pendingExclusionSeasons: 0,
      earlyExitEligible: false,
      active: true,
      summaryNote: 'AS Roma: active 2022 SA monitoring 2026/27 (€2M FE + €4M SCR June 2026 fines).',
    },
    'real-club-76': {
      signedDateISO: '2026-06-30',
      durationYears: 2,
      currentSeasonIndex: 0,
      annualDeficitTargetsEur: [5_000_000, 0],
      unconditionalFineEur: 13_000_000,
      conditionalFineRemainingEur: 12_000_000,
      breachToleranceEur: 20_000_000,
      listATransferBalanceRule: 'UNCONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      pendingExclusionSeasons: 0,
      earlyExitEligible: false,
      active: true,
      summaryNote: 'RC Strasbourg: 2025/26 significant SCR breach (€25M, unconditional List A restriction 2026/27).',
    },
    'real-club-72': {
      signedDateISO: '2026-06-30',
      durationYears: 2,
      currentSeasonIndex: 0,
      annualDeficitTargetsEur: [5_000_000, 0],
      unconditionalFineEur: 750_000,
      conditionalFineRemainingEur: 1_700_000,
      breachToleranceEur: 20_000_000,
      listATransferBalanceRule: 'NONE',
      listACostSavingsFactorOnProfit: 0.33,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: 'OGC Nice: temporary Football Earnings monitoring (€2M + €0.45M SCR).',
    },
    'real-club-1438': {
      signedDateISO: '2026-06-30',
      durationYears: 2,
      currentSeasonIndex: 0,
      annualDeficitTargetsEur: [2_000_000, 0],
      unconditionalFineEur: 150_000,
      conditionalFineRemainingEur: 850_000,
      breachToleranceEur: 10_000_000,
      listATransferBalanceRule: 'NONE',
      listACostSavingsFactorOnProfit: 0.33,
      listACostSavingsMultiplier: 1.0,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: 'Santa Clara: temporary Football Earnings monitoring (€1M, €850k conditional).',
    },
    // Future-ready CFCB presets for non-DB clubs (safely ignored if not present in current DB)
    'real-club-hajduk-split': {
      signedDateISO: '2025-07-04',
      durationYears: 3,
      currentSeasonIndex: 1,
      annualDeficitTargetsEur: [5_000_000, 0, 0],
      unconditionalFineEur: 300_000,
      conditionalFineRemainingEur: 900_000,
      breachToleranceEur: 5_000_000,
      listATransferBalanceRule: 'CONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      listACostSavingsMultiplier: 1.0,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: 'Hajduk Split: 3Y CFCB Settlement Agreement (ready for DB expansion).',
    },
    'real-club-fk-vardar': {
      signedDateISO: '2026-06-30',
      durationYears: 2,
      currentSeasonIndex: 0,
      annualDeficitTargetsEur: [2_000_000, 0],
      unconditionalFineEur: 150_000,
      conditionalFineRemainingEur: 350_000,
      breachToleranceEur: 3_000_000,
      listATransferBalanceRule: 'NONE',
      listACostSavingsFactorOnProfit: 0.33,
      listACostSavingsMultiplier: 1.0,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: 'FK Vardar: CFCB monitoring (ready for DB expansion).',
    },
    'real-club-partizan': {
      signedDateISO: '2026-06-30',
      durationYears: 3,
      currentSeasonIndex: 0,
      annualDeficitTargetsEur: [4_000_000, 0, 0],
      unconditionalFineEur: 400_000,
      conditionalFineRemainingEur: 1_200_000,
      breachToleranceEur: 5_000_000,
      listATransferBalanceRule: 'CONDITIONAL',
      listACostSavingsFactorOnProfit: 0.33,
      listACostSavingsMultiplier: 1.0,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: 'FK Partizan: 3Y CFCB Settlement Agreement (ready for DB expansion).',
    },
    'real-club-astana': {
      signedDateISO: '2026-06-30',
      durationYears: 2,
      currentSeasonIndex: 0,
      annualDeficitTargetsEur: [2_000_000, 0],
      unconditionalFineEur: 200_000,
      conditionalFineRemainingEur: 600_000,
      breachToleranceEur: 4_000_000,
      listATransferBalanceRule: 'NONE',
      listACostSavingsFactorOnProfit: 0.33,
      listACostSavingsMultiplier: 1.0,
      pendingExclusionSeasons: 0,
      earlyExitEligible: true,
      active: true,
      summaryNote: 'FC Astana: CFCB monitoring (ready for DB expansion).',
    },
  };

  // Optional name-based fallback lookup for future DB expansion
  const nameToPresetKey: Record<string, string> = {
    'hajduk split': 'real-club-hajduk-split',
    'hnk hajduk split': 'real-club-hajduk-split',
    'fk vardar': 'real-club-fk-vardar',
    vardar: 'real-club-fk-vardar',
    partizan: 'real-club-partizan',
    'fk partizan': 'real-club-partizan',
    astana: 'real-club-astana',
    'fc astana': 'real-club-astana',
  };

  const nextClubs: Record<string, Club> = {};
  for (const club of Object.values(clubs)) {
    const squad = playersByClub.get(club.id) ?? [];
    const league = leagueById.get(club.leagueId);
    const opRev = computeAdjustedOperatingRevenue12m(club, league);
    const wages = squad.reduce((s, p) => s + p.wageWeekly * 52, 0);
    const headCoachWage = Math.round(club.prestige * 42_000);
    const amort = squad.reduce((s, p) => s + (p.annualAmortization ?? 0), 0);
    const matchedPresetId =
      realSaPresets[club.id] ? club.id : nameToPresetKey[club.name.trim().toLowerCase()];
    const saPreset = matchedPresetId ? realSaPresets[matchedPresetId] : undefined;

    const ledger: ClubFinancialLedger = club.financialLedger ?? {
      clubId: club.id,
      fiscalYearCloseMonth: 6,
      bankBalanceEur: club.finances.balance,
      overduePayablesEur: 0,
      oldestOverdueDays: 0,
      rolling36mTransferProfitLossEur: saPreset ? -8_000_000 : Math.round(club.prestige * 120_000),
      rolling36mImpairmentEur: 0,
      adjustedOperatingRevenue12mEur: opRev,
      squadCostNumerator12mEur: wages + headCoachWage + amort,
      footballEarnings3yEur: saPreset ? -18_000_000 : Math.round((opRev - wages) * 0.25),
      equityInjections3yEur: saPreset ? 15_000_000 : 0,
      relatedPartyExcludedProfitEur: 0,
      isExemptUnder30mStaff: wages + headCoachWage < 30_000_000,
      netLoanBalance12mEur: 0,
      headCoachAnnualWageEur: headCoachWage,
      previousUefaListAPlayerIds: buildDefaultUefaListA(
        squad,
        leagues.find((l) => l.id === club.leagueId)
      ),
      priorScrBreaches3y: club.id === 'real-club-2' || club.id === 'real-club-219' ? 1 : 0,
    };

    nextClubs[club.id] = {
      ...club,
      financialLedger: ledger,
      settlementAgreement:
        club.settlementAgreement ??
        (saPreset
          ? {
              clubId: club.id,
              listACostSavingsMultiplier: 1.0,
              ...saPreset,
            }
          : undefined),
      listATransferBalanceEur: club.listATransferBalanceEur ?? 0,
      uefaExclusionPendingSeasons: club.uefaExclusionPendingSeasons ?? 0,
      uefaExclusionWindowSeasonsRemaining:
        club.uefaExclusionWindowSeasonsRemaining ??
        ((club.uefaExclusionPendingSeasons ?? 0) > 0 ? 3 : 0),
    };
  }

  const agreements: GentlemanAgreement[] = [];
  if (nextClubs['real-club-243'] && nextClubs['real-club-240']) {
    agreements.push({
      id: 'ga-madrid-pact-2027',
      type: 'CLUB_NON_AGGRESSION_PACT',
      clubId: 'real-club-243',
      counterpartyClubId: 'real-club-240',
      createdAtISO: currentDateISO,
      expiresAtISO: '2028-06-30',
      status: 'ACTIVE',
      cohesionImpactWeight: 0.9,
    });
  }

  // Seed dynamic player verbal agreements on existing high-profile non-UCL or Sporting/Newcastle players
  const sportingStar = (playersByClub.get('real-club-237') ?? [])
    .slice()
    .sort((a, b) => b.baselineOvr - a.baselineOvr)[0];
  if (sportingStar) {
    agreements.push({
      id: `ga-exit-${sportingStar.id}`,
      type: 'VERBAL_EXIT_PRICE',
      clubId: 'real-club-237',
      targetPlayerId: sportingStar.id,
      agreedPriceEur: Math.max(45_000_000, Math.round((sportingStar.xtv * 1.15) / 1_000_000) * 1_000_000),
      createdAtISO: currentDateISO,
      expiresAtISO: '2027-09-01',
      status: 'ACTIVE',
      cohesionImpactWeight: 1.2,
    });
  }

  const newcastleStar = (playersByClub.get('real-club-13') ?? [])
    .slice()
    .sort((a, b) => b.baselineOvr - a.baselineOvr)[0];
  if (newcastleStar) {
    agreements.push({
      id: `ga-ucl-${newcastleStar.id}`,
      type: 'EXIT_ON_UCL_CLUB_BID',
      clubId: 'real-club-13',
      targetPlayerId: newcastleStar.id,
      agreedPriceEur: Math.max(60_000_000, Math.round((newcastleStar.xtv * 1.2) / 1_000_000) * 1_000_000),
      createdAtISO: currentDateISO,
      expiresAtISO: '2027-09-01',
      status: 'ACTIVE',
      cohesionImpactWeight: 1.1,
    });
  }

  return {
    clubs: nextClubs,
    gentlemanAgreements: agreements,
  };
}

export function getAgreementLabel(type: GentlemanAgreementType): string {
  switch (type) {
    case 'VERBAL_EXIT_PRICE':
      return 'Verbal Exit Price';
    case 'EXIT_ON_UCL_CLUB_BID':
      return 'UCL Exit Promise';
    case 'PLAYING_TIME_FLOOR':
      return 'Playing Time Floor';
    case 'RENEWAL_COMMITMENT':
      return 'Renewal Commitment';
    case 'CLUB_NON_AGGRESSION_PACT':
      return 'Non-Aggression Pact';
    case 'INFORMAL_LOAN_BUY_INTENT':
      return 'Informal Loan Buy Intent';
  }
}

export function getPositionGroupForAgreement(pos: Player['primaryPosition']): PositionGroup {
  return getPositionGroup(pos);
}

export type UefaRegistrationWindow = 'SEPTEMBER' | 'FEBRUARY';

export interface UefaSquadRegistrationState {
  season: number;
  window: UefaRegistrationWindow;
  listAPlayerIds: string[];
  listBPlayerIds: string[];
  septemberListAPlayerIds: string[];
  winterChangesUsed: number;
  submittedAtISO?: string;
}

export interface UefaRegistrationValidation {
  window: UefaRegistrationWindow;
  listAPlayerIds: string[];
  listBEligibleIds: string[];
  listACount: number;
  dynamicMaxListACap: number;
  clubTrainedCount: number;
  clubTrainedMin: 4;
  assocTrainedCount: number;
  assocTrainedCounted: number;
  homegrownTotalCounted: number;
  listAGkCount: number;
  totalGkCount: number;
  requiredTotalGk: number;
  gkValid: boolean;
  winterAddedIds: string[];
  winterChangesLimit: 3;
  winterChangesValid: boolean;
  listARestricted: boolean;
  listARestrictionLatent: boolean;
  listACostSavingsMultiplier: number;
  costSavingsEur: number;
  newCostsEur: number;
  existingTransferBalanceEur: number;
  netListABalanceEur: number;
  listABalanceValid: boolean;
  canSubmit: boolean;
  errors: string[];
  warnings: string[];
}

export function isPlayerUefaListBExempt(player: Player): boolean {
  return player.age <= 21 && Boolean(player.isHomegrown);
}

export function isPlayerClubTrained(player: Player): boolean {
  return Boolean(player.isHomegrown);
}

export function isPlayerAssocTrained(player: Player, leagueCountry?: string): boolean {
  if (player.isHomegrown) return false;
  if (!leagueCountry) return false;
  return player.nationality.trim().toLowerCase() === leagueCountry.trim().toLowerCase();
}

export function computePlayerAnnualUefaCost(player: Player): number {
  return Math.max(0, Math.round(player.wageWeekly * 52) + (player.annualAmortization ?? 0));
}

/**
 * Evaluates UEFA List A (max 25, dynamically reduced when Club-Trained <4 or Assoc-Trained <4)
 * and List B (unlimited U21 Club-Trained exempt), February max 3 winter changes,
 * minimum GK rules (2 List A / 3 A+B), and Settlement Agreement List A Transfer Balance
 * including the 50% Cost Savings cut (> €10M intermediate breach).
 */
export function evaluateUefaSquadRegistration(
  club: Club,
  clubPlayers: Player[],
  candidateListAIds: string[],
  league: League | undefined,
  window: UefaRegistrationWindow,
  currentDateISO: string,
  options?: {
    previousListAOverride?: string[];
    exitedPlayerSavingsEur?: number;
  }
): UefaRegistrationValidation {
  const playerMap = new Map(clubPlayers.map((p) => [p.id, p]));
  const uniqueListA: string[] = [];
  const listASet = new Set<string>();
  for (const id of candidateListAIds) {
    if (playerMap.has(id) && !listASet.has(id)) {
      listASet.add(id);
      uniqueListA.push(id);
    }
  }

  const listAPlayers = uniqueListA.map((id) => playerMap.get(id)!);
  const listBEligibleIds = clubPlayers
    .filter((p) => isPlayerUefaListBExempt(p) && !listASet.has(p.id))
    .map((p) => p.id);
  const listBSet = new Set(listBEligibleIds);

  const clubTrainedCount = listAPlayers.filter((p) => isPlayerClubTrained(p)).length;
  const assocTrainedCount = listAPlayers.filter((p) =>
    isPlayerAssocTrained(p, league?.country)
  ).length;
  const assocTrainedCounted = Math.min(4, assocTrainedCount);
  const excessCt = Math.max(0, clubTrainedCount - 4);
  const homegrownTotalCounted = Math.min(8, Math.min(4, clubTrainedCount) + Math.min(4, assocTrainedCount + excessCt));
  const missingCtSlots = Math.max(0, 4 - clubTrainedCount);
  const missingHgTotal = Math.max(0, 8 - homegrownTotalCounted);
  const dynamicMaxListACap = Math.max(17, 25 - Math.max(missingCtSlots, missingHgTotal));

  const squadGkCount = clubPlayers.filter((p) => p.primaryPosition === 'GK').length;
  const requiredListAGk = Math.min(2, squadGkCount);
  const requiredTotalGk = Math.min(3, squadGkCount);
  const listAGkCount = listAPlayers.filter((p) => p.primaryPosition === 'GK').length;
  const listBGkCount = clubPlayers.filter(
    (p) => listBSet.has(p.id) && p.primaryPosition === 'GK'
  ).length;
  const totalGkCount = listAGkCount + listBGkCount;
  const gkValid = listAGkCount >= requiredListAGk && totalGkCount >= requiredTotalGk;

  const septemberBaseline =
    club.uefaSquadRegistration?.septemberListAPlayerIds ??
    options?.previousListAOverride ??
    club.financialLedger?.previousUefaListAPlayerIds ??
    [];
  const septemberSet = new Set(septemberBaseline);
  const winterAddedIds =
    window === 'FEBRUARY' ? uniqueListA.filter((id) => !septemberSet.has(id)) : [];
  const winterChangesValid = window !== 'FEBRUARY' || winterAddedIds.length <= 3;

  const compliance = evaluateClfsrCompliance(club, clubPlayers, league, currentDateISO);
  const prevListASet = new Set(
    options?.previousListAOverride ?? club.financialLedger?.previousUefaListAPlayerIds ?? []
  );
  const multiplier = compliance.listACostSavingsMultiplier;

  const deregisteredSavingsRaw = clubPlayers
    .filter((p) => prevListASet.has(p.id) && !listASet.has(p.id))
    .reduce((sum, p) => sum + computePlayerAnnualUefaCost(p), 0);
  const extraExitedRaw = options?.exitedPlayerSavingsEur ?? 0;

  const existingTransferBalanceEur = club.listATransferBalanceEur ?? 0;
  const costSavingsEur = Math.round((deregisteredSavingsRaw + extraExitedRaw) * multiplier);
  const newCostsEur = listAPlayers
    .filter((p) => !prevListASet.has(p.id))
    .reduce((sum, p) => sum + computePlayerAnnualUefaCost(p), 0);
  const netListABalanceEur = existingTransferBalanceEur + costSavingsEur - newCostsEur;

  const listABalanceValid =
    !compliance.listARestricted || compliance.listARestrictionLatent || netListABalanceEur >= 0;

  const errors: string[] = [];
  const warnings: string[] = [];

  if (uniqueListA.length > dynamicMaxListACap) {
    errors.push(
      `List A exceeds dynamic UEFA cap (${uniqueListA.length}/${dynamicMaxListACap}): missing locally-trained slots reduce max capacity from 25.`
    );
  }
  if (!gkValid) {
    errors.push(
      `Goalkeeper quota unmet: need ${requiredListAGk} GK in List A (${listAGkCount}) and ${requiredTotalGk} GK across A+B (${totalGkCount}).`
    );
  }
  if (!winterChangesValid) {
    errors.push(
      `February window allows max 3 additions vs September List A (${winterAddedIds.length}/3 added).`
    );
  }
  if (!listABalanceValid) {
    errors.push(
      `List A Transfer Balance negative (€${(netListABalanceEur / 1_000_000).toFixed(2)}M): New Costs exceed recognized Cost Savings${multiplier < 1 ? ' (50% cut active)' : ''}.`
    );
  } else if (compliance.listARestrictionLatent && netListABalanceEur < 0) {
    warnings.push(
      `Latent List A balance negative (€${(netListABalanceEur / 1_000_000).toFixed(2)}M): will block registration once club enters Europe.`
    );
  }

  if (clubTrainedCount < 4) {
    warnings.push(`Club-Trained: ${clubTrainedCount}/4 (cap reduced from 25 to ${dynamicMaxListACap}).`);
  }
  if (multiplier < 1) {
    warnings.push('50% Cost Savings cut active due to >€10M Settlement Agreement shortfall.');
  }

  return {
    window,
    listAPlayerIds: uniqueListA,
    listBEligibleIds,
    listACount: uniqueListA.length,
    dynamicMaxListACap,
    clubTrainedCount,
    clubTrainedMin: 4,
    assocTrainedCount,
    assocTrainedCounted,
    homegrownTotalCounted,
    listAGkCount,
    totalGkCount,
    requiredTotalGk,
    gkValid,
    winterAddedIds,
    winterChangesLimit: 3,
    winterChangesValid,
    listARestricted: compliance.listARestricted,
    listARestrictionLatent: compliance.listARestrictionLatent,
    listACostSavingsMultiplier: multiplier,
    costSavingsEur,
    newCostsEur,
    existingTransferBalanceEur,
    netListABalanceEur,
    listABalanceValid,
    canSubmit: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Picks a compliant default List A (prioritizing GKs, Club-Trained, Association-Trained,
 * and highest OVR senior players while keeping U21 exempt players on List B when helpful).
 */
export function buildDefaultUefaListA(
  clubPlayers: Player[],
  league?: League
): string[] {
  const gks = clubPlayers
    .filter((p) => p.primaryPosition === 'GK')
    .sort((a, b) => b.baselineOvr - a.baselineOvr);
  const nonListB = clubPlayers
    .filter((p) => !isPlayerUefaListBExempt(p) && p.primaryPosition !== 'GK')
    .sort((a, b) => {
      const aHg = isPlayerClubTrained(a) ? 2 : isPlayerAssocTrained(a, league?.country) ? 1 : 0;
      const bHg = isPlayerClubTrained(b) ? 2 : isPlayerAssocTrained(b, league?.country) ? 1 : 0;
      if (bHg !== aHg) return bHg - aHg;
      return b.baselineOvr - a.baselineOvr;
    });
  const listBOutfield = clubPlayers
    .filter((p) => isPlayerUefaListBExempt(p) && p.primaryPosition !== 'GK')
    .sort((a, b) => b.baselineOvr - a.baselineOvr);

  const picked: string[] = [];
  const used = new Set<string>();
  const add = (p?: Player) => {
    if (!p || used.has(p.id)) return;
    used.add(p.id);
    picked.push(p.id);
  };

  for (const gk of gks.slice(0, 2)) add(gk);
  for (const ct of clubPlayers.filter((p) => isPlayerClubTrained(p) && !isPlayerUefaListBExempt(p))) {
    if (picked.length < 25) add(ct);
  }
  for (const at of nonListB.filter((p) => isPlayerAssocTrained(p, league?.country))) {
    if (picked.length < 25) add(at);
  }

  const pickedPlayers = picked
    .map((id) => clubPlayers.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));
  const ctCount = Math.min(4, pickedPlayers.filter((p) => isPlayerClubTrained(p)).length);
  const atCount = Math.min(
    4,
    pickedPlayers.filter((p) => !isPlayerClubTrained(p) && isPlayerAssocTrained(p, league?.country)).length
  );
  const dynamicCap = Math.min(25, 17 + ctCount + atCount);

  for (const p of nonListB) {
    if (picked.length < dynamicCap) add(p);
  }
  // If still room and needed for Club-Trained slots, include top U21 homegrown
  for (const p of listBOutfield) {
    if (picked.length < Math.min(21, dynamicCap)) add(p);
  }
  return picked.slice(0, dynamicCap);
}
