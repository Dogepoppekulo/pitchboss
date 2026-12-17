import { createRng, SeededRng } from '../match-engine/prng';
import { DEFAULT_SEASON_DATABASE_ID, SeasonDatabaseId } from './season-database';
import { lookupRealClubUefaCoefficient } from './uefa-club-coefficients';
import {
  Club,
  CupCompetition,
  CupRoundMatch,
  Fixture,
  League,
  LeagueStandingRow,
  UefaQualifyingTieSummary,
  WeatherCondition,
} from './types';
import {
  AssociationCoefficientState,
  CompetitionRuleSet,
  DEFAULT_UEFA_RULESETS,
  EuropeanCompetitionId,
  EuropeanMatchFixture,
  KnockoutTieNode,
  LeaguePhaseEntry,
  TiebreakerCriterion,
  UefaCoefficientsState,
  getUefaSeasonCalendar,
} from './uefa-ruleset';

export interface CountryUefaQuota {
  country: string;
  uefaRank: number;
  coefficient2027: number;
  uclDirect: number;
  uclQualifying: number;
  uelLeagueSpots: number;
  uelCupSpot: boolean;
  ueclQualifying: number;
  summary: string;
}

/**
 * Official 2027/28 UEFA Association Coefficient Ranking & Access List quotas
 * across the 13 Tier-1 countries currently present in PITCHBOSS.
 * Notably Portugal (#6, 73.166) sits ahead of Netherlands (#7, 67.929).
 */
export const UEFA_COUNTRY_QUOTAS: Record<string, CountryUefaQuota> = {
  England: {
    country: 'England',
    uefaRank: 1,
    coefficient2027: 119.519,
    uclDirect: 4,
    uclQualifying: 0,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1–4 UCL (+1 EPS) • 5 + FA Cup UEL • Next UECL PO',
  },
  Italy: {
    country: 'Italy',
    uefaRank: 2,
    coefficient2027: 99.946,
    uclDirect: 4,
    uclQualifying: 0,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1–4 UCL • 5 + Coppa Italia UEL • Next UECL PO',
  },
  Spain: {
    country: 'Spain',
    uefaRank: 3,
    coefficient2027: 97.046,
    uclDirect: 4,
    uclQualifying: 0,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1–4 UCL (+1 EPS) • 5 + Copa del Rey UEL • Next UECL PO',
  },
  Germany: {
    country: 'Germany',
    uefaRank: 4,
    coefficient2027: 92.902,
    uclDirect: 4,
    uclQualifying: 0,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1–4 UCL • 5 + DFB-Pokal UEL • Next UECL PO',
  },
  France: {
    country: 'France',
    uefaRank: 5,
    coefficient2027: 83.498,
    uclDirect: 3,
    uclQualifying: 1,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1–3 UCL • 4 UCL Q3 • 5 + Coupe UEL • Next UECL PO',
  },
  Portugal: {
    country: 'Portugal',
    uefaRank: 6,
    coefficient2027: 73.166,
    uclDirect: 2,
    uclQualifying: 1,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1–2 UCL • 3 UCL Q3 • 4 UEL • 5 UECL PO',
  },
  Netherlands: {
    country: 'Netherlands',
    uefaRank: 7,
    coefficient2027: 67.929,
    uclDirect: 1,
    uclQualifying: 1,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1 UCL • 2 UCL Q3 • 3 UEL • 4 UECL PO',
  },
  Belgium: {
    country: 'Belgium',
    uefaRank: 8,
    coefficient2027: 62.25,
    uclDirect: 1,
    uclQualifying: 1,
    uelLeagueSpots: 1,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL • 2 UCL Q3 • 3 UEL • 4 UECL PO',
  },
  Turkey: {
    country: 'Turkey',
    uefaRank: 9,
    coefficient2027: 51.875,
    uclDirect: 1,
    uclQualifying: 1,
    uelLeagueSpots: 1,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL • 2 UCL Q3 • 3 UEL • 4 UECL PO',
  },
  Greece: {
    country: 'Greece',
    uefaRank: 11,
    coefficient2027: 48.412,
    uclDirect: 0,
    uclQualifying: 2,
    uelLeagueSpots: 1,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL PO (CH) • 2 UCL Q2 • 3 UEL • 4 UECL PO',
  },
  Switzerland: {
    country: 'Switzerland',
    uefaRank: 16,
    coefficient2027: 34.7,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q2 (CH) • 2 UECL PO',
  },
  Scotland: {
    country: 'Scotland',
    uefaRank: 18,
    coefficient2027: 32.05,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q2 (CH) • 2 UECL PO',
  },
  Sweden: {
    country: 'Sweden',
    uefaRank: 20,
    coefficient2027: 29.625,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q2 (CH) • 2 UECL PO',
  },
  // Block 1 (Fascia A) — 5 Playable (X) + 10 CPU
  Czechia: {
    country: 'Czechia',
    uefaRank: 10,
    coefficient2027: 48.525,
    uclDirect: 1,
    uclQualifying: 1,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1 UCL LP • 2 UCL Q2 • 3 UEL • 4 UECL PO',
  },
  Poland: {
    country: 'Poland',
    uefaRank: 12,
    coefficient2027: 46.75,
    uclDirect: 0,
    uclQualifying: 2,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1 UCL PO (CH) • 2 UCL Q2 • 3 UEL • 4 UECL PO',
  },
  Denmark: {
    country: 'Denmark',
    uefaRank: 13,
    coefficient2027: 42.106,
    uclDirect: 0,
    uclQualifying: 2,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1 UCL PO (CH) • 2 UCL Q2 • 3 UEL • 4 UECL PO',
  },
  Norway: {
    country: 'Norway',
    uefaRank: 14,
    coefficient2027: 41.237,
    uclDirect: 0,
    uclQualifying: 2,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1 UCL PO (CH) • 2 UCL Q2 • 3 UEL • 4 UECL PO',
  },
  Cyprus: {
    country: 'Cyprus',
    uefaRank: 15,
    coefficient2027: 35.693,
    uclDirect: 0,
    uclQualifying: 2,
    uelLeagueSpots: 1,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q2 (CH) • 2 UCL Q2 • 3 UEL • 4 UECL PO',
  },
  Austria: {
    country: 'Austria',
    uefaRank: 17,
    coefficient2027: 33.85,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 1,
    uelCupSpot: true,
    ueclQualifying: 1,
    summary: '1 UCL PO/Q2 (CH) • 2 UEL • 3 UECL PO',
  },
  Israel: {
    country: 'Israel',
    uefaRank: 19,
    coefficient2027: 31.625,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q2 (CH) • 2 UECL PO',
  },
  Croatia: {
    country: 'Croatia',
    uefaRank: 21,
    coefficient2027: 27.15,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q2 (CH) • 2 UECL Q2',
  },
  Serbia: {
    country: 'Serbia',
    uefaRank: 22,
    coefficient2027: 25.5,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q2 (CH) • 2 UECL Q2',
  },
  Ukraine: {
    country: 'Ukraine',
    uefaRank: 23,
    coefficient2027: 24.4,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q2/LP • 2 UECL Q2',
  },
  Hungary: {
    country: 'Hungary',
    uefaRank: 24,
    coefficient2027: 23.25,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1/Q2 (CH) • 2 UECL Q2',
  },
  Romania: {
    country: 'Romania',
    uefaRank: 25,
    coefficient2027: 22.8,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1/Q2 (CH) • 2 UECL Q2',
  },
  Slovakia: {
    country: 'Slovakia',
    uefaRank: 26,
    coefficient2027: 21.1,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q2 (CH) • 2 UECL Q2',
  },
  Slovenia: {
    country: 'Slovenia',
    uefaRank: 27,
    coefficient2027: 20.34,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q2 (CH) • 2 UECL Q1',
  },
  Bulgaria: {
    country: 'Bulgaria',
    uefaRank: 28,
    coefficient2027: 19.625,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  // Block 2 (Fascia B) — 11 CPU
  Azerbaijan: {
    country: 'Azerbaijan',
    uefaRank: 29,
    coefficient2027: 18.875,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Kazakhstan: {
    country: 'Kazakhstan',
    uefaRank: 30,
    coefficient2027: 17.5,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Armenia: {
    country: 'Armenia',
    uefaRank: 31,
    coefficient2027: 16.25,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Georgia: {
    country: 'Georgia',
    uefaRank: 32,
    coefficient2027: 15.625,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  'Bosnia-Herzegovina': {
    country: 'Bosnia-Herzegovina',
    uefaRank: 33,
    coefficient2027: 14.9,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Albania: {
    country: 'Albania',
    uefaRank: 34,
    coefficient2027: 14.125,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Latvia: {
    country: 'Latvia',
    uefaRank: 35,
    coefficient2027: 13.75,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Lithuania: {
    country: 'Lithuania',
    uefaRank: 36,
    coefficient2027: 12.875,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Finland: {
    country: 'Finland',
    uefaRank: 37,
    coefficient2027: 12.5,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Andorra: {
    country: 'Andorra',
    uefaRank: 38,
    coefficient2027: 11.4,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Gibraltar: {
    country: 'Gibraltar',
    uefaRank: 39,
    coefficient2027: 10.95,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  // Block 3 (Fascia C) — 3 Playable (X) + 11 CPU
  Ireland: {
    country: 'Ireland',
    uefaRank: 40,
    coefficient2027: 10.625,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  'Northern Ireland': {
    country: 'Northern Ireland',
    uefaRank: 41,
    coefficient2027: 10.125,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Iceland: {
    country: 'Iceland',
    uefaRank: 42,
    coefficient2027: 9.75,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Moldova: {
    country: 'Moldova',
    uefaRank: 43,
    coefficient2027: 9.4,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Kosovo: {
    country: 'Kosovo',
    uefaRank: 44,
    coefficient2027: 9.1,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  'North Macedonia': {
    country: 'North Macedonia',
    uefaRank: 45,
    coefficient2027: 8.625,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Montenegro: {
    country: 'Montenegro',
    uefaRank: 46,
    coefficient2027: 8.15,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Luxembourg: {
    country: 'Luxembourg',
    uefaRank: 47,
    coefficient2027: 7.8,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Estonia: {
    country: 'Estonia',
    uefaRank: 48,
    coefficient2027: 7.35,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Belarus: {
    country: 'Belarus',
    uefaRank: 49,
    coefficient2027: 6.9,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Wales: {
    country: 'Wales',
    uefaRank: 50,
    coefficient2027: 6.45,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  'Faroe Islands': {
    country: 'Faroe Islands',
    uefaRank: 51,
    coefficient2027: 5.95,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  Malta: {
    country: 'Malta',
    uefaRank: 52,
    coefficient2027: 5.2,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
  'San Marino': {
    country: 'San Marino',
    uefaRank: 53,
    coefficient2027: 2.1,
    uclDirect: 0,
    uclQualifying: 1,
    uelLeagueSpots: 0,
    uelCupSpot: false,
    ueclQualifying: 1,
    summary: '1 UCL Q1 (CH) • 2 UECL Q1',
  },
};

export type StandingsZone = 'UCL' | 'UCL_Q' | 'UEL' | 'UECL_Q' | 'PROMO' | 'RELEG' | null;

export function getCountryUefaQuota(country: string): CountryUefaQuota | null {
  return UEFA_COUNTRY_QUOTAS[country] ?? null;
}

export function createInitialUefaCoefficients(): UefaCoefficientsState {
  const associations: Record<string, AssociationCoefficientState> = {};
  for (const [country, quota] of Object.entries(UEFA_COUNTRY_QUOTAS)) {
    const perSeason = Math.round((quota.coefficient2027 / 5) * 1000) / 1000;
    associations[country] = {
      country,
      rolling5YearScore: quota.coefficient2027,
      seasonHistory: [perSeason, perSeason, perSeason, perSeason, perSeason],
      currentSeasonPoints: 0,
    };
  }
  return {
    associations,
    epsCountries: ['England', 'Spain'],
    titleHolders: {},
  };
}

/**
 * Returns the visual standings badge zone for any league row based on 2027/28 UEFA/domestic rules.
 */
export function getStandingsQualificationZone(
  league: League,
  rank: number,
  totalClubs: number,
  epsCountries: readonly string[] = ['England', 'Spain'],
  databaseSeason?: SeasonDatabaseId
): StandingsZone {
  if (league.promotionSpots > 0 && rank <= league.promotionSpots) {
    return 'PROMO';
  }
  if (league.relegationSpots > 0 && rank > totalClubs - league.relegationSpots) {
    return 'RELEG';
  }
  if (league.tier !== 1) return null;

  if (databaseSeason === '00' || databaseSeason === '05') {
    if (league.country === 'Italy' || league.country === 'Spain' || league.country === 'Germany') {
      if (rank <= 2) return 'UCL';
      if (rank <= 4) return 'UCL_Q';
      if (rank <= 6) return 'UEL';
      return null;
    }
    if (league.country === 'England' || league.country === 'France') {
      if (rank <= 2) return 'UCL';
      if (rank === 3) return 'UCL_Q';
      if (rank <= 5) return 'UEL';
      return null;
    }
    if (rank === 1) return 'UCL_Q';
    if (rank <= 3) return 'UEL';
    return null;
  }

  const quota = UEFA_COUNTRY_QUOTAS[league.country];
  if (!quota) {
    return league.continentalSpots > 0 && rank <= league.continentalSpots ? 'UCL' : null;
  }

  const epsBonus = epsCountries.includes(league.country) ? 1 : 0;
  const uclDirectCutoff = quota.uclDirect + epsBonus;
  if (rank <= uclDirectCutoff) return 'UCL';
  if (quota.uclQualifying > 0 && rank <= uclDirectCutoff + quota.uclQualifying) return 'UCL_Q';

  const uelCutoff = uclDirectCutoff + quota.uclQualifying + quota.uelLeagueSpots;
  if (rank <= uelCutoff) return 'UEL';
  if (rank <= uelCutoff + quota.ueclQualifying) return 'UECL_Q';

  return null;
}

function sortStandingsForQualification(rows: LeagueStandingRow[]): LeagueStandingRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    return b.goalsFor - a.goalsFor;
  });
}

function getOrderedTier1ClubIds(league: League, clubs: Record<string, Club>): string[] {
  const hasPlayedMatches = league.standings.some((r) => r.played > 0);
  if (hasPlayedMatches) {
    return sortStandingsForQualification(league.standings).map((r) => r.clubId);
  }
  return [...league.standings]
    .map((r) => r.clubId)
    .sort((a, b) => (clubs[b]?.prestige ?? 60) - (clubs[a]?.prestige ?? 60));
}

export interface EuropeanQualificationResult {
  uclDirectIds: string[];
  uclPlayoffByeIds: string[];
  uclQualifyingRoundIds: string[];
  uclQualifyingOnlyIds: string[];
  uelClubIds: string[];
  ueclPlayoffIds: string[];
  allEuropeanClubIds: Set<string>;
  clubCupTier: Record<string, 'UCL' | 'UCL_Q' | 'UEL' | 'UECL_Q'>;
  ucl36Ids: string[];
  uel36Ids: string[];
  uecl36Ids: string[];
  excludedClubIdsServed: string[];
}

/**
 * Allocates 36 clubs to UCL, 36 to UEL, and 36 to UECL (108 unique Tier-1 clubs)
 * honoring 2027/28 Association Coefficients, Top-2 EPS spots, Title Holder rights,
 * domestic cup winners, and an association-cap <= 6 (or 7 if EPS/TH) so the 36-team
 * League Phase association-protection draw is always feasible.
 */
export function computeEuropeanQualification(
  leagues: League[],
  clubs: Record<string, Club>,
  domesticCupWinnersByCountry: Record<string, string> = {},
  uefaState?: UefaCoefficientsState
): EuropeanQualificationResult {
  const tier1ByCountry = new Map<string, League>();
  for (const l of leagues) {
    if (l.tier === 1) tier1ByCountry.set(l.country, l);
  }

  const epsCountries = uefaState?.epsCountries ?? ['England', 'Spain'];
  const titleHolders = uefaState?.titleHolders ?? {};

  const countriesOrdered = Object.values(UEFA_COUNTRY_QUOTAS)
    .sort((a, b) => {
      const scoreA = uefaState?.associations[a.country]?.rolling5YearScore ?? a.coefficient2027;
      const scoreB = uefaState?.associations[b.country]?.rolling5YearScore ?? b.coefficient2027;
      return scoreB - scoreA;
    })
    .map((q) => q.country);

  const orderedByCountry = new Map<string, string[]>();
  const clubCountry = new Map<string, string>();
  for (const c of countriesOrdered) {
    const l = tier1ByCountry.get(c);
    if (!l) continue;
    const ord = getOrderedTier1ClubIds(l, clubs);
    orderedByCountry.set(c, ord);
    for (const cid of ord) clubCountry.set(cid, c);
  }

  const assigned = new Set<string>();
  const excludedServedSet = new Set<string>();
  const isExcluded = (cid: string) => (clubs[cid]?.uefaExclusionPendingSeasons ?? 0) > 0;
  const clubCupTier: Record<string, 'UCL' | 'UCL_Q' | 'UEL' | 'UECL_Q'> = {};

  const uclDirectIds: string[] = [];
  const uclQualifyingOnlyIds: string[] = [];
  const uelClubIds: string[] = [];
  const ueclPlayoffIds: string[] = [];

  const uclCountryCounts = new Map<string, number>();
  const uelCountryCounts = new Map<string, number>();
  const ueclCountryCounts = new Map<string, number>();

  const incCount = (map: Map<string, number>, c: string) => map.set(c, (map.get(c) ?? 0) + 1);
  const getCount = (map: Map<string, number>, c: string) => map.get(c) ?? 0;

  // 0. Title Holders (UCL winner -> UCL, UEL winner -> UCL)
  for (const holderId of [titleHolders.UCL, titleHolders.UEL]) {
    if (holderId && clubs[holderId] && !assigned.has(holderId) && clubCountry.has(holderId)) {
      if (isExcluded(holderId)) {
        excludedServedSet.add(holderId);
        continue;
      }
      const country = clubCountry.get(holderId)!;
      if (uclDirectIds.length < 36) {
        uclDirectIds.push(holderId);
        assigned.add(holderId);
        clubCupTier[holderId] = 'UCL';
        incCount(uclCountryCounts, country);
      }
    }
  }

  // 1A. Primary 2027/28 UCL Direct + EPS slots
  for (const country of countriesOrdered) {
    const quota = UEFA_COUNTRY_QUOTAS[country];
    const ordered = orderedByCountry.get(country);
    if (!quota || !ordered) continue;

    const epsBonus = epsCountries.includes(country) ? 1 : 0;
    const directTarget = quota.uclDirect + epsBonus;
    let addedDirect = 0;
    for (const cid of ordered) {
      if (addedDirect >= directTarget) break;
      if (assigned.has(cid)) continue;
      if (uclDirectIds.length >= 29) break;
      if (isExcluded(cid)) {
        excludedServedSet.add(cid);
        continue;
      }
      uclDirectIds.push(cid);
      assigned.add(cid);
      clubCupTier[cid] = 'UCL';
      incCount(uclCountryCounts, country);
      addedDirect++;
    }
  }

  // 1B. Champions Path & Qualifying Path slots:
  // First pass awards 1 qualifying berth per association without direct LP access (Ranks 11-53)
  // so the 36-club League Phase spans >= 18 distinct UEFA associations; second pass fills any remaining.
  for (const country of countriesOrdered) {
    if (uclDirectIds.length + uclQualifyingOnlyIds.length >= 36) break;
    const quota = UEFA_COUNTRY_QUOTAS[country];
    const ordered = orderedByCountry.get(country);
    if (!quota || !ordered || quota.uclDirect > 0 || quota.uclQualifying <= 0) continue;

    for (const cid of ordered) {
      if (assigned.has(cid)) continue;
      if (isExcluded(cid)) {
        excludedServedSet.add(cid);
        continue;
      }
      uclQualifyingOnlyIds.push(cid);
      assigned.add(cid);
      clubCupTier[cid] = 'UCL_Q';
      incCount(uclCountryCounts, country);
      break;
    }
  }

  for (const country of countriesOrdered) {
    if (uclDirectIds.length + uclQualifyingOnlyIds.length >= 36) break;
    const quota = UEFA_COUNTRY_QUOTAS[country];
    const ordered = orderedByCountry.get(country);
    if (!quota || !ordered || quota.uclQualifying <= 0) continue;

    let alreadyQual = uclQualifyingOnlyIds.filter((cid) => clubCountry.get(cid) === country).length;
    for (const cid of ordered) {
      if (alreadyQual >= quota.uclQualifying) break;
      if (assigned.has(cid)) continue;
      if (uclDirectIds.length + uclQualifyingOnlyIds.length >= 36) break;
      if (isExcluded(cid)) {
        excludedServedSet.add(cid);
        continue;
      }
      uclQualifyingOnlyIds.push(cid);
      assigned.add(cid);
      clubCupTier[cid] = 'UCL_Q';
      incCount(uclCountryCounts, country);
      alreadyQual++;
    }
  }

  // Fill remaining UCL 36 slots (representing qualifying-path entrants from wider UEFA pool)
  // while capping per-association count <= 6 so draw constraints stay feasible.
  const uclPool = [...uclDirectIds, ...uclQualifyingOnlyIds];
  if (uclPool.length < 36) {
    const remainingCandidates = Array.from(clubCountry.keys())
      .filter((cid) => !assigned.has(cid))
      .sort((a, b) => (clubs[b]?.prestige ?? 60) - (clubs[a]?.prestige ?? 60));

    for (const cid of remainingCandidates) {
      if (uclPool.length >= 36) break;
      if (isExcluded(cid)) continue;
      const country = clubCountry.get(cid)!;
      if (getCount(uclCountryCounts, country) >= 6) continue;
      uclQualifyingOnlyIds.push(cid);
      uclPool.push(cid);
      assigned.add(cid);
      clubCupTier[cid] = 'UCL_Q';
      incCount(uclCountryCounts, country);
    }
  }

  // 2. UECL Title Holder -> UEL League Phase (if not already in UCL)
  if (
    titleHolders.UECL &&
    clubs[titleHolders.UECL] &&
    !assigned.has(titleHolders.UECL) &&
    clubCountry.has(titleHolders.UECL)
  ) {
    if (isExcluded(titleHolders.UECL)) {
      excludedServedSet.add(titleHolders.UECL);
    } else {
      uelClubIds.push(titleHolders.UECL);
      assigned.add(titleHolders.UECL);
      clubCupTier[titleHolders.UECL] = 'UEL';
      incCount(uelCountryCounts, clubCountry.get(titleHolders.UECL)!);
    }
  }

  // 3. UEL Domestic Cup Winners + League Spots
  for (const country of countriesOrdered) {
    const quota = UEFA_COUNTRY_QUOTAS[country];
    const ordered = orderedByCountry.get(country);
    if (!quota || !ordered) continue;

    const uelTarget = quota.uefaRank <= 5 ? 2 : quota.uelLeagueSpots;
    let addedUel = 0;

    const cupWinner = domesticCupWinnersByCountry[country];
    if (
      uelTarget > 0 &&
      cupWinner &&
      clubs[cupWinner] &&
      !assigned.has(cupWinner) &&
      clubCountry.get(cupWinner) === country &&
      uelClubIds.length < 36
    ) {
      if (isExcluded(cupWinner)) {
        excludedServedSet.add(cupWinner);
      } else {
        uelClubIds.push(cupWinner);
        assigned.add(cupWinner);
        clubCupTier[cupWinner] = 'UEL';
        incCount(uelCountryCounts, country);
        addedUel++;
      }
    }

    for (const cid of ordered) {
      if (addedUel >= uelTarget || uelClubIds.length >= 36) break;
      if (assigned.has(cid)) continue;
      if (getCount(uelCountryCounts, country) >= 6) break;
      if (isExcluded(cid)) {
        excludedServedSet.add(cid);
        continue;
      }
      uelClubIds.push(cid);
      assigned.add(cid);
      clubCupTier[cid] = 'UEL';
      incCount(uelCountryCounts, country);
      addedUel++;
    }
  }

  if (uelClubIds.length < 36) {
    const fillMaxPerAssoc = orderedByCountry.size >= 25 ? 2 : 6;
    const remainingForUel = Array.from(clubCountry.keys())
      .filter((cid) => !assigned.has(cid))
      .sort((a, b) => (clubs[b]?.prestige ?? 60) - (clubs[a]?.prestige ?? 60));

    for (const cid of remainingForUel) {
      if (uelClubIds.length >= 36) break;
      if (isExcluded(cid)) continue;
      const country = clubCountry.get(cid)!;
      if (getCount(uelCountryCounts, country) >= fillMaxPerAssoc) continue;
      uelClubIds.push(cid);
      assigned.add(cid);
      clubCupTier[cid] = 'UEL';
      incCount(uelCountryCounts, country);
    }
  }

  // 4. UECL (36 clubs: 1 primary per country + Top-5 extra + highest remaining unassigned clubs)
  for (const country of countriesOrdered) {
    const quota = UEFA_COUNTRY_QUOTAS[country];
    const ordered = orderedByCountry.get(country);
    if (!quota || !ordered) continue;
    const target = quota.uefaRank <= 5 ? 2 : quota.ueclQualifying;
    let added = 0;
    for (const cid of ordered) {
      if (added >= target || ueclPlayoffIds.length >= 36) break;
      if (assigned.has(cid)) continue;
      if (getCount(ueclCountryCounts, country) >= 6) break;
      if (isExcluded(cid)) {
        excludedServedSet.add(cid);
        continue;
      }
      ueclPlayoffIds.push(cid);
      assigned.add(cid);
      clubCupTier[cid] = 'UECL_Q';
      incCount(ueclCountryCounts, country);
      added++;
    }
  }

  if (ueclPlayoffIds.length < 36) {
    const fillMaxPerAssoc = orderedByCountry.size >= 25 ? 2 : 6;
    const remainingForUecl = Array.from(clubCountry.keys())
      .filter((cid) => !assigned.has(cid))
      .sort((a, b) => (clubs[b]?.prestige ?? 60) - (clubs[a]?.prestige ?? 60));

    for (const cid of remainingForUecl) {
      if (ueclPlayoffIds.length >= 36) break;
      if (isExcluded(cid)) continue;
      const country = clubCountry.get(cid)!;
      if (getCount(ueclCountryCounts, country) >= fillMaxPerAssoc) continue;
      ueclPlayoffIds.push(cid);
      assigned.add(cid);
      clubCupTier[cid] = 'UECL_Q';
      incCount(ueclCountryCounts, country);
    }
  }

  const allEuropeanClubIds = new Set<string>([
    ...uclPool,
    ...uelClubIds,
    ...ueclPlayoffIds,
  ]);

  return {
    uclDirectIds,
    uclPlayoffByeIds: uclDirectIds,
    uclQualifyingRoundIds: uclQualifyingOnlyIds,
    uclQualifyingOnlyIds,
    uelClubIds,
    ueclPlayoffIds,
    allEuropeanClubIds,
    clubCupTier,
    ucl36Ids: uclPool.slice(0, 36),
    uel36Ids: uelClubIds.slice(0, 36),
    uecl36Ids: ueclPlayoffIds.slice(0, 36),
    excludedClubIdsServed: Array.from(excludedServedSet),
  };
}

function getClubAssociation(
  clubId: string,
  clubs: Record<string, Club>,
  leagueById: Map<string, League>
): string {
  const club = clubs[clubId];
  if (!club) return 'Unknown';
  const league = leagueById.get(club.leagueId);
  return league?.country ?? club.leagueId;
}

function computeClubUefaCoefficient(
  club: Club | undefined,
  assocScore: number
): number {
  const assocFloor = assocScore * 0.2;
  const realCoeff = club ? lookupRealClubUefaCoefficient(club.name) : null;
  if (realCoeff !== null) {
    return Math.round(Math.max(realCoeff, assocFloor) * 100) / 100;
  }
  const prestige = club?.prestige ?? 65;
  const est = Math.min(36, Math.max(4, (prestige - 55) * 0.65 + assocScore * 0.12));
  return Math.round(Math.max(est, assocFloor) * 100) / 100;
}

interface DrawPair {
  homeClubId: string;
  awayClubId: string;
}

/**
 * Finds a directed derangement (1 Home, 1 Away per club) within a single group of clubs,
 * respecting national association protection and max opponents per association.
 */
function findDirectedDerangement(
  groupIds: string[],
  assocOf: Map<string, string>,
  assocOppCount: Map<string, Map<string, number>>,
  existingOpponents: Map<string, Set<string>>,
  maxPerAssoc: number,
  forbidSameAssoc: boolean,
  rng: SeededRng,
  maxSteps: number = 4000
): DrawPair[] | null {
  const n = groupIds.length;
  const usedIn = new Array<boolean>(n).fill(false);
  const assign = new Array<number>(n).fill(-1);
  let steps = 0;

  const canPair = (hIdx: number, aIdx: number): boolean => {
    if (hIdx === aIdx) return false;
    const hId = groupIds[hIdx];
    const aId = groupIds[aIdx];
    if (existingOpponents.get(hId)?.has(aId)) return false;
    const hAssoc = assocOf.get(hId) ?? '';
    const aAssoc = assocOf.get(aId) ?? '';
    if (forbidSameAssoc && hAssoc === aAssoc) return false;
    if ((assocOppCount.get(hId)?.get(aAssoc) ?? 0) >= maxPerAssoc) return false;
    if ((assocOppCount.get(aId)?.get(hAssoc) ?? 0) >= maxPerAssoc) return false;
    return true;
  };

  const candidatesFor = (hIdx: number): number[] => {
    const out: number[] = [];
    for (let aIdx = 0; aIdx < n; aIdx++) {
      if (!usedIn[aIdx] && canPair(hIdx, aIdx)) out.push(aIdx);
    }
    return out;
  };

  const solve = (placed: number): boolean => {
    if (placed === n) return true;
    if (++steps > maxSteps) return false;

    // MRV: pick unassigned home slot with fewest valid away options
    let bestH = -1;
    let bestCands: number[] = [];
    for (let h = 0; h < n; h++) {
      if (assign[h] !== -1) continue;
      const cands = candidatesFor(h);
      if (cands.length === 0) return false;
      if (bestH === -1 || cands.length < bestCands.length) {
        bestH = h;
        bestCands = cands;
        if (cands.length === 1) break;
      }
    }

    // Shuffle candidates deterministically
    for (let i = bestCands.length - 1; i > 0; i--) {
      const j = rng.nextInt(0, i);
      [bestCands[i], bestCands[j]] = [bestCands[j], bestCands[i]];
    }

    const hId = groupIds[bestH];
    const hAssoc = assocOf.get(hId) ?? '';
    for (const aIdx of bestCands) {
      const aId = groupIds[aIdx];
      const aAssoc = assocOf.get(aId) ?? '';
      assign[bestH] = aIdx;
      usedIn[aIdx] = true;
      assocOppCount.get(hId)?.set(aAssoc, (assocOppCount.get(hId)?.get(aAssoc) ?? 0) + 1);
      assocOppCount.get(aId)?.set(hAssoc, (assocOppCount.get(aId)?.get(hAssoc) ?? 0) + 1);
      existingOpponents.get(hId)?.add(aId);
      existingOpponents.get(aId)?.add(hId);

      if (solve(placed + 1)) return true;

      assign[bestH] = -1;
      usedIn[aIdx] = false;
      assocOppCount.get(hId)?.set(aAssoc, (assocOppCount.get(hId)?.get(aAssoc) ?? 1) - 1);
      assocOppCount.get(aId)?.set(hAssoc, (assocOppCount.get(aId)?.get(hAssoc) ?? 1) - 1);
      existingOpponents.get(hId)?.delete(aId);
      existingOpponents.get(aId)?.delete(hId);
    }

    return false;
  };

  if (!solve(0)) return null;
  return assign.map((aIdx, hIdx) => ({
    homeClubId: groupIds[hIdx],
    awayClubId: groupIds[aIdx],
  }));
}

/**
 * Finds a perfect bipartite matching between leftGroup (Home) and rightGroup (Away)
 * respecting association protection, no duplicate opponents, and maxPerAssoc.
 */
function findBipartiteMatching(
  leftIds: string[],
  rightIds: string[],
  assocOf: Map<string, string>,
  assocOppCount: Map<string, Map<string, number>>,
  existingOpponents: Map<string, Set<string>>,
  maxPerAssoc: number,
  forbidSameAssoc: boolean,
  rng: SeededRng,
  maxSteps: number = 4000
): DrawPair[] | null {
  const n = leftIds.length;
  const usedRight = new Array<boolean>(n).fill(false);
  const assign = new Array<number>(n).fill(-1);
  let steps = 0;

  const canPair = (lIdx: number, rIdx: number): boolean => {
    const lId = leftIds[lIdx];
    const rId = rightIds[rIdx];
    if (lId === rId) return false;
    if (existingOpponents.get(lId)?.has(rId)) return false;
    const lAssoc = assocOf.get(lId) ?? '';
    const rAssoc = assocOf.get(rId) ?? '';
    if (forbidSameAssoc && lAssoc === rAssoc) return false;
    if ((assocOppCount.get(lId)?.get(rAssoc) ?? 0) >= maxPerAssoc) return false;
    if ((assocOppCount.get(rId)?.get(lAssoc) ?? 0) >= maxPerAssoc) return false;
    return true;
  };

  const candidatesFor = (lIdx: number): number[] => {
    const out: number[] = [];
    for (let rIdx = 0; rIdx < n; rIdx++) {
      if (!usedRight[rIdx] && canPair(lIdx, rIdx)) out.push(rIdx);
    }
    return out;
  };

  const solve = (placed: number): boolean => {
    if (placed === n) return true;
    if (++steps > maxSteps) return false;

    let bestL = -1;
    let bestCands: number[] = [];
    for (let l = 0; l < n; l++) {
      if (assign[l] !== -1) continue;
      const cands = candidatesFor(l);
      if (cands.length === 0) return false;
      if (bestL === -1 || cands.length < bestCands.length) {
        bestL = l;
        bestCands = cands;
        if (cands.length === 1) break;
      }
    }

    for (let i = bestCands.length - 1; i > 0; i--) {
      const j = rng.nextInt(0, i);
      [bestCands[i], bestCands[j]] = [bestCands[j], bestCands[i]];
    }

    const lId = leftIds[bestL];
    const lAssoc = assocOf.get(lId) ?? '';
    for (const rIdx of bestCands) {
      const rId = rightIds[rIdx];
      const rAssoc = assocOf.get(rId) ?? '';
      assign[bestL] = rIdx;
      usedRight[rIdx] = true;
      assocOppCount.get(lId)?.set(rAssoc, (assocOppCount.get(lId)?.get(rAssoc) ?? 0) + 1);
      assocOppCount.get(rId)?.set(lAssoc, (assocOppCount.get(rId)?.get(lAssoc) ?? 0) + 1);
      existingOpponents.get(lId)?.add(rId);
      existingOpponents.get(rId)?.add(lId);

      if (solve(placed + 1)) return true;

      assign[bestL] = -1;
      usedRight[rIdx] = false;
      assocOppCount.get(lId)?.set(rAssoc, (assocOppCount.get(lId)?.get(rAssoc) ?? 1) - 1);
      assocOppCount.get(rId)?.set(lAssoc, (assocOppCount.get(rId)?.get(lAssoc) ?? 1) - 1);
      existingOpponents.get(lId)?.delete(rId);
      existingOpponents.get(rId)?.delete(lId);
    }

    return false;
  };

  if (!solve(0)) return null;
  return assign.map((rIdx, lIdx) => ({
    homeClubId: leftIds[lIdx],
    awayClubId: rightIds[rIdx],
  }));
}

/**
 * Finds a perfect undirected matching (n/2 disjoint pairs) within an even-sized pot,
 * respecting national association protection, no duplicate opponents, and maxPerAssoc.
 */
function findUndirectedPotMatching(
  potIds: string[],
  assocOf: Map<string, string>,
  assocOppCount: Map<string, Map<string, number>>,
  existingOpponents: Map<string, Set<string>>,
  maxPerAssoc: number,
  forbidSameAssoc: boolean,
  rng: SeededRng,
  maxSteps: number = 2000
): Array<[string, string]> | null {
  const n = potIds.length;
  if (n % 2 !== 0) return null;
  const used = new Array<boolean>(n).fill(false);
  const chosen: Array<[string, string]> = [];
  let steps = 0;

  const canPair = (i: number, j: number): boolean => {
    if (i === j) return false;
    const u = potIds[i];
    const v = potIds[j];
    if (existingOpponents.get(u)?.has(v)) return false;
    const uAssoc = assocOf.get(u) ?? '';
    const vAssoc = assocOf.get(v) ?? '';
    if (forbidSameAssoc && uAssoc === vAssoc) return false;
    if ((assocOppCount.get(u)?.get(vAssoc) ?? 0) >= maxPerAssoc) return false;
    if ((assocOppCount.get(v)?.get(uAssoc) ?? 0) >= maxPerAssoc) return false;
    return true;
  };

  const solve = (): boolean => {
    if (chosen.length === n / 2) return true;
    if (++steps > maxSteps) return false;

    let bestI = -1;
    let bestCands: number[] = [];
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      const cands: number[] = [];
      for (let j = i + 1; j < n; j++) {
        if (!used[j] && canPair(i, j)) cands.push(j);
      }
      if (cands.length === 0) return false;
      if (bestI === -1 || cands.length < bestCands.length) {
        bestI = i;
        bestCands = cands;
        if (cands.length === 1) break;
      }
    }
    if (bestI === -1) return true;

    for (let k = bestCands.length - 1; k > 0; k--) {
      const r = rng.nextInt(0, k);
      [bestCands[k], bestCands[r]] = [bestCands[r], bestCands[k]];
    }

    const u = potIds[bestI];
    const uAssoc = assocOf.get(u) ?? '';
    used[bestI] = true;
    for (const j of bestCands) {
      const v = potIds[j];
      const vAssoc = assocOf.get(v) ?? '';
      used[j] = true;
      chosen.push([u, v]);
      assocOppCount.get(u)?.set(vAssoc, (assocOppCount.get(u)?.get(vAssoc) ?? 0) + 1);
      assocOppCount.get(v)?.set(uAssoc, (assocOppCount.get(v)?.get(uAssoc) ?? 0) + 1);
      existingOpponents.get(u)?.add(v);
      existingOpponents.get(v)?.add(u);

      if (solve()) return true;

      chosen.pop();
      used[j] = false;
      assocOppCount.get(u)?.set(vAssoc, (assocOppCount.get(u)?.get(vAssoc) ?? 1) - 1);
      assocOppCount.get(v)?.set(uAssoc, (assocOppCount.get(v)?.get(uAssoc) ?? 1) - 1);
      existingOpponents.get(u)?.delete(v);
      existingOpponents.get(v)?.delete(u);
    }
    used[bestI] = false;
    return false;
  };

  return solve() ? chosen : null;
}

/**
 * Packs a regular set of matches (18 matches per matchday) into M matchdays
 * such that every club plays exactly once per matchday, using deterministic backtracking + swap.
 */
function assignMatchesToMatchdays(
  matches: DrawPair[],
  numMatchdays: number,
  rng: SeededRng
): DrawPair[][] {
  const clubIds = Array.from(
    new Set(matches.flatMap((m) => [m.homeClubId, m.awayClubId]))
  );
  const perRound = clubIds.length / 2;
  const remaining = [...matches];
  for (let i = remaining.length - 1; i > 0; i--) {
    const j = rng.nextInt(0, i);
    [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
  }

  const rounds: DrawPair[][] = Array.from({ length: numMatchdays }, () => []);
  const usedInRound: Set<string>[] = Array.from({ length: numMatchdays }, () => new Set());

  // Attempt direct 1-factor extraction per round with backtracking on last matches
  const tryGreedyWithBacktrack = (): boolean => {
    for (let r = 0; r < numMatchdays; r++) {
      rounds[r] = [];
      usedInRound[r] = new Set();
    }
    const pool = [...remaining];

    const findMatchingInPool = (roundIdx: number): boolean => {
      if (rounds[roundIdx].length === perRound) return true;
      // Pick club not yet in roundIdx with fewest available edges in pool
      const availByClub = new Map<string, number[]>();
      for (const cid of clubIds) {
        if (!usedInRound[roundIdx].has(cid)) availByClub.set(cid, []);
      }
      for (let i = 0; i < pool.length; i++) {
        const m = pool[i];
        if (!usedInRound[roundIdx].has(m.homeClubId) && !usedInRound[roundIdx].has(m.awayClubId)) {
          availByClub.get(m.homeClubId)?.push(i);
          availByClub.get(m.awayClubId)?.push(i);
        }
      }
      let bestClub: string | null = null;
      let bestIndices: number[] = [];
      for (const [cid, idxs] of availByClub.entries()) {
        if (idxs.length === 0) return false;
        if (!bestClub || idxs.length < bestIndices.length) {
          bestClub = cid;
          bestIndices = idxs;
          if (idxs.length === 1) break;
        }
      }
      if (!bestClub) return true;

      for (const idx of bestIndices) {
        const chosen = pool[idx];
        pool.splice(idx, 1);
        rounds[roundIdx].push(chosen);
        usedInRound[roundIdx].add(chosen.homeClubId);
        usedInRound[roundIdx].add(chosen.awayClubId);

        if (findMatchingInPool(roundIdx)) return true;

        rounds[roundIdx].pop();
        usedInRound[roundIdx].delete(chosen.homeClubId);
        usedInRound[roundIdx].delete(chosen.awayClubId);
        pool.splice(idx, 0, chosen);
      }
      return false;
    };

    for (let r = 0; r < numMatchdays; r++) {
      if (!findMatchingInPool(r)) return false;
    }
    return pool.length === 0;
  };

  for (let attempt = 0; attempt < 24; attempt++) {
    if (tryGreedyWithBacktrack()) return rounds;
    for (let i = remaining.length - 1; i > 0; i--) {
      const j = rng.nextInt(0, i);
      [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
    }
  }

  return rounds;
}

/**
 * Deterministic League Phase draw with association protection (<= 2 opponents per country,
 * no same-association opponents) and balanced Home/Away pot structure:
 * - UCL & UEL: 4 pots x 9 clubs, 1 Home + 1 Away against every pot (8 matches)
 * - UECL: 6 pots x 6 clubs grouped in 3 pot-pairs (1-2, 3-4, 5-6), 1 Home + 1 Away per pair (6 matches)
 */
export function drawLeaguePhaseMatches(
  participantIds: string[],
  clubs: Record<string, Club>,
  leagues: League[],
  ruleSet: CompetitionRuleSet,
  season: number,
  leaguePhaseDates: string[],
  baseSeed: number,
  uefaState?: UefaCoefficientsState,
  titleHolderClubId?: string,
  baseStartYear = 2026
): {
  entries: LeaguePhaseEntry[];
  fixtures: EuropeanMatchFixture[];
} {
  const leagueById = new Map(leagues.map((l) => [l.id, l]));
  const assocOf = new Map<string, string>();
  for (const cid of participantIds) {
    assocOf.set(cid, getClubAssociation(cid, clubs, leagueById));
  }

  // Sort by club coefficient descending (forcing title holder to Pot 1 Slot 1)
  const sortedIds = [...participantIds].sort((a, b) => {
    if (titleHolderClubId && a === titleHolderClubId) return -1;
    if (titleHolderClubId && b === titleHolderClubId) return 1;
    const assocA = assocOf.get(a) ?? '';
    const assocB = assocOf.get(b) ?? '';
    const coeffA = computeClubUefaCoefficient(
      clubs[a],
      uefaState?.associations[assocA]?.rolling5YearScore ?? 45
    );
    const coeffB = computeClubUefaCoefficient(
      clubs[b],
      uefaState?.associations[assocB]?.rolling5YearScore ?? 45
    );
    if (coeffB !== coeffA) return coeffB - coeffA;
    return a.localeCompare(b);
  });

  const potCount = ruleSet.leaguePhase.potCount;
  const teamsPerPot = ruleSet.leaguePhase.teamsPerPot;
  const pots: string[][] = [];
  for (let p = 0; p < potCount; p++) {
    pots.push(sortedIds.slice(p * teamsPerPot, (p + 1) * teamsPerPot));
  }

  const entries: LeaguePhaseEntry[] = sortedIds.map((cid, idx) => {
    const assoc = assocOf.get(cid) ?? 'Unknown';
    return {
      clubId: cid,
      associationId: assoc,
      clubCoefficient: computeClubUefaCoefficient(
        clubs[cid],
        uefaState?.associations[assoc]?.rolling5YearScore ?? 45
      ),
      pot: Math.floor(idx / teamsPerPot) + 1,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      awayGoalsFor: 0,
      awayWins: 0,
      disciplinaryPoints: 0,
      points: 0,
      opponentIds: [],
      qualificationStatus: 'PENDING',
    };
  });

  const activeAssociations = new Set(assocOf.values()).size;
  const strictPotAttempts = activeAssociations >= 18 ? 100 : 40;
  let drawnPairs: DrawPair[] | null = null;

  for (let seedOffset = 0; seedOffset < strictPotAttempts && !drawnPairs; seedOffset++) {
    const attemptRng = createRng(baseSeed + seedOffset * 977);
    const assocOppCount = new Map<string, Map<string, number>>();
    const existingOpponents = new Map<string, Set<string>>();
    for (const cid of sortedIds) {
      assocOppCount.set(cid, new Map());
      existingOpponents.set(cid, new Set());
    }

    const pairs: DrawPair[] = [];
    let ok = true;

    if (ruleSet.leaguePhase.potPairingMode === 'ALL_POTS_1H_1A') {
      // 4 pots x 9: 4 intra-pot derangements + 6*2 cross-pot bipartite matchings
      for (let p = 0; p < potCount && ok; p++) {
        const res = findDirectedDerangement(
          pots[p],
          assocOf,
          assocOppCount,
          existingOpponents,
          ruleSet.leaguePhase.maxOpponentsPerAssociation,
          ruleSet.leaguePhase.forbidSameAssociation,
          attemptRng
        );
        if (!res) {
          ok = false;
        } else {
          pairs.push(...res);
        }
      }
      for (let p = 0; p < potCount && ok; p++) {
        for (let q = p + 1; q < potCount && ok; q++) {
          const m1 = findBipartiteMatching(
            pots[p],
            pots[q],
            assocOf,
            assocOppCount,
            existingOpponents,
            ruleSet.leaguePhase.maxOpponentsPerAssociation,
            ruleSet.leaguePhase.forbidSameAssociation,
            attemptRng
          );
          if (!m1) {
            ok = false;
            break;
          }
          pairs.push(...m1);

          const m2 = findBipartiteMatching(
            pots[q],
            pots[p],
            assocOf,
            assocOppCount,
            existingOpponents,
            ruleSet.leaguePhase.maxOpponentsPerAssociation,
            ruleSet.leaguePhase.forbidSameAssociation,
            attemptRng
          );
          if (!m2) {
            ok = false;
            break;
          }
          pairs.push(...m2);
        }
      }
    } else {
      // UECL: 6 pots x 6 — 1 opponent from EACH of the 6 pots,
      // and 1 Home + 1 Away within each pot-pair {1,2}, {3,4}, {5,6}
      const intraPairsByPot: Array<Array<[string, string]>> = [];
      for (let p = 0; p < potCount && ok; p++) {
        const matching = findUndirectedPotMatching(
          pots[p],
          assocOf,
          assocOppCount,
          existingOpponents,
          ruleSet.leaguePhase.maxOpponentsPerAssociation,
          ruleSet.leaguePhase.forbidSameAssociation,
          attemptRng
        );
        if (!matching) ok = false;
        else intraPairsByPot.push(matching);
      }

      // Partner-pot bipartite matchings for pairs (0,1), (2,3), (4,5)
      for (let pairIdx = 0; pairIdx < 3 && ok; pairIdx++) {
        const pA = pairIdx * 2;
        const pB = pairIdx * 2 + 1;
        const mA = intraPairsByPot[pA];
        const mB = intraPairsByPot[pB];
        let partnerOk = false;

        // Try up to 16 random orientations of the 3+3 intra-pot edges so 3x3 partner matchings succeed
        for (let ori = 0; ori < 16 && !partnerOk; ori++) {
          const homeInA: string[] = [];
          const awayInA: string[] = [];
          const oriA: DrawPair[] = [];
          for (const [u, v] of mA) {
            if (attemptRng.nextFloat() < 0.5) {
              homeInA.push(u);
              awayInA.push(v);
              oriA.push({ homeClubId: u, awayClubId: v });
            } else {
              homeInA.push(v);
              awayInA.push(u);
              oriA.push({ homeClubId: v, awayClubId: u });
            }
          }

          const homeInB: string[] = [];
          const awayInB: string[] = [];
          const oriB: DrawPair[] = [];
          for (const [u, v] of mB) {
            if (attemptRng.nextFloat() < 0.5) {
              homeInB.push(u);
              awayInB.push(v);
              oriB.push({ homeClubId: u, awayClubId: v });
            } else {
              homeInB.push(v);
              awayInB.push(u);
              oriB.push({ homeClubId: v, awayClubId: u });
            }
          }

          // Snapshot state before trying partner matchings
          const snapOpp = new Map<string, Set<string>>();
          const snapCount = new Map<string, Map<string, number>>();
          for (const cid of [...pots[pA], ...pots[pB]]) {
            snapOpp.set(cid, new Set(existingOpponents.get(cid)));
            snapCount.set(cid, new Map(assocOppCount.get(cid)));
          }

          const pm1 = findBipartiteMatching(
            awayInA,
            homeInB,
            assocOf,
            assocOppCount,
            existingOpponents,
            ruleSet.leaguePhase.maxOpponentsPerAssociation,
            ruleSet.leaguePhase.forbidSameAssociation,
            attemptRng
          );
          const pm2 = pm1
            ? findBipartiteMatching(
                awayInB,
                homeInA,
                assocOf,
                assocOppCount,
                existingOpponents,
                ruleSet.leaguePhase.maxOpponentsPerAssociation,
                ruleSet.leaguePhase.forbidSameAssociation,
                attemptRng
              )
            : null;

          if (pm1 && pm2) {
            pairs.push(...oriA, ...oriB, ...pm1, ...pm2);
            partnerOk = true;
          } else {
            for (const cid of [...pots[pA], ...pots[pB]]) {
              existingOpponents.set(cid, snapOpp.get(cid)!);
              assocOppCount.set(cid, snapCount.get(cid)!);
            }
          }
        }
        if (!partnerOk) ok = false;
      }

      // Cross-pair pot-exact bipartite matchings for pairs (0,1), (0,2), (1,2)
      for (let a = 0; a < 3 && ok; a++) {
        for (let b = a + 1; b < 3 && ok; b++) {
          const pA0 = pots[a * 2];
          const pA1 = pots[a * 2 + 1];
          const pB0 = pots[b * 2];
          const pB1 = pots[b * 2 + 1];
          const flip = attemptRng.nextFloat() < 0.5;
          const legs: Array<[string[], string[]]> = flip
            ? [
                [pB0, pA0],
                [pA0, pB1],
                [pA1, pB0],
                [pB1, pA1],
              ]
            : [
                [pA0, pB0],
                [pB1, pA0],
                [pB0, pA1],
                [pA1, pB1],
              ];
          for (const [leftG, rightG] of legs) {
            const m = findBipartiteMatching(
              leftG,
              rightG,
              assocOf,
              assocOppCount,
              existingOpponents,
              ruleSet.leaguePhase.maxOpponentsPerAssociation,
              ruleSet.leaguePhase.forbidSameAssociation,
              attemptRng
            );
            if (!m) {
              ok = false;
              break;
            }
            pairs.push(...m);
          }
        }
      }
    }

    if (ok) drawnPairs = pairs;
  }

  // Secondary global solver:
  // 1) First tries STRICT pot-quota backtracking (0 pot violations + 0 same-assoc)
  // 2) Only if strict pot quotas are mathematically infeasible, runs pot-preferring backtracking
  //    keeping forbidSameAssociation=true and maxOpponentsPerAssociation<=2 as HARD constraints.
  if (!drawnPairs) {
    const potIndexOf = new Map<string, number>();
    pots.forEach((pList, pIdx) => pList.forEach((cid) => potIndexOf.set(cid, pIdx)));
    const perClubHome = ruleSet.leaguePhase.matchesPerTeam / 2;
    const totalNeeded = sortedIds.length * perClubHome;
    const isPairedMode = ruleSet.leaguePhase.potPairingMode !== 'ALL_POTS_1H_1A';

    const runGlobalAttempt = (enforceStrictPots: boolean): DrawPair[] | null => {
      const attemptCount = enforceStrictPots ? 20 : 15;
      for (let gSeed = 0; gSeed < attemptCount; gSeed++) {
        const gRng = createRng(baseSeed + (enforceStrictPots ? 5003 : 9001) + gSeed * 313);
        const homeLeft = new Map<string, number>();
        const awayLeft = new Map<string, number>();
        const assocOppCount = new Map<string, Map<string, number>>();
        const existingOpponents = new Map<string, Set<string>>();
        const homePotLeft = new Map<string, number[]>();
        const awayPotLeft = new Map<string, number[]>();
        const pairHomeLeft = new Map<string, number[]>();
        const pairAwayLeft = new Map<string, number[]>();

        for (const cid of sortedIds) {
          homeLeft.set(cid, perClubHome);
          awayLeft.set(cid, perClubHome);
          assocOppCount.set(cid, new Map());
          existingOpponents.set(cid, new Set());
          homePotLeft.set(cid, Array(potCount).fill(1));
          awayPotLeft.set(cid, Array(potCount).fill(1));
          pairHomeLeft.set(cid, [1, 1, 1]);
          pairAwayLeft.set(cid, [1, 1, 1]);
        }

        const pairs: DrawPair[] = [];
        let steps = 0;

        const canUsePot = (hId: string, aId: string): boolean => {
          const hp = potIndexOf.get(hId) ?? 0;
          const ap = potIndexOf.get(aId) ?? 0;
          if (!isPairedMode) {
            return (homePotLeft.get(hId)![ap] ?? 0) > 0 && (awayPotLeft.get(aId)![hp] ?? 0) > 0;
          }
          const hNeedsPot = (homePotLeft.get(hId)![ap] ?? 0) > 0 && (awayPotLeft.get(hId)![ap] ?? 0) > 0;
          const aNeedsPot = (homePotLeft.get(aId)![hp] ?? 0) > 0 && (awayPotLeft.get(aId)![hp] ?? 0) > 0;
          const hPair = Math.floor(ap / 2);
          const aPair = Math.floor(hp / 2);
          return (
            hNeedsPot &&
            aNeedsPot &&
            (pairHomeLeft.get(hId)![hPair] ?? 0) > 0 &&
            (pairAwayLeft.get(aId)![aPair] ?? 0) > 0
          );
        };

        const solveGlobal = (): boolean => {
          if (pairs.length === totalNeeded) return true;
          if (++steps > 12000) return false;

          let bestH: string | null = null;
          let bestCands: string[] = [];
          for (const hId of sortedIds) {
            if ((homeLeft.get(hId) ?? 0) <= 0) continue;
            const hAssoc = assocOf.get(hId) ?? '';
            const cands: string[] = [];
            for (const aId of sortedIds) {
              if (aId === hId) continue;
              if ((awayLeft.get(aId) ?? 0) <= 0) continue;
              if (existingOpponents.get(hId)?.has(aId)) continue;
              const aAssoc = assocOf.get(aId) ?? '';
              if (ruleSet.leaguePhase.forbidSameAssociation && hAssoc === aAssoc) continue;
              if ((assocOppCount.get(hId)?.get(aAssoc) ?? 0) >= ruleSet.leaguePhase.maxOpponentsPerAssociation) continue;
              if ((assocOppCount.get(aId)?.get(hAssoc) ?? 0) >= ruleSet.leaguePhase.maxOpponentsPerAssociation) continue;
              if (enforceStrictPots && !canUsePot(hId, aId)) continue;
              cands.push(aId);
            }
            if (cands.length < (homeLeft.get(hId) ?? 0)) return false;
            if (!bestH || cands.length < bestCands.length) {
              bestH = hId;
              bestCands = cands;
            }
          }
          if (!bestH) return true;

          for (let i = bestCands.length - 1; i > 0; i--) {
            const j = gRng.nextInt(0, i);
            [bestCands[i], bestCands[j]] = [bestCands[j], bestCands[i]];
          }
          if (!enforceStrictPots) {
            bestCands.sort((a, b) => (canUsePot(bestH!, b) ? 1 : 0) - (canUsePot(bestH!, a) ? 1 : 0));
          }

          const hAssoc = assocOf.get(bestH) ?? '';
          const hp = potIndexOf.get(bestH) ?? 0;
          for (const aId of bestCands) {
            const aAssoc = assocOf.get(aId) ?? '';
            const ap = potIndexOf.get(aId) ?? 0;
            pairs.push({ homeClubId: bestH, awayClubId: aId });
            homeLeft.set(bestH, (homeLeft.get(bestH) ?? 1) - 1);
            awayLeft.set(aId, (awayLeft.get(aId) ?? 1) - 1);
            assocOppCount.get(bestH)?.set(aAssoc, (assocOppCount.get(bestH)?.get(aAssoc) ?? 0) + 1);
            assocOppCount.get(aId)?.set(hAssoc, (assocOppCount.get(aId)?.get(hAssoc) ?? 0) + 1);
            existingOpponents.get(bestH)?.add(aId);
            existingOpponents.get(aId)?.add(bestH);
            homePotLeft.get(bestH)![ap] -= 1;
            awayPotLeft.get(aId)![hp] -= 1;
            if (isPairedMode) {
              pairHomeLeft.get(bestH)![Math.floor(ap / 2)] -= 1;
              pairAwayLeft.get(aId)![Math.floor(hp / 2)] -= 1;
            }

            if (solveGlobal()) return true;

            pairs.pop();
            homeLeft.set(bestH, (homeLeft.get(bestH) ?? 0) + 1);
            awayLeft.set(aId, (awayLeft.get(aId) ?? 0) + 1);
            assocOppCount.get(bestH)?.set(aAssoc, (assocOppCount.get(bestH)?.get(aAssoc) ?? 1) - 1);
            assocOppCount.get(aId)?.set(hAssoc, (assocOppCount.get(aId)?.get(hAssoc) ?? 1) - 1);
            existingOpponents.get(bestH)?.delete(aId);
            existingOpponents.get(aId)?.delete(bestH);
            homePotLeft.get(bestH)![ap] += 1;
            awayPotLeft.get(aId)![hp] += 1;
            if (isPairedMode) {
              pairHomeLeft.get(bestH)![Math.floor(ap / 2)] += 1;
              pairAwayLeft.get(aId)![Math.floor(hp / 2)] += 1;
            }
          }
          return false;
        };

        if (solveGlobal()) return pairs;
      }
      return null;
    };

    drawnPairs = runGlobalAttempt(true) ?? runGlobalAttempt(false);
  }

  // Fallback with relaxed maxPerAssoc=3 if an exotic custom DB lacks association diversity
  if (!drawnPairs) {
    const fallbackRng = createRng(baseSeed + 7777);
    const assocOppCount = new Map<string, Map<string, number>>();
    const existingOpponents = new Map<string, Set<string>>();
    for (const cid of sortedIds) {
      assocOppCount.set(cid, new Map());
      existingOpponents.set(cid, new Set());
    }
    const pairs: DrawPair[] = [];
    const groups =
      ruleSet.leaguePhase.potPairingMode === 'ALL_POTS_1H_1A'
        ? pots
        : [
            [...pots[0], ...pots[1]],
            [...pots[2], ...pots[3]],
            [...pots[4], ...pots[5]],
          ];
    for (const g of groups) {
      const r = findDirectedDerangement(g, assocOf, assocOppCount, existingOpponents, 4, false, fallbackRng);
      if (r) pairs.push(...r);
    }
    for (let a = 0; a < groups.length; a++) {
      for (let b = a + 1; b < groups.length; b++) {
        const m1 = findBipartiteMatching(groups[a], groups[b], assocOf, assocOppCount, existingOpponents, 4, false, fallbackRng);
        const m2 = findBipartiteMatching(groups[b], groups[a], assocOf, assocOppCount, existingOpponents, 4, false, fallbackRng);
        if (m1) pairs.push(...m1);
        if (m2) pairs.push(...m2);
      }
    }
    drawnPairs = pairs;
  }

  const numMds = ruleSet.leaguePhase.matchesPerTeam;
  const roundBuckets = assignMatchesToMatchdays(drawnPairs, numMds, createRng(baseSeed + 333));
  const y1 = baseStartYear + season - 1;
  const seasonLabel = `${y1}/${String((y1 + 1) % 100).padStart(2, '0')}`;

  const fixtures: EuropeanMatchFixture[] = [];
  for (let md = 0; md < numMds; md++) {
    const mdPairs = roundBuckets[md] ?? [];
    const dateISO = leaguePhaseDates[md] ?? leaguePhaseDates[leaguePhaseDates.length - 1];
    const isFinalMd = md === numMds - 1;
    for (let i = 0; i < mdPairs.length; i++) {
      const p = mdPairs[i];
      fixtures.push({
        id: `${ruleSet.id.toLowerCase()}-s${season}-md${md + 1}-m${i}`,
        competitionId: ruleSet.id,
        season: seasonLabel,
        stage: 'LEAGUE_PHASE',
        matchday: md + 1,
        dateISO,
        kickoffCET: isFinalMd || i >= 2 ? '21:00' : '18:45',
        homeClubId: p.homeClubId,
        awayClubId: p.awayClubId,
        status: 'SCHEDULED',
      });
    }
  }

  return { entries, fixtures };
}

function compareByCriterion(
  a: LeaguePhaseEntry,
  b: LeaguePhaseEntry,
  criterion: TiebreakerCriterion
): number {
  switch (criterion) {
    case 'GOAL_DIFF':
      return b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst);
    case 'GOALS_FOR':
      return b.goalsFor - a.goalsFor;
    case 'AWAY_GOALS_FOR':
      return b.awayGoalsFor - a.awayGoalsFor;
    case 'WINS':
      return b.wins - a.wins;
    case 'AWAY_WINS':
      return b.awayWins - a.awayWins;
    case 'OPPONENTS_POINTS':
      return (b.opponentsPoints ?? 0) - (a.opponentsPoints ?? 0);
    case 'OPPONENTS_GOAL_DIFF':
      return (b.opponentsGoalDiff ?? 0) - (a.opponentsGoalDiff ?? 0);
    case 'OPPONENTS_GOALS_FOR':
      return (b.opponentsGoalsFor ?? 0) - (a.opponentsGoalsFor ?? 0);
    case 'DISCIPLINARY_POINTS_ASC':
      return a.disciplinaryPoints - b.disciplinaryPoints;
    case 'CLUB_COEFFICIENT':
      return b.clubCoefficient - a.clubCoefficient;
  }
}

/**
 * Pure two-pass League Phase standings sorter applying UEFA 10-criteria tiebreakers
 * and assigning qualification bands (1-8 R16, 9-16 PO Seeded, 17-24 PO Unseeded, 25-36 Eliminated).
 */
export function sortLeaguePhaseStandings(
  entries: LeaguePhaseEntry[],
  ruleSet: CompetitionRuleSet,
  markFinalBands: boolean = true
): LeaguePhaseEntry[] {
  const byId = new Map(entries.map((e) => [e.clubId, e]));
  const enriched = entries.map((e) => {
    let oppPts = 0;
    let oppGd = 0;
    let oppGf = 0;
    for (const oid of e.opponentIds) {
      const o = byId.get(oid);
      if (!o) continue;
      oppPts += o.points;
      oppGd += o.goalsFor - o.goalsAgainst;
      oppGf += o.goalsFor;
    }
    return {
      ...e,
      opponentsPoints: oppPts,
      opponentsGoalDiff: oppGd,
      opponentsGoalsFor: oppGf,
    };
  });

  enriched.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    for (const crit of ruleSet.leaguePhase.tiebreakers) {
      const diff = compareByCriterion(a, b, crit);
      if (diff !== 0) return diff;
    }
    return a.clubId.localeCompare(b.clubId);
  });

  return enriched.map((e, idx) => {
    const rank = idx + 1;
    let qualificationStatus: LeaguePhaseEntry['qualificationStatus'] = 'PENDING';
    if (markFinalBands || e.played > 0) {
      if (rank <= ruleSet.leaguePhase.directR16Range[1]) {
        qualificationStatus = 'R16_DIRECT';
      } else if (rank <= ruleSet.leaguePhase.playoffSeededRange[1]) {
        qualificationStatus = 'KO_PLAYOFF_SEEDED';
      } else if (rank <= ruleSet.leaguePhase.playoffUnseededRange[1]) {
        qualificationStatus = 'KO_PLAYOFF_UNSEEDED';
      } else {
        qualificationStatus = 'ELIMINATED';
      }
    }
    return { ...e, qualificationStatus };
  });
}

/**
 * Recomputes the full 36-club League Phase table from played matches.
 */
export function recomputeLeaguePhaseTable(
  baseEntries: LeaguePhaseEntry[],
  matches: CupRoundMatch[],
  ruleSet: CompetitionRuleSet
): LeaguePhaseEntry[] {
  const map = new Map<string, LeaguePhaseEntry>();
  for (const e of baseEntries) {
    map.set(e.clubId, {
      ...e,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      awayGoalsFor: 0,
      awayWins: 0,
      points: 0,
      opponentIds: [],
    });
  }

  for (const m of matches) {
    if (m.stage !== 'LEAGUE_PHASE') continue;
    const h = map.get(m.homeClubId);
    const a = map.get(m.awayClubId);
    if (!h || !a) continue;
    h.opponentIds.push(a.clubId);
    a.opponentIds.push(h.clubId);
    if (!m.played || m.homeGoals === undefined || m.awayGoals === undefined) continue;

    h.played += 1;
    a.played += 1;
    h.goalsFor += m.homeGoals;
    h.goalsAgainst += m.awayGoals;
    a.goalsFor += m.awayGoals;
    a.goalsAgainst += m.homeGoals;
    a.awayGoalsFor += m.awayGoals;

    if (m.homeGoals > m.awayGoals) {
      h.wins += 1;
      h.points += 3;
      a.losses += 1;
    } else if (m.awayGoals > m.homeGoals) {
      a.wins += 1;
      a.awayWins += 1;
      a.points += 3;
      h.losses += 1;
    } else {
      h.draws += 1;
      a.draws += 1;
      h.points += 1;
      a.points += 1;
    }
  }

  const allCompleted = Array.from(map.values()).every(
    (e) => e.played >= ruleSet.leaguePhase.matchesPerTeam
  );
  return sortLeaguePhaseStandings(Array.from(map.values()), ruleSet, allCompleted);
}

/**
 * Resolves a two-legged UEFA tie with away goals disabled:
 * aggregate sum -> 30-min Extra Time -> Penalty Shootout if still level.
 */
export function resolveTwoLeggedTie(params: {
  leg1HomeGoals: number; // Unseeded club home
  leg1AwayGoals: number; // Seeded club away
  leg2HomeGoals: number; // Seeded club home
  leg2AwayGoals: number; // Unseeded club away
  leg2HomeClubId: string;
  leg2AwayClubId: string;
  rng: SeededRng;
}): {
  winnerClubId: string;
  wentToExtraTime: boolean;
  penalties?: { home: number; away: number };
  finalLeg2HomeGoals: number;
  finalLeg2AwayGoals: number;
} {
  const aggHome = params.leg1AwayGoals + params.leg2HomeGoals;
  const aggAway = params.leg1HomeGoals + params.leg2AwayGoals;
  if (aggHome > aggAway) {
    return {
      winnerClubId: params.leg2HomeClubId,
      wentToExtraTime: false,
      finalLeg2HomeGoals: params.leg2HomeGoals,
      finalLeg2AwayGoals: params.leg2AwayGoals,
    };
  }
  if (aggAway > aggHome) {
    return {
      winnerClubId: params.leg2AwayClubId,
      wentToExtraTime: false,
      finalLeg2HomeGoals: params.leg2HomeGoals,
      finalLeg2AwayGoals: params.leg2AwayGoals,
    };
  }

  // 30-min Extra Time (small deterministic probability of decisive goal)
  const etHome = params.rng.nextFloat() < 0.28 ? 1 : 0;
  const etAway = params.rng.nextFloat() < 0.24 ? 1 : 0;
  const nextLeg2Home = params.leg2HomeGoals + etHome;
  const nextLeg2Away = params.leg2AwayGoals + etAway;
  if (etHome !== etAway) {
    return {
      winnerClubId: etHome > etAway ? params.leg2HomeClubId : params.leg2AwayClubId,
      wentToExtraTime: true,
      finalLeg2HomeGoals: nextLeg2Home,
      finalLeg2AwayGoals: nextLeg2Away,
    };
  }

  // Penalty shootout (5 kicks + sudden death)
  let penHome = params.rng.nextInt(3, 5);
  let penAway = params.rng.nextInt(3, 5);
  if (penHome === penAway) {
    if (params.rng.nextFloat() < 0.53) penHome += 1;
    else penAway += 1;
  }
  return {
    winnerClubId: penHome > penAway ? params.leg2HomeClubId : params.leg2AwayClubId,
    wentToExtraTime: true,
    penalties: { home: penHome, away: penAway },
    finalLeg2HomeGoals: nextLeg2Home,
    finalLeg2AwayGoals: nextLeg2Away,
  };
}

/**
 * Generates the 8 two-legged Knockout Play-Off ties (positions 9-16 seeded vs 17-24 unseeded).
 * Seeded clubs play Leg 2 at home.
 */
export function buildKnockoutPlayoffTies(
  cupId: string,
  competitionId: EuropeanCompetitionId,
  season: number,
  sortedTable: LeaguePhaseEntry[],
  koDates: [string, string],
  roundIndexLeg1: number,
  rng: SeededRng
): { ties: KnockoutTieNode[]; matches: CupRoundMatch[] } {
  // Paired seeding: (9/10 vs 23/24), (11/12 vs 21/22), (13/14 vs 19/20), (15/16 vs 17/18)
  const pairs: [number, number][] = [
    [8, 23],
    [9, 22],
    [10, 21],
    [11, 20],
    [12, 19],
    [13, 18],
    [14, 17],
    [15, 16],
  ];
  // Slight deterministic swap inside adjacent seed pairs
  for (let k = 0; k < pairs.length; k += 2) {
    if (rng.nextFloat() < 0.5) {
      const tmp = pairs[k][1];
      pairs[k][1] = pairs[k + 1][1];
      pairs[k + 1][1] = tmp;
    }
  }

  const ties: KnockoutTieNode[] = [];
  const matches: CupRoundMatch[] = [];

  for (let i = 0; i < pairs.length; i++) {
    const [sIdx, uIdx] = pairs[i];
    const seeded = sortedTable[sIdx];
    const unseeded = sortedTable[uIdx];
    if (!seeded || !unseeded) continue;

    const tieId = `${cupId}-s${season}-kopo-t${i}`;
    const leg1Id = `${tieId}-l1`;
    const leg2Id = `${tieId}-l2`;

    ties.push({
      tieId,
      competitionId,
      stage: 'KO_PLAYOFF',
      bracketSide: i % 2 === 0 ? 'LEFT' : 'RIGHT',
      slotIndex: i,
      seededClubId: seeded.clubId,
      unseededClubId: unseeded.clubId,
      seededRank: sIdx + 1,
      unseededRank: uIdx + 1,
      leg1MatchId: leg1Id,
      leg2MatchId: leg2Id,
      winnerClubId: null,
      nextTieId: `${cupId}-s${season}-r16-t${i}`,
    });

    matches.push({
      id: leg1Id,
      roundName: 'KO Play-Offs Leg 1',
      roundIndex: roundIndexLeg1,
      homeClubId: unseeded.clubId,
      awayClubId: seeded.clubId,
      played: false,
      stage: 'KO_PLAYOFF',
      leg: 1,
      tieId,
      dateISO: koDates[0],
      kickoffCET: '21:00',
    });
    matches.push({
      id: leg2Id,
      roundName: 'KO Play-Offs Leg 2',
      roundIndex: roundIndexLeg1 + 1,
      homeClubId: seeded.clubId,
      awayClubId: unseeded.clubId,
      played: false,
      stage: 'KO_PLAYOFF',
      leg: 2,
      tieId,
      dateISO: koDates[1],
      kickoffCET: '21:00',
    });
  }

  return { ties, matches };
}

/**
 * Generates the mirrored R16 -> QF -> SF -> Final bracket skeleton and R16 Leg 1/2 matches
 * pairing Top-8 League Phase seeds (2nd leg at home) against the 8 KO Play-Off winners.
 */
export function buildMainKnockoutBracket(
  cupId: string,
  competitionId: EuropeanCompetitionId,
  season: number,
  sortedTable: LeaguePhaseEntry[],
  koPlayoffTies: KnockoutTieNode[],
  r16Dates: [string, string],
  roundIndexR16Leg1: number
): { ties: KnockoutTieNode[]; matches: CupRoundMatch[] } {
  const newTies: KnockoutTieNode[] = [];
  const matches: CupRoundMatch[] = [];

  // Map Top 8 into mirrored LEFT / RIGHT halves so #1 and #2 are on opposite sides
  // Slots 0..3 = LEFT, 4..7 = RIGHT
  const top8Order = [0, 7, 3, 4, 1, 6, 2, 5];
  const r16Ties: KnockoutTieNode[] = [];

  for (let slot = 0; slot < 8; slot++) {
    const seedIdx = top8Order[slot];
    const seeded = sortedTable[seedIdx];
    const poTie = koPlayoffTies[slot];
    const unseededId = poTie?.winnerClubId ?? poTie?.seededClubId ?? sortedTable[8 + slot]?.clubId;
    if (!seeded || !unseededId) continue;

    const tieId = `${cupId}-s${season}-r16-t${slot}`;
    const leg1Id = `${tieId}-l1`;
    const leg2Id = `${tieId}-l2`;
    const qfSlot = Math.floor(slot / 2);

    const tie: KnockoutTieNode = {
      tieId,
      competitionId,
      stage: 'R16',
      bracketSide: slot < 4 ? 'LEFT' : 'RIGHT',
      slotIndex: slot,
      seededClubId: seeded.clubId,
      unseededClubId: unseededId,
      seededRank: seedIdx + 1,
      unseededRank: poTie?.seededRank ?? 16,
      leg1MatchId: leg1Id,
      leg2MatchId: leg2Id,
      winnerClubId: null,
      nextTieId: `${cupId}-s${season}-qf-t${qfSlot}`,
    };
    r16Ties.push(tie);
    newTies.push(tie);

    matches.push({
      id: leg1Id,
      roundName: 'Round of 16 Leg 1',
      roundIndex: roundIndexR16Leg1,
      homeClubId: unseededId,
      awayClubId: seeded.clubId,
      played: false,
      stage: 'R16',
      leg: 1,
      tieId,
      dateISO: r16Dates[0],
      kickoffCET: '21:00',
    });
    matches.push({
      id: leg2Id,
      roundName: 'Round of 16 Leg 2',
      roundIndex: roundIndexR16Leg1 + 1,
      homeClubId: seeded.clubId,
      awayClubId: unseededId,
      played: false,
      stage: 'R16',
      leg: 2,
      tieId,
      dateISO: r16Dates[1],
      kickoffCET: '21:00',
    });
  }

  // Create QF, SF, and FINAL placeholder nodes for complete bracket tree visibility
  for (let q = 0; q < 4; q++) {
    newTies.push({
      tieId: `${cupId}-s${season}-qf-t${q}`,
      competitionId,
      stage: 'QF',
      bracketSide: q < 2 ? 'LEFT' : 'RIGHT',
      slotIndex: q,
      seededClubId: null,
      unseededClubId: null,
      leg1MatchId: null,
      leg2MatchId: null,
      winnerClubId: null,
      nextTieId: `${cupId}-s${season}-sf-t${Math.floor(q / 2)}`,
    });
  }
  for (let s = 0; s < 2; s++) {
    newTies.push({
      tieId: `${cupId}-s${season}-sf-t${s}`,
      competitionId,
      stage: 'SF',
      bracketSide: s === 0 ? 'LEFT' : 'RIGHT',
      slotIndex: s,
      seededClubId: null,
      unseededClubId: null,
      leg1MatchId: null,
      leg2MatchId: null,
      winnerClubId: null,
      nextTieId: `${cupId}-s${season}-final-t0`,
    });
  }
  newTies.push({
    tieId: `${cupId}-s${season}-final-t0`,
    competitionId,
    stage: 'FINAL',
    bracketSide: 'FINAL',
    slotIndex: 0,
    seededClubId: null,
    unseededClubId: null,
    leg1MatchId: null,
    leg2MatchId: null,
    winnerClubId: null,
    nextTieId: null,
  });

  return { ties: newTies, matches };
}

/**
 * Updates 5-year rolling UEFA association coefficients, awards Top-2 EPS countries
 * for the upcoming season, and records European title holders (UEL -> UCL, UECL -> UEL).
 */
export function rolloverEuropeanSeason(
  prevState: UefaCoefficientsState | undefined,
  completedCups: CupCompetition[],
  leagues: League[],
  clubs: Record<string, Club>
): UefaCoefficientsState {
  const base = prevState
    ? structuredClone(prevState)
    : createInitialUefaCoefficients();

  const leagueById = new Map(leagues.map((l) => [l.id, l]));
  const seasonPoints = new Map<string, number>();
  const activeClubCountByCountry = new Map<string, number>();

  for (const c of Object.keys(base.associations)) {
    seasonPoints.set(c, 0);
    activeClubCountByCountry.set(c, 0);
  }

  const euroCups = completedCups.filter((c) => c.scope === 'European');
  const nextHolders: Partial<Record<EuropeanCompetitionId, string>> = {};

  for (const cup of euroCups) {
    const compId = (cup.tier === 'UCL' || cup.tier === 'UEL' || cup.tier === 'UECL'
      ? cup.tier
      : 'UCL') as EuropeanCompetitionId;
    if (cup.championClubId) nextHolders[compId] = cup.championClubId;

    const compWeight = compId === 'UCL' ? 1.5 : compId === 'UEL' ? 1.15 : 0.9;
    for (const cid of cup.participatingClubIds) {
      const country = getClubAssociation(cid, clubs, leagueById);
      activeClubCountByCountry.set(country, (activeClubCountByCountry.get(country) ?? 0) + 1);
    }

    for (const m of cup.matches) {
      if (!m.played || m.homeGoals === undefined || m.awayGoals === undefined) continue;
      const hCountry = getClubAssociation(m.homeClubId, clubs, leagueById);
      const aCountry = getClubAssociation(m.awayClubId, clubs, leagueById);
      if (m.homeGoals > m.awayGoals) {
        seasonPoints.set(hCountry, (seasonPoints.get(hCountry) ?? 0) + 2 * compWeight);
      } else if (m.awayGoals > m.homeGoals) {
        seasonPoints.set(aCountry, (seasonPoints.get(aCountry) ?? 0) + 2 * compWeight);
      } else {
        seasonPoints.set(hCountry, (seasonPoints.get(hCountry) ?? 0) + 1 * compWeight);
        seasonPoints.set(aCountry, (seasonPoints.get(aCountry) ?? 0) + 1 * compWeight);
      }
    }

    if (cup.championClubId) {
      const champCountry = getClubAssociation(cup.championClubId, clubs, leagueById);
      seasonPoints.set(champCountry, (seasonPoints.get(champCountry) ?? 0) + 6 * compWeight);
    }
  }

  const seasonAvgByCountry: { country: string; avg: number }[] = [];
  for (const [country, assoc] of Object.entries(base.associations)) {
    const rawPts = seasonPoints.get(country) ?? 0;
    const clubsSent = Math.max(1, activeClubCountByCountry.get(country) ?? 2);
    const avg = Math.round((rawPts / clubsSent + assoc.seasonHistory[4] * 0.45) * 1000) / 1000;
    const nextHistory: [number, number, number, number, number] = [
      assoc.seasonHistory[1],
      assoc.seasonHistory[2],
      assoc.seasonHistory[3],
      assoc.seasonHistory[4],
      avg,
    ];
    const rolling = Math.round(nextHistory.reduce((s, v) => s + v, 0) * 1000) / 1000;
    base.associations[country] = {
      country,
      seasonHistory: nextHistory,
      rolling5YearScore: rolling,
      currentSeasonPoints: avg,
    };
    seasonAvgByCountry.push({ country, avg });
  }

  seasonAvgByCountry.sort((a, b) => b.avg - a.avg);
  const eps1 = seasonAvgByCountry[0]?.country ?? 'England';
  const eps2 = seasonAvgByCountry[1]?.country ?? 'Spain';

  return {
    associations: base.associations,
    epsCountries: [eps1, eps2],
    titleHolders: nextHolders,
  };
}

function buildRoundZeroMatches(
  cupId: string,
  roundName: string,
  clubIds: string[],
  rng: SeededRng
): CupRoundMatch[] {
  const shuffled = [...clubIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rng.nextInt(0, i);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const matches: CupRoundMatch[] = [];
  for (let i = 0; i + 1 < shuffled.length; i += 2) {
    matches.push({
      id: `${cupId}-r0-m${i / 2}`,
      roundName,
      roundIndex: 0,
      homeClubId: shuffled[i],
      awayClubId: shuffled[i + 1],
      played: false,
    });
  }
  return matches;
}

const DOMESTIC_CUP_DEFS: {
  id: string;
  name: string;
  shortName: string;
  country: string;
  earlyStart: boolean;
}[] = [
  { id: 'cup-coppa-italia', name: 'Coppa Italia', shortName: 'CIT', country: 'Italy', earlyStart: true },
  { id: 'cup-fa-cup', name: 'FA Cup', shortName: 'FAC', country: 'England', earlyStart: false },
  { id: 'cup-copa-del-rey', name: 'Copa del Rey', shortName: 'CDR', country: 'Spain', earlyStart: false },
  { id: 'cup-dfb-pokal', name: 'DFB-Pokal', shortName: 'DFB', country: 'Germany', earlyStart: true },
  { id: 'cup-coupe-de-france', name: 'Coupe de France', shortName: 'CDF', country: 'France', earlyStart: false },
  { id: 'cup-knvb-cup', name: 'KNVB Cup', shortName: 'KNVB', country: 'Netherlands', earlyStart: false },
  { id: 'cup-taca-portugal', name: 'Taça de Portugal', shortName: 'TDP', country: 'Portugal', earlyStart: false },
  { id: 'cup-belgian-cup', name: 'Croky Cup', shortName: 'BEC', country: 'Belgium', earlyStart: false },
  { id: 'cup-turkish-cup', name: 'Turkish Cup', shortName: 'TC', country: 'Turkey', earlyStart: false },
  { id: 'cup-greek-cup', name: 'Greek Football Cup', shortName: 'GRC', country: 'Greece', earlyStart: false },
  { id: 'cup-scottish-cup', name: 'Scottish Cup', shortName: 'SCC', country: 'Scotland', earlyStart: false },
  { id: 'cup-swiss-cup', name: 'Swiss Cup', shortName: 'SWC', country: 'Switzerland', earlyStart: true },
  { id: 'cup-svenska-cupen', name: 'Svenska Cupen', shortName: 'SVC', country: 'Sweden', earlyStart: false },
];

function buildEuropeanCupCompetition(params: {
  id: string;
  name: string;
  shortName: EuropeanCompetitionId;
  participantIds: string[];
  qualifyingIds: string[];
  clubs: Record<string, Club>;
  leagues: League[];
  season: number;
  seed: number;
  uefaState?: UefaCoefficientsState;
  titleHolderClubId?: string;
  baseStartYear?: number;
}): CupCompetition {
  const ruleSet = DEFAULT_UEFA_RULESETS[params.shortName];
  const baseStartYear = params.baseStartYear ?? 2026;
  const calendar = getUefaSeasonCalendar(params.shortName, params.season, baseStartYear);
  const { entries, fixtures } = drawLeaguePhaseMatches(
    params.participantIds,
    params.clubs,
    params.leagues,
    ruleSet,
    params.season,
    calendar.leaguePhaseDates,
    params.seed,
    params.uefaState,
    params.titleHolderClubId,
    baseStartYear
  );

  const matches: CupRoundMatch[] = fixtures.map((fx, idx) => ({
    id: fx.id,
    roundName: `League Phase MD ${fx.matchday ?? 1}`,
    roundIndex: (fx.matchday ?? 1) - 1,
    homeClubId: fx.homeClubId,
    awayClubId: fx.awayClubId,
    played: false,
    stage: 'LEAGUE_PHASE',
    matchday: fx.matchday,
    dateISO: fx.dateISO,
    kickoffCET: fx.kickoffCET || (idx % 2 === 0 ? '21:00' : '18:45'),
  }));

  return {
    id: params.id,
    name: params.name,
    shortName: params.shortName,
    scope: 'European',
    tier: params.shortName,
    format: 'UEFA_SWISS_36',
    ruleSet,
    stage: 'LEAGUE_PHASE',
    participatingClubIds: params.participantIds,
    qualifyingClubIds: params.qualifyingIds,
    currentRoundIndex: 0,
    rounds: calendar.allRoundNames,
    roundDates: calendar.allRoundDates,
    matches,
    leaguePhaseTable: entries,
    europeanFixtures: fixtures,
    knockoutTies: [],
    disciplineByPlayer: {},
    titleHolderClubId: params.titleHolderClubId,
    finalVenue: calendar.finalVenue,
  };
}

/**
 * Builds all 16 official competitions:
 * - 3 UEFA Swiss-36 competitions (UCL, UEL, UECL)
 * - 13 Domestic National Cups
 */
/**
 * Simulates deterministic two-legged summer UEFA qualifying rounds (Q1 -> Q2 -> Q3 -> PO)
 * across Champions Path & League/Main Path for ranks #6-#53, with UCL losers cascading into UEL/UECL.
 */
export function simulateSummerUefaQualifying(
  leagues: League[],
  clubs: Record<string, Club>,
  qualification: EuropeanQualificationResult,
  rng: SeededRng
): {
  uclSummary: UefaQualifyingTieSummary[];
  uelSummary: UefaQualifyingTieSummary[];
  ueclSummary: UefaQualifyingTieSummary[];
} {
  const directUcl = new Set(qualification.uclDirectIds);
  const excluded = new Set(qualification.excludedClubIdsServed);
  const tier1Sorted = leagues
    .filter((l) => l.tier === 1 && l.standings.length >= 2)
    .sort((a, b) => (UEFA_COUNTRY_QUOTAS[a.country]?.uefaRank ?? 99) - (UEFA_COUNTRY_QUOTAS[b.country]?.uefaRank ?? 99));

  const playTieRound = (
    clubPool: string[],
    round: 'Q1' | 'Q2' | 'Q3' | 'PO',
    path: 'CHAMPIONS' | 'LEAGUE' | 'MAIN',
    loserDropTo: 'UEL' | 'UECL' | null,
    droppedFromResolver?: (clubId: string) => 'UCL' | 'UEL' | null
  ): { winners: string[]; losers: string[]; ties: UefaQualifyingTieSummary[] } => {
    const ordered = [...clubPool].sort((a, b) => (clubs[b]?.prestige ?? 60) - (clubs[a]?.prestige ?? 60));
    const half = Math.floor(ordered.length / 2);
    const winners: string[] = [];
    const losers: string[] = [];
    const ties: UefaQualifyingTieSummary[] = [];

    for (let i = 0; i < half; i++) {
      const seededId = ordered[i];
      const unseededId = ordered[ordered.length - 1 - i];
      const sPres = clubs[seededId]?.prestige ?? 65;
      const uPres = clubs[unseededId]?.prestige ?? 60;
      const diff = (sPres - uPres) / 14;
      const l1H = Math.max(0, Math.min(4, Math.round(1.0 + rng.nextFloat() * 1.6 - diff * 0.25)));
      const l1A = Math.max(0, Math.min(4, Math.round(1.1 + rng.nextFloat() * 1.6 + diff * 0.3)));
      const l2H = Math.max(0, Math.min(5, Math.round(1.25 + rng.nextFloat() * 1.7 + diff * 0.35)));
      const l2A = Math.max(0, Math.min(4, Math.round(0.85 + rng.nextFloat() * 1.4 - diff * 0.2)));
      const resolved = resolveTwoLeggedTie({
        leg1HomeGoals: l1H,
        leg1AwayGoals: l1A,
        leg2HomeGoals: l2H,
        leg2AwayGoals: l2A,
        leg2HomeClubId: seededId,
        leg2AwayClubId: unseededId,
        rng,
      });
      const loserId = resolved.winnerClubId === seededId ? unseededId : seededId;
      const d1 = droppedFromResolver?.(seededId) ?? null;
      const d2 = droppedFromResolver?.(unseededId) ?? null;
      winners.push(resolved.winnerClubId);
      losers.push(loserId);
      ties.push({
        round,
        path,
        homeClubId: unseededId,
        awayClubId: seededId,
        leg1HomeGoals: l1H,
        leg1AwayGoals: l1A,
        leg2HomeGoals: resolved.finalLeg2HomeGoals,
        leg2AwayGoals: resolved.finalLeg2AwayGoals,
        winnerClubId: resolved.winnerClubId,
        loserClubId: loserId,
        loserDropTo,
        droppedFrom: d1 ?? d2,
      });
    }
    return { winners, losers, ties };
  };

  // UCL Champions Path Q1 (ranks 25..53 champions) -> Q2 (+ ranks 15..24) -> Q3 -> PO
  const championsQ1Pool: string[] = [];
  const championsQ2Byes: string[] = [];
  const uelQ1Pool: string[] = [];
  const ueclQ1Pool: string[] = [];

  for (const l of tier1Sorted) {
    const rank = UEFA_COUNTRY_QUOTAS[l.country]?.uefaRank ?? 99;
    const champId = l.standings[0]?.clubId;
    const runnerId = l.standings[1]?.clubId;
    const thirdId = l.standings[2]?.clubId;
    if (champId && !directUcl.has(champId) && !excluded.has(champId)) {
      if (rank >= 25) championsQ1Pool.push(champId);
      else if (rank >= 11) championsQ2Byes.push(champId);
    }
    if (runnerId && !directUcl.has(runnerId) && !excluded.has(runnerId) && rank >= 12) {
      if (rank <= 32) uelQ1Pool.push(runnerId);
      else ueclQ1Pool.push(runnerId);
    }
    if (thirdId && !directUcl.has(thirdId) && !excluded.has(thirdId) && rank >= 16) {
      ueclQ1Pool.push(thirdId);
    }
  }

  const uclSummary: UefaQualifyingTieSummary[] = [];
  const uelSummary: UefaQualifyingTieSummary[] = [];
  const ueclSummary: UefaQualifyingTieSummary[] = [];

  const uclQ1 = playTieRound(championsQ1Pool.slice(0, 24), 'Q1', 'CHAMPIONS', 'UECL');
  uclSummary.push(...uclQ1.ties);

  const uclQ2 = playTieRound([...championsQ2Byes, ...uclQ1.winners].slice(0, 24), 'Q2', 'CHAMPIONS', 'UEL');
  uclSummary.push(...uclQ2.ties);

  const uclQ3 = playTieRound(uclQ2.winners.slice(0, 12), 'Q3', 'CHAMPIONS', 'UEL');
  uclSummary.push(...uclQ3.ties);

  const uclPoChamp = playTieRound(uclQ3.winners.slice(0, 10), 'PO', 'CHAMPIONS', 'UEL');
  const uclPoLeague = playTieRound(
    qualification.uclQualifyingOnlyIds.slice(0, 4),
    'PO',
    'LEAGUE',
    'UEL'
  );
  uclSummary.push(...uclPoChamp.ties, ...uclPoLeague.ties);
  const uclPoLosers = [...uclPoChamp.losers, ...uclPoLeague.losers];

  // UEL Qualifying (Q1 -> Q2 (+ UCL Q2 losers) -> Q3 (+ UCL Q3 losers) -> PO (+ UCL PO losers))
  const uelQ1 = playTieRound(uelQ1Pool.slice(0, 16), 'Q1', 'MAIN', 'UECL');
  uelSummary.push(...uelQ1.ties);
  const uclQ2LoserSet = new Set(uclQ2.losers);
  const uelQ2 = playTieRound(
    [...uelQ1.winners, ...uclQ2.losers].slice(0, 16),
    'Q2',
    'MAIN',
    'UECL',
    (id) => (uclQ2LoserSet.has(id) ? 'UCL' : null)
  );
  uelSummary.push(...uelQ2.ties);
  const uclQ3LoserSet = new Set(uclQ3.losers);
  const uelQ3 = playTieRound(
    [...uelQ2.winners, ...uclQ3.losers].slice(0, 12),
    'Q3',
    'MAIN',
    'UECL',
    (id) => (uclQ3LoserSet.has(id) ? 'UCL' : null)
  );
  uelSummary.push(...uelQ3.ties);
  const uclPoLoserSet = new Set(uclPoLosers);
  const uelPo = playTieRound(
    [...uelQ3.winners, ...uclPoLosers].slice(0, 12),
    'PO',
    'MAIN',
    'UECL',
    (id) => (uclPoLoserSet.has(id) ? 'UCL' : null)
  );
  uelSummary.push(...uelPo.ties);

  // UECL Qualifying (Q1 -> Q2 (+ UCL Q1 losers + UEL Q1 losers) -> Q3 -> PO (+ UEL PO losers))
  const ueclQ1 = playTieRound(ueclQ1Pool.slice(0, 24), 'Q1', 'MAIN', null);
  ueclSummary.push(...ueclQ1.ties);
  const uclQ1LoserSet = new Set(uclQ1.losers);
  const uelQ1LoserSet = new Set(uelQ1.losers);
  const ueclQ2 = playTieRound(
    [...ueclQ1.winners, ...uclQ1.losers, ...uelQ1.losers].slice(0, 24),
    'Q2',
    'MAIN',
    null,
    (id) => (uclQ1LoserSet.has(id) ? 'UCL' : uelQ1LoserSet.has(id) ? 'UEL' : null)
  );
  ueclSummary.push(...ueclQ2.ties);
  const uelQ2LoserSet = new Set(uelQ2.losers);
  const ueclQ3 = playTieRound(
    [...ueclQ2.winners, ...uelQ2.losers].slice(0, 16),
    'Q3',
    'MAIN',
    null,
    (id) => (uelQ2LoserSet.has(id) ? 'UEL' : null)
  );
  ueclSummary.push(...ueclQ3.ties);
  const uelPoLoserSet = new Set(uelPo.losers);
  const ueclPo = playTieRound(
    [...ueclQ3.winners, ...uelPo.losers].slice(0, 12),
    'PO',
    'MAIN',
    null,
    (id) => (uelPoLoserSet.has(id) ? 'UEL' : null)
  );
  ueclSummary.push(...ueclPo.ties);

  return { uclSummary, uelSummary, ueclSummary };
}

export function buildSeasonalCups(
  leagues: League[],
  clubs: Record<string, Club>,
  season: number,
  domesticCupWinnersByCountry: Record<string, string> = {},
  rng: SeededRng,
  priorityClubId?: string,
  uefaState?: UefaCoefficientsState,
  baseStartYear = 2026,
  databaseSeason: SeasonDatabaseId = DEFAULT_SEASON_DATABASE_ID
): {
  cups: CupCompetition[];
  qualification: EuropeanQualificationResult;
} {
  const y1 = baseStartYear + season - 1;
  const y2 = y1 + 1;
  const isEra00 = databaseSeason === '00';
  const isEra05 = databaseSeason === '05';
  const isPreConferenceEra = isEra00 || isEra05;
  const qualification = computeEuropeanQualification(
    leagues,
    clubs,
    domesticCupWinnersByCountry,
    uefaState
  );

  const baseSeed = Math.floor(rng.nextFloat() * 1_000_000) + season * 10_000;
  const summerQual = simulateSummerUefaQualifying(leagues, clubs, qualification, rng);

  const uclCup = buildEuropeanCupCompetition({
    id: 'cup-ucl',
    name: 'UEFA Champions League',
    shortName: 'UCL',
    participantIds: qualification.ucl36Ids,
    qualifyingIds: qualification.uclQualifyingOnlyIds,
    clubs,
    leagues,
    season,
    seed: baseSeed + 101,
    uefaState,
    titleHolderClubId: isEra00 ? 'real-club-243' : isEra05 ? 'real-club-9' : uefaState?.titleHolders.UCL,
    baseStartYear,
  });
  uclCup.qualifyingSummary = summerQual.uclSummary;
  if (isEra00) {
    uclCup.defendingChampionName = 'Real Madrid';
    if (season === 1) {
      uclCup.finalVenue = 'San Siro, Milan';
    }
    uclCup.historicalFormatNote =
      '2000/01 Double Group Stage (32 -> 16 clubs, QF, SF, San Siro Final 23 May 2001)';
  } else if (isEra05) {
    uclCup.defendingChampionName = 'Liverpool';
    if (season === 1) {
      uclCup.finalVenue = 'Stade de France, Saint-Denis (Paris)';
    }
    uclCup.historicalFormatNote =
      '2005/06 Group Stage (32 clubs, 8x4) -> R16 -> QF -> SF -> Paris Final (17 May 2006)';
  }

  const uelCup = buildEuropeanCupCompetition({
    id: 'cup-uel',
    name: isPreConferenceEra ? 'UEFA Cup' : 'UEFA Europa League',
    shortName: 'UEL',
    participantIds: qualification.uel36Ids,
    qualifyingIds: [],
    clubs,
    leagues,
    season,
    seed: baseSeed + 202,
    uefaState,
    titleHolderClubId: isEra00
      ? 'real-club-325'
      : isEra05
        ? 'hist-05-club-cska-moscow'
        : uefaState?.titleHolders.UEL,
    baseStartYear,
  });
  if (isEra00) {
    uelCup.shortName = 'UC';
    uelCup.defendingChampionName = 'Galatasaray';
    if (season === 1) {
      uelCup.finalVenue = 'Westfalenstadion, Dortmund';
    }
    uelCup.historicalFormatNote =
      '2000/01 Knockout Format + 8 UCL 1st Group Stage 3rd-place drop-ins (Dortmund Final 16 May 2001)';
  } else if (isEra05) {
    uelCup.shortName = 'UC';
    uelCup.defendingChampionName = 'CSKA Moscow';
    if (season === 1) {
      uelCup.finalVenue = 'Philips Stadion, Eindhoven';
    }
    uelCup.historicalFormatNote =
      '2005/06 UEFA Cup (Group Stage + Knockout -> Eindhoven Final, 10 May 2006)';
  }
  uelCup.qualifyingSummary = summerQual.uelSummary;

  const ueclCup = isPreConferenceEra
    ? null
    : buildEuropeanCupCompetition({
        id: 'cup-uecl',
        name: 'UEFA Conference League',
        shortName: 'UECL',
        participantIds: qualification.uecl36Ids,
        qualifyingIds: qualification.ueclPlayoffIds,
        clubs,
        leagues,
        season,
        seed: baseSeed + 303,
        uefaState,
        titleHolderClubId: uefaState?.titleHolders.UECL,
        baseStartYear,
      });
  if (ueclCup) {
    ueclCup.qualifyingSummary = summerQual.ueclSummary;
  }

  const extraEra00Cups: CupCompetition[] = [];
  if (isEra00 && season === 1) {
    extraEra00Cups.push({
      id: 'cup-uefa-super-cup',
      name: 'UEFA Super Cup 2000',
      shortName: 'USC',
      scope: 'European',
      tier: 'UCL',
      format: 'KNOCKOUT',
      participatingClubIds: ['real-club-243', 'real-club-325'],
      currentRoundIndex: 0,
      rounds: ['Final'],
      roundDates: ['2000-08-25'],
      finalVenue: 'Stade Louis II, Monaco',
      defendingChampionName: 'Lazio (1999)',
      historicalFormatNote: '2000 UEFA Super Cup • Real Madrid vs Galatasaray (25 Aug 2000, Monaco)',
      matches: [
        {
          id: 'cup-uefa-super-cup-r0-m0',
          roundName: 'Final',
          roundIndex: 0,
          homeClubId: 'real-club-243',
          awayClubId: 'real-club-325',
          played: false,
          dateISO: '2000-08-25',
          kickoffCET: '20:45',
        },
      ],
    });
    extraEra00Cups.push({
      id: 'cup-supercoppa-ita',
      name: 'Supercoppa Italiana 2000',
      shortName: 'SCI',
      scope: 'Domestic',
      tier: 'Domestic',
      country: 'Italy',
      format: 'KNOCKOUT',
      participatingClubIds: ['real-club-115841', 'real-club-44'],
      currentRoundIndex: 0,
      rounds: ['Final'],
      roundDates: ['2000-09-08'],
      finalVenue: 'Stadio Olimpico, Rome',
      defendingChampionName: 'Parma (1999)',
      historicalFormatNote: '2000 Supercoppa Italiana • Lazio vs Inter (8 Sep 2000, Rome)',
      matches: [
        {
          id: 'cup-supercoppa-ita-r0-m0',
          roundName: 'Final',
          roundIndex: 0,
          homeClubId: 'real-club-115841',
          awayClubId: 'real-club-44',
          played: false,
          dateISO: '2000-09-08',
          kickoffCET: '20:45',
        },
      ],
    });
  } else if (isEra05 && season === 1) {
    extraEra00Cups.push({
      id: 'cup-uefa-super-cup',
      name: 'UEFA Super Cup 2005',
      shortName: 'USC',
      scope: 'European',
      tier: 'UCL',
      format: 'KNOCKOUT',
      participatingClubIds: ['real-club-9', 'hist-05-club-cska-moscow'],
      currentRoundIndex: 0,
      rounds: ['Final'],
      roundDates: ['2005-08-26'],
      finalVenue: 'Stade Louis II, Monaco',
      defendingChampionName: 'Valencia (2004)',
      historicalFormatNote: '2005 UEFA Super Cup • Liverpool vs CSKA Moscow (26 Aug 2005, Monaco)',
      matches: [
        {
          id: 'cup-uefa-super-cup-r0-m0',
          roundName: 'Final',
          roundIndex: 0,
          homeClubId: 'real-club-9',
          awayClubId: 'hist-05-club-cska-moscow',
          played: false,
          dateISO: '2005-08-26',
          kickoffCET: '20:45',
        },
      ],
    });
    extraEra00Cups.push({
      id: 'cup-supercoppa-ita',
      name: 'Supercoppa Italiana 2005',
      shortName: 'SCI',
      scope: 'Domestic',
      tier: 'Domestic',
      country: 'Italy',
      format: 'KNOCKOUT',
      participatingClubIds: ['real-club-45', 'real-club-44'],
      currentRoundIndex: 0,
      rounds: ['Final'],
      roundDates: ['2005-08-20'],
      finalVenue: 'Stadio delle Alpi, Turin',
      defendingChampionName: 'AC Milan (2004)',
      historicalFormatNote: '2005 Supercoppa Italiana • Juventus vs Inter (20 Aug 2005, Turin)',
      matches: [
        {
          id: 'cup-supercoppa-ita-r0-m0',
          roundName: 'Final',
          roundIndex: 0,
          homeClubId: 'real-club-45',
          awayClubId: 'real-club-44',
          played: false,
          dateISO: '2005-08-20',
          kickoffCET: '21:00',
        },
      ],
    });
    extraEra00Cups.push({
      id: 'cup-community-shield',
      name: 'FA Community Shield 2005',
      shortName: 'CS',
      scope: 'Domestic',
      tier: 'Domestic',
      country: 'England',
      format: 'KNOCKOUT',
      participatingClubIds: ['real-club-5', 'real-club-1'],
      currentRoundIndex: 0,
      rounds: ['Final'],
      roundDates: ['2005-08-07'],
      finalVenue: 'Millennium Stadium, Cardiff',
      defendingChampionName: 'Arsenal (2004)',
      historicalFormatNote: '2005 FA Community Shield • Chelsea vs Arsenal (7 Aug 2005, Millennium Stadium, Cardiff)',
      matches: [
        {
          id: 'cup-community-shield-r0-m0',
          roundName: 'Final',
          roundIndex: 0,
          homeClubId: 'real-club-5',
          awayClubId: 'real-club-1',
          played: false,
          dateISO: '2005-08-07',
          kickoffCET: '16:00',
        },
      ],
    });
    extraEra00Cups.push({
      id: 'cup-supercopa-esp',
      name: 'Supercopa de España 2005',
      shortName: 'SCE',
      scope: 'Domestic',
      tier: 'Domestic',
      country: 'Spain',
      format: 'KNOCKOUT',
      participatingClubIds: ['real-club-241', 'real-club-449'],
      currentRoundIndex: 0,
      rounds: ['Final'],
      roundDates: ['2005-08-20'],
      finalVenue: 'Camp Nou, Barcelona (1st Leg: 13 Aug at Betis)',
      historicalFormatNote: '2005 Supercopa de España • Barcelona vs Real Betis (Legs: 13 Aug & 20 Aug 2005)',
      matches: [
        {
          id: 'cup-supercopa-esp-r0-m0',
          roundName: 'Final',
          roundIndex: 0,
          homeClubId: 'real-club-241',
          awayClubId: 'real-club-449',
          played: false,
          dateISO: '2005-08-20',
          kickoffCET: '22:00',
        },
      ],
    });
  }

  const domesticCups: CupCompetition[] = DOMESTIC_CUP_DEFS.map((def) => {
    const countryLeagues = leagues
      .filter((l) => l.country === def.country)
      .sort((a, b) => a.tier - b.tier);
    const pool = countryLeagues.flatMap((l) => l.standings.map((r) => r.clubId));
    const uniquePool: string[] = [];
    const seen = new Set<string>();
    if (priorityClubId && clubs[priorityClubId]) {
      const pLeague = leagues.find((l) => l.id === clubs[priorityClubId].leagueId);
      if (pLeague?.country === def.country) {
        uniquePool.push(priorityClubId);
        seen.add(priorityClubId);
      }
    }
    for (const cid of pool) {
      if (!seen.has(cid)) {
        seen.add(cid);
        uniquePool.push(cid);
      }
    }

    const bracketSize = uniquePool.length >= 32 ? 32 : uniquePool.length >= 16 ? 16 : 8;
    const cupClubIds = uniquePool.slice(0, bracketSize);
    const rounds =
      bracketSize === 32
        ? ['Round of 32', 'Round of 16', 'Quarter-Finals', 'Semi-Finals', 'Final']
        : bracketSize === 16
          ? ['Round of 16', 'Quarter-Finals', 'Semi-Finals', 'Final']
          : ['Quarter-Finals', 'Semi-Finals', 'Final'];
    const baseRoundDates = def.earlyStart
      ? [`${y1}-08-12`, `${y1}-12-03`, `${y2}-02-04`, `${y2}-04-07`, `${y2}-05-15`]
      : [`${y1}-11-11`, `${y2}-01-13`, `${y2}-02-24`, `${y2}-04-14`, `${y2}-05-15`];
    const isEra05Cup = isEra05 && season === 1;
    let roundDates = baseRoundDates;
    let finalVenue: string | undefined;
    let defendingChampionName: string | undefined;
    let historicalFormatNote: string | undefined;
    if (isEra05Cup) {
      if (def.id === 'cup-coppa-italia') {
        roundDates = ['2005-08-06', '2005-12-07', '2006-01-25', '2006-03-22', '2006-05-11'];
        defendingChampionName = 'Inter';
        historicalFormatNote = '2005/06 Coppa Italia • Defending champions: Inter (Start: 6 Aug 2005 • Final: 11 May 2006)';
      } else if (def.id === 'cup-fa-cup') {
        roundDates = ['2005-08-20', '2006-01-07', '2006-02-18', '2006-04-22', '2006-05-13'];
        finalVenue = 'Millennium Stadium, Cardiff';
        defendingChampionName = 'Arsenal';
        historicalFormatNote = '2005/06 FA Cup • Defending champions: Arsenal (Start: 20 Aug 2005 • Final: 13 May 2006, Millennium Stadium, Cardiff)';
      } else if (def.id === 'cup-copa-del-rey') {
        roundDates = [baseRoundDates[0], baseRoundDates[1], baseRoundDates[2], '2006-03-15', '2006-04-12'];
        finalVenue = 'Estadio Santiago Bernabéu, Madrid';
        defendingChampionName = 'Real Betis';
        historicalFormatNote = '2005/06 Copa del Rey • Defending champions: Real Betis (Final: 12 Apr 2006, Estadio Santiago Bernabéu)';
      } else if (def.id === 'cup-dfb-pokal') {
        roundDates = ['2005-08-19', baseRoundDates[1], baseRoundDates[2], '2006-04-11', '2006-04-29'];
        finalVenue = 'Olympiastadion, Berlin';
        defendingChampionName = 'FC Bayern München';
        historicalFormatNote = '2005/06 DFB-Pokal • Defending champions: Bayern Munich (Start: 19 Aug 2005 • Final: 29 Apr 2006, Olympiastadion, Berlin)';
      } else if (def.id === 'cup-coupe-de-france') {
        roundDates = [baseRoundDates[0], baseRoundDates[1], baseRoundDates[2], '2006-04-20', '2006-04-29'];
        finalVenue = 'Stade de France, Saint-Denis';
        defendingChampionName = 'AJ Auxerre';
        historicalFormatNote = '2005/06 Coupe de France • Defending champions: AJ Auxerre (Final: 29 Apr 2006, Stade de France, Saint-Denis)';
      }
    }

    return {
      id: def.id,
      name: def.name,
      shortName: def.shortName,
      scope: 'Domestic',
      tier: 'Domestic',
      country: def.country,
      format: 'KNOCKOUT',
      participatingClubIds: cupClubIds,
      currentRoundIndex: 0,
      rounds,
      roundDates: roundDates.slice(0, rounds.length),
      ...(finalVenue ? { finalVenue } : {}),
      ...(defendingChampionName ? { defendingChampionName } : {}),
      ...(historicalFormatNote ? { historicalFormatNote } : {}),
      matches: buildRoundZeroMatches(def.id, rounds[0], cupClubIds, rng),
    };
  });

  const euroCups: CupCompetition[] = [uclCup, uelCup];
  if (ueclCup) euroCups.push(ueclCup);
  return {
    cups: [...euroCups, ...extraEra00Cups, ...domesticCups],
    qualification,
  };
}

/**
 * Ensures every unplayed current-round Cup match involving `userClubId` exists in `fixtures`
 * so the daily calendar stops on matchday and routes cleanly through MatchdayScreen.
 */
export function syncUserCupFixtures(
  cups: CupCompetition[],
  existingFixtures: Fixture[],
  userClubId: string,
  refereeIds: string[],
  season: number,
  seed: number,
  baseStartYear = 2026
): Fixture[] {
  const rng = createRng(seed + season * 97 + 13);
  const existingIds = new Set(existingFixtures.map((f) => f.id));
  const additions: Fixture[] = [];
  const y1 = baseStartYear + season - 1;
  const fallbackDates = [`${y1}-09-23`, `${y1}-11-04`, `${y1}-12-16`, `${y1 + 1}-02-10`, `${y1 + 1}-04-07`];

  for (const cup of cups) {
    if (cup.championClubId) continue;
    const roundDate =
      cup.roundDates?.[cup.currentRoundIndex] ??
      fallbackDates[cup.currentRoundIndex] ??
      `${y1 + 1}-04-15`;
    for (const m of cup.matches) {
      if (m.roundIndex !== cup.currentRoundIndex || m.played) continue;
      if (m.homeClubId !== userClubId && m.awayClubId !== userClubId) continue;
      if (existingIds.has(m.id)) continue;

      const weatherRoll = rng.nextFloat();
      const weather: WeatherCondition =
        weatherRoll < 0.72 ? 'Clear' : weatherRoll < 0.9 ? 'Rain' : 'Heavy Rain';

      additions.push({
        id: m.id,
        competitionType: 'Cup',
        competitionId: cup.id,
        matchweek: cup.currentRoundIndex + 1,
        scheduledDate: m.dateISO ?? roundDate,
        roundName: `${cup.shortName} • ${m.roundName}`,
        homeClubId: m.homeClubId,
        awayClubId: m.awayClubId,
        weather,
        refereeId: refereeIds[rng.nextInt(0, Math.max(0, refereeIds.length - 1))] ?? 'ref-1',
        played: false,
      });
      existingIds.add(m.id);
    }
  }

  return additions.length > 0 ? [...existingFixtures, ...additions] : existingFixtures;
}
