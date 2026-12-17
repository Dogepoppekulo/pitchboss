import { Club, ClubInfrastructure, FinancialLedgerEntry, League, Player } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const NATION_SPONSOR_CAP: Record<string, number> = {
  England: 260_000_000,
  Spain: 220_000_000,
  Germany: 200_000_000,
  Italy: 160_000_000,
  France: 150_000_000,
};

export function getNationSponsorCap(country?: string): number {
  return (country ? NATION_SPONSOR_CAP[country] : undefined) ?? 120_000_000;
}

/**
 * UEFA Article 94 anti-circumvention rule: amortization period strictly capped at 5 years
 * even if the contract is 6–8 years.
 */
export function calculateAnnualAmortization(totalFee: number, contractYears: number): number {
  if (totalFee <= 0) return 0;
  const years = clamp(Math.round(contractYears), 1, 5);
  return Math.round(totalFee / years);
}

/**
 * Explicit agent/intermediary fee (7.5% of transfer fee + 5% of annual wage).
 */
export function calculateAgentFee(totalFee: number, annualWage: number): number {
  return Math.max(0, Math.round(totalFee * 0.075 + annualWage * 0.05));
}

/**
 * Net accounting disposal profit/loss for SCR & Ledger.
 * Anti-elusion rule: intra-multi-club-group swaps yield €0 accounting SCR credit.
 * Youth academy / homegrown graduates carry bookValue = 0 (pure capital gain).
 */
export function calculateNetDisposalProfit(
  grossFee: number,
  sellOnPct: number,
  agentFee: number,
  bookValue: number,
  isSameMultiClubGroup: boolean
): number {
  if (isSameMultiClubGroup || grossFee <= 0) return 0;
  const sellOnShare = Math.round((grossFee * clamp(sellOnPct, 0, 50)) / 100);
  return grossFee - sellOnShare - Math.max(0, agentFee) - Math.max(0, bookValue);
}

/**
 * Matchday attendance prediction incorporating the Catchment Trap:
 * expanding stadium capacity beyond local market catchment (`catchmentCap`) fills excess seats
 * at only ~18% marginal occupancy while full maintenance costs still apply.
 */
export function predictAttendance(
  homeClub: Club,
  isRivalMatch: boolean,
  isCupMatch: boolean
): { attendance: number; occupancyPct: number } {
  const capacity = homeClub.infrastructure.stadiumCapacity;
  const catchmentCap = homeClub.finances.catchmentCap ?? Math.round(capacity * 1.18);
  const priceDelta = (homeClub.finances.ticketPrice - 32) / 32;
  const priceFactor = clamp(1 - priceDelta * 0.36, 0.48, 1.18);
  const trustFactor = 0.62 + (homeClub.trust.fans / 100) * 0.42;
  const eventBoost = (isRivalMatch ? 1.16 : 1.0) * (isCupMatch ? 1.08 : 1.0);

  const coreSeats = Math.min(capacity, catchmentCap);
  const excessSeats = Math.max(0, capacity - catchmentCap);
  const coreOccupancy = clamp(0.68 * priceFactor * trustFactor * eventBoost, 0.32, 0.99);
  const excessOccupancy = clamp(0.18 * priceFactor * eventBoost, 0.05, 0.35);

  const attendance = Math.round(coreSeats * coreOccupancy + excessSeats * excessOccupancy);
  const occupancyPct = capacity > 0 ? Math.round((attendance / capacity) * 100) : 0;
  return {
    attendance,
    occupancyPct,
  };
}

export function calculateMatchdayRevenue(
  homeClub: Club,
  isRivalMatch: boolean,
  isCupMatch: boolean
): { gateRevenue: number; attendance: number; occupancyPct: number } {
  const { attendance, occupancyPct } = predictAttendance(homeClub, isRivalMatch, isCupMatch);
  const gateRevenue = Math.round(attendance * homeClub.finances.ticketPrice);
  return { gateRevenue, attendance, occupancyPct };
}

export function processWeeklyFinances(
  club: Club,
  clubPlayers: Player[],
  league: League,
  matchweek: number,
  gateRevenue: number,
  transferNetThisWeek: number
): Club {
  const wagesPaid = clubPlayers.reduce((sum, p) => {
    if (p.onLoanFromClubId) return sum + Math.round(p.wageWeekly * 0.6);
    if (p.loanToClubId) return sum + Math.round(p.wageWeekly * 0.4);
    return sum + p.wageWeekly;
  }, 0);

  const annualSponsorCap = getNationSponsorCap(league.country);
  const weeklySponsorCap = Math.round(annualSponsorCap / 52);
  const sponsorRevenue = Math.min(club.finances.weeklySponsorIncome, weeklySponsorCap);
  const tvRevenue = club.finances.weeklyTvIncome + Math.round(league.prestige * 1200);
  const maintenanceCost =
    (club.infrastructure.trainingLevel +
      club.infrastructure.youthLevel +
      club.infrastructure.scoutingLevel +
      club.infrastructure.stadiumLevel) *
    14_500;

  const netCashflow =
    gateRevenue + sponsorRevenue + tvRevenue + transferNetThisWeek - wagesPaid - maintenanceCost;

  const entry: FinancialLedgerEntry = {
    matchweek,
    gateRevenue,
    sponsorRevenue,
    tvRevenue,
    transferNet: transferNetThisWeek,
    wagesPaid,
    maintenanceCost,
    netCashflow,
  };

  const nextBalance = club.finances.balance + netCashflow;
  const nextLedger = [...club.finances.ledger.slice(-29), entry];

  return {
    ...club,
    finances: {
      ...club.finances,
      balance: nextBalance,
      seasonGateTotal: club.finances.seasonGateTotal + gateRevenue,
      seasonSponsorTotal: club.finances.seasonSponsorTotal + sponsorRevenue,
      seasonTvTotal: club.finances.seasonTvTotal + tvRevenue,
      seasonWagesTotal: club.finances.seasonWagesTotal + wagesPaid,
      seasonTransferNet: club.finances.seasonTransferNet + transferNetThisWeek,
      ledger: nextLedger,
    },
  };
}

export type FacilityKey =
  | 'trainingLevel'
  | 'youthLevel'
  | 'juniorCoachingLevel'
  | 'youthRecruitmentLevel'
  | 'scoutingLevel'
  | 'stadiumLevel';

export function getFacilityUpgradeCost(currentLevel: number, key: FacilityKey): number {
  const base =
    key === 'stadiumLevel'
      ? 2_200_000
      : key === 'juniorCoachingLevel' || key === 'youthRecruitmentLevel'
        ? 950_000
        : 850_000;
  return Math.round((base * Math.pow(1.42, currentLevel - 1)) / 50_000) * 50_000;
}

export function getClubFacilityLevel(club: Club, key: FacilityKey): number {
  if (key === 'juniorCoachingLevel') {
    return club.infrastructure.juniorCoachingLevel ?? club.infrastructure.youthLevel;
  }
  if (key === 'youthRecruitmentLevel') {
    return club.infrastructure.youthRecruitmentLevel ?? club.infrastructure.scoutingLevel;
  }
  return club.infrastructure[key];
}

export function upgradeFacility(
  club: Club,
  key: FacilityKey
): { ok: boolean; club: Club; message: string } {
  const currentLevel = getClubFacilityLevel(club, key);
  if (currentLevel >= 10) {
    return { ok: false, club, message: 'Facility is already at maximum level (10).' };
  }
  const cost = getFacilityUpgradeCost(currentLevel, key);
  if (club.finances.balance < cost) {
    return {
      ok: false,
      club,
      message: `Insufficient club balance (need €${(cost / 1_000_000).toFixed(2)}M).`,
    };
  }

  const nextInfra: ClubInfrastructure = {
    ...club.infrastructure,
    juniorCoachingLevel:
      club.infrastructure.juniorCoachingLevel ?? club.infrastructure.youthLevel,
    youthRecruitmentLevel:
      club.infrastructure.youthRecruitmentLevel ?? club.infrastructure.scoutingLevel,
    [key]: currentLevel + 1,
    stadiumCapacity:
      key === 'stadiumLevel'
        ? club.infrastructure.stadiumCapacity + 4_500
        : club.infrastructure.stadiumCapacity,
  };

  return {
    ok: true,
    club: {
      ...club,
      infrastructure: nextInfra,
      finances: {
        ...club.finances,
        balance: club.finances.balance - cost,
      },
      trust: {
        ...club.trust,
        fans: clamp(club.trust.fans + (key === 'stadiumLevel' ? 3 : 1), 0, 100),
      },
    },
    message: `Upgraded ${key.replace('Level', '')} to Level ${currentLevel + 1} for €${(cost / 1_000_000).toFixed(2)}M.`,
  };
}
