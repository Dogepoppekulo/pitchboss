import { sortStandings } from '../../career-engine/career-service';
import {
  Club,
  Fixture,
  League,
  LeagueStandingRow,
  Player,
} from '../../core-domain/types';
import {
  getReadableTextOnHex,
  getStandingsRowColor,
  relativeLuminance,
} from './club-theme';

export interface RankHistoryPoint {
  mw: number;
  rank: number;
  points: number;
}

export interface LeagueRankHistoryResult {
  totalMatchweeks: number;
  maxPlayedMw: number;
  historyByClub: Record<string, RankHistoryPoint[]>;
}

/**
 * Computes round-by-round league rank & points history strictly from existing played fixtures.
 * Handles Matchday 1 (zero played fixtures) cleanly with an initial ranked baseline at mw=1.
 */
export function computeLeagueRankHistory(
  league: League,
  fixtures: Fixture[]
): LeagueRankHistoryResult {
  const leagueFixtures = fixtures.filter(
    (f) => f.competitionType === 'League' && f.competitionId === league.id
  );
  const maxFixtureMw = leagueFixtures.reduce((m, f) => Math.max(m, f.matchweek), 0);
  const totalMatchweeks = Math.max(
    maxFixtureMw,
    Math.max(1, (league.standings.length - 1) * 2)
  );

  const playedByMw = new Map<number, Fixture[]>();
  let maxPlayedMw = 0;
  for (const f of leagueFixtures) {
    if (!f.played || !f.result) continue;
    if (f.matchweek > maxPlayedMw) maxPlayedMw = f.matchweek;
    const arr = playedByMw.get(f.matchweek);
    if (arr) arr.push(f);
    else playedByMw.set(f.matchweek, [f]);
  }

  const historyByClub: Record<string, RankHistoryPoint[]> = {};
  for (const row of league.standings) {
    historyByClub[row.clubId] = [];
  }

  if (maxPlayedMw === 0) {
    const initialSorted = sortStandings(league.standings);
    initialSorted.forEach((row, idx) => {
      historyByClub[row.clubId] = [{ mw: 1, rank: idx + 1, points: row.points }];
    });
    return { totalMatchweeks, maxPlayedMw: 0, historyByClub };
  }

  const running = new Map<string, LeagueStandingRow>();
  for (const row of league.standings) {
    running.set(row.clubId, {
      clubId: row.clubId,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      points: 0,
      form: [],
    });
  }

  for (let mw = 1; mw <= maxPlayedMw; mw++) {
    const mwFixtures = playedByMw.get(mw) ?? [];
    for (const f of mwFixtures) {
      if (!f.result) continue;
      const hg = f.result.stats.homeGoals;
      const ag = f.result.stats.awayGoals;
      const hRow = running.get(f.homeClubId);
      const aRow = running.get(f.awayClubId);
      if (hRow) {
        hRow.played += 1;
        hRow.goalsFor += hg;
        hRow.goalsAgainst += ag;
        if (hg > ag) {
          hRow.won += 1;
          hRow.points += 3;
        } else if (hg === ag) {
          hRow.drawn += 1;
          hRow.points += 1;
        } else {
          hRow.lost += 1;
        }
      }
      if (aRow) {
        aRow.played += 1;
        aRow.goalsFor += ag;
        aRow.goalsAgainst += hg;
        if (ag > hg) {
          aRow.won += 1;
          aRow.points += 3;
        } else if (ag === hg) {
          aRow.drawn += 1;
          aRow.points += 1;
        } else {
          aRow.lost += 1;
        }
      }
    }

    const sortedMw = sortStandings(Array.from(running.values()));
    sortedMw.forEach((row, idx) => {
      if (!historyByClub[row.clubId]) historyByClub[row.clubId] = [];
      historyByClub[row.clubId].push({ mw, rank: idx + 1, points: row.points });
    });
  }

  return { totalMatchweeks, maxPlayedMw, historyByClub };
}

export interface NextMatchdayContext {
  matchweek: number;
  defaultMatchweek: number;
  totalMatchweeks: number;
  clubFixture: Fixture | null;
  allRoundFixtures: Fixture[];
}

export function getNextMatchdayContext(
  league: League,
  fixtures: Fixture[],
  clubId: string,
  overrideMatchweek?: number
): NextMatchdayContext {
  const leagueFixtures = fixtures.filter(
    (f) => f.competitionType === 'League' && f.competitionId === league.id
  );
  const totalMatchweeks = leagueFixtures.reduce(
    (m, f) => Math.max(m, f.matchweek),
    Math.max(1, (league.standings.length - 1) * 2)
  );

  const nextForClub = leagueFixtures
    .filter((f) => !f.played && (f.homeClubId === clubId || f.awayClubId === clubId))
    .sort((a, b) => a.matchweek - b.matchweek || a.scheduledDate.localeCompare(b.scheduledDate))[0];

  const anyNext = leagueFixtures
    .filter((f) => !f.played)
    .sort((a, b) => a.matchweek - b.matchweek || a.scheduledDate.localeCompare(b.scheduledDate))[0];

  const defaultMatchweek = nextForClub?.matchweek ?? anyNext?.matchweek ?? totalMatchweeks;
  const matchweek = Math.max(
    1,
    Math.min(totalMatchweeks, overrideMatchweek ?? defaultMatchweek)
  );

  const allRoundFixtures = leagueFixtures
    .filter((f) => f.matchweek === matchweek)
    .sort((a, b) => {
      const aHasClub = a.homeClubId === clubId || a.awayClubId === clubId ? 0 : 1;
      const bHasClub = b.homeClubId === clubId || b.awayClubId === clubId ? 0 : 1;
      if (aHasClub !== bHasClub) return aHasClub - bHasClub;
      return a.scheduledDate.localeCompare(b.scheduledDate);
    });

  const clubFixture =
    allRoundFixtures.find((f) => f.homeClubId === clubId || f.awayClubId === clubId) ??
    allRoundFixtures[0] ??
    null;

  return {
    matchweek,
    defaultMatchweek,
    totalMatchweeks,
    clubFixture,
    allRoundFixtures,
  };
}

const ENGLISH_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const ENGLISH_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatItalianMatchDateTime(isoDate: string, fixtureId: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const dow = dt.getUTCDay();
  const weekday = ENGLISH_WEEKDAYS[dow] ?? 'Sunday';
  const month = ENGLISH_MONTHS[dt.getUTCMonth()] ?? '';
  let h = 0;
  for (let i = 0; i < fixtureId.length; i++) {
    h = (h * 31 + fixtureId.charCodeAt(i)) | 0;
  }
  const time =
    dow === 0
      ? Math.abs(h) % 3 === 0
        ? '20:45'
        : '15:00'
      : dow === 6
        ? Math.abs(h) % 2 === 0
          ? '18:00'
          : '20:45'
        : '20:45';
  return `${weekday} ${dt.getUTCDate()} ${month} • ${time}`;
}

export const formatMatchDateTime = formatItalianMatchDateTime;

export interface LeagueStatLeaders {
  topScorer: Player | null;
  topAssister: Player | null;
  bestDefense: {
    row: LeagueStandingRow;
    goalsAgainst: number;
    played: number;
  } | null;
}

export function computeLeagueStatLeaders(
  standings: LeagueStandingRow[],
  players: Player[]
): LeagueStatLeaders {
  const clubIds = new Set(standings.map((r) => r.clubId));
  const leaguePlayers = players.filter((p) => clubIds.has(p.clubId));

  const topScorer =
    leaguePlayers
      .filter((p) => p.seasonStats.goals > 0)
      .sort(
        (a, b) =>
          b.seasonStats.goals - a.seasonStats.goals ||
          b.seasonStats.assists - a.seasonStats.assists ||
          b.seasonStats.avgRating - a.seasonStats.avgRating
      )[0] ?? null;

  const topAssister =
    leaguePlayers
      .filter((p) => p.seasonStats.assists > 0)
      .sort(
        (a, b) =>
          b.seasonStats.assists - a.seasonStats.assists ||
          b.seasonStats.goals - a.seasonStats.goals ||
          b.seasonStats.avgRating - a.seasonStats.avgRating
      )[0] ?? null;

  const playedRows = standings.filter((r) => r.played > 0);
  const bestDefRow =
    [...playedRows].sort(
      (a, b) =>
        a.goalsAgainst / a.played - b.goalsAgainst / b.played ||
        a.goalsAgainst - b.goalsAgainst ||
        b.points - a.points
    )[0] ?? null;

  return {
    topScorer,
    topAssister,
    bestDefense: bestDefRow
      ? { row: bestDefRow, goalsAgainst: bestDefRow.goalsAgainst, played: bestDefRow.played }
      : null,
  };
}

export function formatBoardObjectiveItalian(
  objective: Club['boardObjective'],
  clubPrestige?: number,
  leagueTier?: 1 | 2 | 3
): string {
  switch (objective) {
    case 'Win Title':
      return 'Win the Title';
    case 'Continental Qualification':
      return leagueTier === 1 && (clubPrestige ?? 0) >= 80
        ? 'Champions League Qualification'
        : 'European Qualification';
    case 'Top Half':
      return 'Top-Half Finish';
    case 'Avoid Relegation':
      return 'Avoid Relegation';
    case 'Promotion Push':
      return 'Promotion Push';
  }
}

export const formatBoardObjective = formatBoardObjectiveItalian;

export interface TeamFocusBannerTheme {
  background: string;
  accentHex: string;
  textColor: '#0b0f17' | '#ffffff';
  mutedColor: string;
  isLightBanner: boolean;
}

export function getTeamFocusBannerTheme(club: Club | undefined): TeamFocusBannerTheme {
  const p = club?.primaryColor || '#1e293b';
  const s = club?.secondaryColor || '#ffffff';
  const accentHex = getStandingsRowColor(p, s);
  const lumP = relativeLuminance(p);
  const lumS = relativeLuminance(s);

  // Monochrome white-primary + dark-secondary clubs (e.g. Juventus): dark charcoal hero
  if (lumP > 0.62 && lumS < 0.08) {
    return {
      background:
        'linear-gradient(135deg, #10141b 0%, #181e28 62%, rgba(255,255,255,0.14) 100%)',
      accentHex: '#e2e8f0',
      textColor: '#ffffff',
      mutedColor: 'rgba(226, 232, 240, 0.82)',
      isLightBanner: false,
    };
  }

  // Deep dark primary clubs (e.g. Newcastle, St. Pauli): charcoal + bright accent edge
  if (lumP < 0.045) {
    return {
      background: `linear-gradient(135deg, #0d121a 0%, #172030 68%, ${accentHex}44 100%)`,
      accentHex,
      textColor: '#ffffff',
      mutedColor: 'rgba(226, 232, 240, 0.82)',
      isLightBanner: false,
    };
  }

  // Chromatic or light-colored clubs with guaranteed WCAG text contrast
  const textColor = getReadableTextOnHex(p);
  const isLightBanner = textColor === '#0b0f17';
  const secondaryMix = lumS < 0.14 ? s : '#0d131d';
  return {
    background: isLightBanner
      ? `linear-gradient(135deg, ${p} 0%, color-mix(in srgb, ${p} 82%, ${s}) 100%)`
      : `linear-gradient(135deg, ${p} 0%, color-mix(in srgb, ${p} 64%, ${secondaryMix}) 100%)`,
    accentHex: isLightBanner ? '#0b0f17' : lumS > 0.3 ? s : '#ffffff',
    textColor,
    mutedColor: isLightBanner ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.82)',
    isLightBanner,
  };
}
