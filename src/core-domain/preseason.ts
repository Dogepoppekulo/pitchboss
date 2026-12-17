import { createRng } from '../match-engine/prng';
import { addDays, diffDays, getLeagueSeasonDates } from './calendar';
import {
  CareerState,
  Club,
  CupCompetition,
  Fixture,
  FriendlySquadType,
  League,
  PreSeasonState,
  PreSeasonTournamentOffer,
} from './types';

export const PRESEASON_CUTOFF_DAYS = 14;

/**
 * Returns the earliest league fixture date for `clubId` (falling back to official league start date).
 */
export function getUserFirstLeagueDate(
  fixtures: Fixture[],
  clubId: string,
  leagueId: string,
  season: number,
  baseStartYear = 2026
): string {
  const userLeagueFixtures = fixtures
    .filter(
      (f) =>
        f.competitionType === 'League' &&
        f.competitionId === leagueId &&
        (f.homeClubId === clubId || f.awayClubId === clubId)
    )
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  if (userLeagueFixtures.length > 0) {
    return userLeagueFixtures[0].scheduledDate;
  }
  return getLeagueSeasonDates(leagueId, season, baseStartYear).startDate;
}

/**
 * Last allowed date on which pre-season friendlies/tournaments can take place or be booked:
 * strictly at least 14 days before the club's first league match.
 */
export function getPreSeasonCutoffDate(firstLeagueDate: string): string {
  return addDays(firstLeagueDate, -PRESEASON_CUTOFF_DAYS);
}

export function isPreSeasonWindowOpen(currentDate: string, firstLeagueDate: string): boolean {
  return currentDate <= getPreSeasonCutoffDate(firstLeagueDate);
}

/**
 * Collects all dates occupied by scheduled fixtures OR unplayed domestic/European cup ties for `clubId`.
 */
export function getClubOccupiedDates(
  fixtures: Fixture[],
  cups: CupCompetition[],
  clubId: string
): string[] {
  const dates = new Set<string>();
  for (const f of fixtures) {
    if (f.homeClubId === clubId || f.awayClubId === clubId) {
      dates.add(f.scheduledDate);
    }
  }
  for (const cup of cups) {
    if (cup.championClubId) continue;
    const roundDate = cup.roundDates?.[cup.currentRoundIndex];
    if (!roundDate) continue;
    const hasMatch = cup.matches.some(
      (m) =>
        m.roundIndex === cup.currentRoundIndex &&
        !m.played &&
        (m.homeClubId === clubId || m.awayClubId === clubId)
    );
    if (hasMatch) dates.add(roundDate);
  }
  return [...dates].sort();
}

export interface PreSeasonDateCheck {
  valid: boolean;
  reason?: string;
}

/**
 * Enforces the two hard pre-season rules:
 * 1. Must be scheduled strictly >= 14 days before first league kickoff (`targetDate <= cutoffDate` and `currentDate <= cutoffDate`).
 * 2. Cannot overlap (within +/- 1 day recovery buffer) with any domestic cup match, European qualifier, or existing fixture.
 */
export function validatePreSeasonDate(
  targetDate: string,
  currentDate: string,
  firstLeagueDate: string,
  occupiedDates: string[]
): PreSeasonDateCheck {
  const cutoffDate = getPreSeasonCutoffDate(firstLeagueDate);
  if (currentDate > cutoffDate) {
    return {
      valid: false,
      reason: `Pre-season closed: within ${PRESEASON_CUTOFF_DAYS} days of league kickoff (${firstLeagueDate}).`,
    };
  }
  if (targetDate <= currentDate) {
    return { valid: false, reason: 'Match date must be in the future.' };
  }
  if (targetDate > cutoffDate) {
    return {
      valid: false,
      reason: `Unavailable: must finish at least ${PRESEASON_CUTOFF_DAYS} days before first league match (${firstLeagueDate}).`,
    };
  }
  for (const occ of occupiedDates) {
    if (Math.abs(diffDays(targetDate, occ)) <= 1) {
      return {
        valid: false,
        reason: `Conflicts with scheduled match / cup qualifier on ${occ}.`,
      };
    }
  }
  return { valid: true };
}

/**
 * Validates scheduling a standalone friendly on ANY open date throughout the season
 * for First Team, B / U23 Team, or Youth Team.
 */
export function validateYearRoundFriendlyDate(
  targetDate: string,
  currentDate: string,
  seasonEndDate: string,
  occupiedDates: string[],
  squadType: FriendlySquadType
): PreSeasonDateCheck {
  if (!targetDate || targetDate <= currentDate) {
    return { valid: false, reason: 'Friendly date must be strictly in the future.' };
  }
  if (targetDate > seasonEndDate) {
    return { valid: false, reason: `Date cannot exceed season end (${seasonEndDate}).` };
  }

  const bufferDays = squadType === 'YOUTH_TEAM' ? 0 : 1;
  for (const occ of occupiedDates) {
    if (Math.abs(diffDays(targetDate, occ)) <= bufferDays) {
      return {
        valid: false,
        reason:
          bufferDays === 0
            ? `A match is already scheduled on ${occ}.`
            : `Conflicts with official match / cup tie on ${occ} (±1 day buffer).`,
      };
    }
  }
  return { valid: true };
}

/**
 * Computes commercial/gate revenue earned for a pre-season friendly vs `opponent`.
 */
export function calculateFriendlyRevenue(userClub: Club, opponent: Club): number {
  const base = Math.round((userClub.prestige * 5_500 + opponent.prestige * 6_500) / 10_000) * 10_000;
  return Math.max(120_000, Math.min(2_400_000, base));
}

/**
 * Returns every valid calendar date from tomorrow through `cutoffDate` with zero cup/qualifier conflicts.
 */
export function getAvailableFriendlyDates(
  currentDate: string,
  firstLeagueDate: string,
  occupiedDates: string[]
): string[] {
  const cutoffDate = getPreSeasonCutoffDate(firstLeagueDate);
  if (currentDate > cutoffDate) return [];
  const totalDays = diffDays(currentDate, cutoffDate);
  const valid: string[] = [];
  for (let offset = 1; offset <= totalDays; offset++) {
    const candidate = addDays(currentDate, offset);
    if (validatePreSeasonDate(candidate, currentDate, firstLeagueDate, occupiedDates).valid) {
      valid.push(candidate);
    }
  }
  return valid;
}

/**
 * Generates initial pre-season state on July 1 with 3 procedurally selected 4-team prize tournaments.
 */
export function generatePreSeasonState(
  season: number,
  seasonStartDate: string,
  userClub: Club,
  clubs: Record<string, Club>,
  leagues: League[],
  fixtures: Fixture[],
  cups: CupCompetition[],
  seed: number,
  baseStartYear = 2026
): PreSeasonState {
  const rng = createRng(seed + season * 499 + userClub.id.length * 31);
  const firstLeagueDate = getUserFirstLeagueDate(
    fixtures,
    userClub.id,
    userClub.leagueId,
    season,
    baseStartYear
  );
  const cutoffDate = getPreSeasonCutoffDate(firstLeagueDate);
  const occupied = getClubOccupiedDates(fixtures, cups, userClub.id);

  // Pick 3 non-overlapping 2-match tournament windows in July / early Aug before cutoffDate
  const idealStarts = [addDays(seasonStartDate, 10), addDays(seasonStartDate, 17), addDays(seasonStartDate, 24)];
  const findPairNear = (preferredStart: string): [string, string] => {
    for (let shift = 0; shift <= 14; shift++) {
      for (const delta of [shift, -shift]) {
        const d1 = addDays(preferredStart, delta);
        const d2 = addDays(d1, 4);
        const c1 = validatePreSeasonDate(d1, seasonStartDate, firstLeagueDate, occupied);
        const c2 = validatePreSeasonDate(d2, seasonStartDate, firstLeagueDate, occupied);
        if (c1.valid && c2.valid) {
          return [d1, d2];
        }
      }
    }
    // Fallback strictly inside valid dates if tight European qualifier schedule
    const avail = getAvailableFriendlyDates(seasonStartDate, firstLeagueDate, occupied);
    if (avail.length >= 2) {
      const first = avail[0];
      const second = avail.find((d) => diffDays(first, d) >= 3) ?? avail[avail.length - 1];
      return [first, second];
    }
    const fallback1 = addDays(seasonStartDate, 9);
    return [fallback1, addDays(fallback1, 4)];
  };

  const tier1LeagueIds = new Set(leagues.filter((l) => l.tier === 1).map((l) => l.id));
  const otherClubs = Object.values(clubs).filter((c) => c.id !== userClub.id);
  const elitePool = otherClubs.filter((c) => tier1LeagueIds.has(c.leagueId) && c.prestige >= 77);
  const continentalPool = otherClubs.filter((c) => tier1LeagueIds.has(c.leagueId) && c.prestige >= 67);
  const regionalPool = otherClubs.filter((c) => c.leagueId !== userClub.leagueId);

  const pickDistinct = (pool: Club[], excludeIds: Set<string>, count: number): string[] => {
    const filtered = pool.filter((c) => !excludeIds.has(c.id));
    const chosen: string[] = [];
    for (let i = 0; i < count && filtered.length > 0; i++) {
      const idx = rng.nextInt(0, filtered.length - 1);
      const picked = filtered.splice(idx, 1)[0];
      chosen.push(picked.id);
      excludeIds.add(picked.id);
    }
    return chosen;
  };

  const usedOpponents = new Set<string>([userClub.id]);
  const tierScale = userClub.prestige >= 80 ? 1.35 : userClub.prestige >= 70 ? 1.0 : 0.7;

  const blueprints: {
    id: string;
    name: string;
    location: string;
    tier: 'Elite' | 'Continental' | 'Regional';
    pool: Club[];
    preferredStart: string;
    appFee: number;
    winBonus: number;
    runBonus: number;
  }[] = [
    {
      id: `pst-elite-s${season}`,
      name: 'European Champions Summer Series',
      location: 'Munich • Allianz Campus',
      tier: 'Elite',
      pool: elitePool.length >= 4 ? elitePool : otherClubs,
      preferredStart: idealStarts[1],
      appFee: Math.round(950_000 * tierScale),
      winBonus: Math.round(1_850_000 * tierScale),
      runBonus: Math.round(800_000 * tierScale),
    },
    {
      id: `pst-continental-s${season}`,
      name: 'Mediterranean Trophy Invitational',
      location: 'Valencia • Mestalla Cup',
      tier: 'Continental',
      pool: continentalPool.length >= 4 ? continentalPool : otherClubs,
      preferredStart: idealStarts[0],
      appFee: Math.round(620_000 * tierScale),
      winBonus: Math.round(1_250_000 * tierScale),
      runBonus: Math.round(520_000 * tierScale),
    },
    {
      id: `pst-regional-s${season}`,
      name: 'Alpine Pre-Season Challenge',
      location: 'Geneva • Stade de Geneve',
      tier: 'Regional',
      pool: regionalPool.length >= 4 ? regionalPool : otherClubs,
      preferredStart: idealStarts[2],
      appFee: Math.round(380_000 * tierScale),
      winBonus: Math.round(850_000 * tierScale),
      runBonus: Math.round(350_000 * tierScale),
    },
  ];

  const tournaments: PreSeasonTournamentOffer[] = blueprints.map((bp) => ({
    id: bp.id,
    name: bp.name,
    location: bp.location,
    tier: bp.tier,
    opponentClubIds: pickDistinct(bp.pool, usedOpponents, 3),
    matchDates: findPairNear(bp.preferredStart),
    appearanceFee: bp.appFee,
    winnerBonus: bp.winBonus,
    runnerUpBonus: bp.runBonus,
    joined: false,
    completed: false,
  }));

  return {
    season,
    firstLeagueDate,
    cutoffDate,
    tournaments,
    joinedTournamentId: null,
    friendliesScheduled: 0,
    totalPreSeasonRevenue: 0,
  };
}

export function getTournamentJoinCheck(
  state: CareerState,
  tournament: PreSeasonTournamentOffer
): PreSeasonDateCheck {
  const pre = state.preSeason;
  if (!pre) return { valid: false, reason: 'Pre-season schedule is unavailable.' };
  if (pre.joinedTournamentId) {
    return { valid: false, reason: 'Already entered a pre-season tournament this summer.' };
  }
  const occupied = getClubOccupiedDates(state.fixtures, state.cups, state.userClubId);
  const c1 = validatePreSeasonDate(
    tournament.matchDates[0],
    state.currentDate,
    pre.firstLeagueDate,
    occupied
  );
  if (!c1.valid) return c1;
  const c2 = validatePreSeasonDate(
    tournament.matchDates[1],
    state.currentDate,
    pre.firstLeagueDate,
    occupied
  );
  return c2;
}
