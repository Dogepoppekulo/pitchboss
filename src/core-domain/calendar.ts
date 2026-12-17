import { Fixture } from './types';

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface LeagueCalendarProfile {
  startMmDd: string;
  endMmDd: string;
  winterBreakStartMmDd: string | null; // Dec date in start year
  winterBreakEndMmDd: string | null;   // Jan date in end year
  label: string;
}

/**
 * Official 2026/27 European competition calendar profiles across Top-5 nations (Tiers 1–3).
 * - England: Aug kickoffs, zero winter break (full Boxing Day & New Year schedule)
 * - Italy: Serie A Aug 23 – May 30 with short Dec 21 – Jan 5 break; Serie B/C Aug 22 – May 16
 * - Spain: Aug 16 – May 30 with Christmas break Dec 21 – Jan 2
 * - Germany: Aug 28 – May 22 with authentic Winterpause Dec 20 – Jan 8
 * - France: Aug 21 – May 29 with holiday break Dec 14 – Jan 2
 */
export const LEAGUE_CALENDAR_PROFILES: Record<string, LeagueCalendarProfile> = {
  'league-premier-league': {
    startMmDd: '08-21',
    endMmDd: '05-30',
    winterBreakStartMmDd: null,
    winterBreakEndMmDd: null,
    label: 'Aug 21 – May 30 (No Winter Break)',
  },
  'league-championship': {
    startMmDd: '08-08',
    endMmDd: '05-02',
    winterBreakStartMmDd: null,
    winterBreakEndMmDd: null,
    label: 'Aug 8 – May 2 (46 MW, Festive Rounds)',
  },
  'league-league-one': {
    startMmDd: '08-08',
    endMmDd: '05-02',
    winterBreakStartMmDd: null,
    winterBreakEndMmDd: null,
    label: 'Aug 8 – May 2 (46 MW, Festive Rounds)',
  },
  'league-serie-a': {
    startMmDd: '08-23',
    endMmDd: '05-30',
    winterBreakStartMmDd: '12-21',
    winterBreakEndMmDd: '01-05',
    label: 'Aug 23 – May 30 (Break Dec 21 – Jan 5)',
  },
  'league-serie-b': {
    startMmDd: '08-22',
    endMmDd: '05-16',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-10',
    label: 'Aug 22 – May 16 (Break Dec 22 – Jan 10)',
  },
  'league-serie-c-a': {
    startMmDd: '08-22',
    endMmDd: '05-16',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-10',
    label: 'Aug 22 – May 16 (Break Dec 22 – Jan 10)',
  },
  'league-serie-c-b': {
    startMmDd: '08-22',
    endMmDd: '05-16',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-10',
    label: 'Aug 22 – May 16 (Break Dec 22 – Jan 10)',
  },
  'league-serie-c-c': {
    startMmDd: '08-22',
    endMmDd: '05-16',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-10',
    label: 'Aug 22 – May 16 (Break Dec 22 – Jan 10)',
  },
  'league-la-liga': {
    startMmDd: '08-16',
    endMmDd: '05-30',
    winterBreakStartMmDd: '12-21',
    winterBreakEndMmDd: '01-02',
    label: 'Aug 16 – May 30 (Break Dec 21 – Jan 2)',
  },
  'league-la-liga-2': {
    startMmDd: '08-16',
    endMmDd: '05-30',
    winterBreakStartMmDd: '12-21',
    winterBreakEndMmDd: '01-03',
    label: 'Aug 16 – May 30 (Break Dec 21 – Jan 3)',
  },
  'league-primera-fed-1': {
    startMmDd: '08-23',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-21',
    winterBreakEndMmDd: '01-03',
    label: 'Aug 23 – May 24 (Break Dec 21 – Jan 3)',
  },
  'league-primera-fed-2': {
    startMmDd: '08-23',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-21',
    winterBreakEndMmDd: '01-03',
    label: 'Aug 23 – May 24 (Break Dec 21 – Jan 3)',
  },
  'league-bundesliga': {
    startMmDd: '08-28',
    endMmDd: '05-22',
    winterBreakStartMmDd: '12-20',
    winterBreakEndMmDd: '01-08',
    label: 'Aug 28 – May 22 (Winterpause Dec 20 – Jan 8)',
  },
  'league-2-bundesliga': {
    startMmDd: '08-07',
    endMmDd: '05-16',
    winterBreakStartMmDd: '12-20',
    winterBreakEndMmDd: '01-15',
    label: 'Aug 7 – May 16 (Winterpause Dec 20 – Jan 15)',
  },
  'league-3-liga': {
    startMmDd: '08-07',
    endMmDd: '05-16',
    winterBreakStartMmDd: '12-20',
    winterBreakEndMmDd: '01-15',
    label: 'Aug 7 – May 16 (Winterpause Dec 20 – Jan 15)',
  },
  'league-ligue-1': {
    startMmDd: '08-21',
    endMmDd: '05-29',
    winterBreakStartMmDd: '12-14',
    winterBreakEndMmDd: '01-02',
    label: 'Aug 21 – May 29 (Break Dec 14 – Jan 2)',
  },
  'league-ligue-2': {
    startMmDd: '08-14',
    endMmDd: '05-15',
    winterBreakStartMmDd: '12-15',
    winterBreakEndMmDd: '01-03',
    label: 'Aug 14 – May 15 (Break Dec 15 – Jan 3)',
  },
  'league-national': {
    startMmDd: '08-14',
    endMmDd: '05-15',
    winterBreakStartMmDd: '12-15',
    winterBreakEndMmDd: '01-03',
    label: 'Aug 14 – May 15 (Break Dec 15 – Jan 3)',
  },
  'league-eredivisie': {
    startMmDd: '08-09',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-09',
    label: 'Aug 9 – May 24 (Break Dec 22 – Jan 9)',
  },
  'league-liga-portugal': {
    startMmDd: '08-10',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-24',
    winterBreakEndMmDd: '01-02',
    label: 'Aug 10 – May 24 (Short Winter Pause)',
  },
  'league-pro-league': {
    startMmDd: '07-26',
    endMmDd: '05-23',
    winterBreakStartMmDd: '12-27',
    winterBreakEndMmDd: '01-14',
    label: 'Jul 26 – May 23 (Break Dec 27 – Jan 14)',
  },
  'league-super-lig': {
    startMmDd: '08-09',
    endMmDd: '05-30',
    winterBreakStartMmDd: '12-23',
    winterBreakEndMmDd: '01-10',
    label: 'Aug 9 – May 30 (Break Dec 23 – Jan 10)',
  },
  'league-super-league-greece': {
    startMmDd: '08-17',
    endMmDd: '05-18',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-04',
    label: 'Aug 17 – May 18 (Break Dec 22 – Jan 4)',
  },
  'league-scottish-prem': {
    startMmDd: '08-03',
    endMmDd: '05-17',
    winterBreakStartMmDd: null,
    winterBreakEndMmDd: null,
    label: 'Aug 3 – May 17 (Festive Schedule)',
  },
  'league-swiss-super-league': {
    startMmDd: '07-20',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-16',
    winterBreakEndMmDd: '01-17',
    label: 'Jul 20 – May 24 (Break Dec 16 – Jan 17)',
  },
  'league-allsvenskan': {
    startMmDd: '08-02',
    endMmDd: '05-16',
    winterBreakStartMmDd: '12-15',
    winterBreakEndMmDd: '01-25',
    label: 'Aug 2 – May 16 (Extended Winter Break)',
  },
  // Block 1 (Fascia A) — 5 Playable Nations + Cyprus
  'league-czech-chance-liga': {
    startMmDd: '07-25',
    endMmDd: '05-29',
    winterBreakStartMmDd: '12-15',
    winterBreakEndMmDd: '01-29',
    label: 'Jul 25 – May 29 (Break Dec 15 – Jan 29)',
  },
  'league-czech-cnfl': {
    startMmDd: '07-25',
    endMmDd: '05-29',
    winterBreakStartMmDd: '12-15',
    winterBreakEndMmDd: '01-29',
    label: 'Jul 25 – May 29 (Break Dec 15 – Jan 29)',
  },
  'league-poland-ekstraklasa': {
    startMmDd: '07-24',
    endMmDd: '05-22',
    winterBreakStartMmDd: '12-13',
    winterBreakEndMmDd: '01-28',
    label: 'Jul 24 – May 22 (Break Dec 13 – Jan 28)',
  },
  'league-poland-1-liga': {
    startMmDd: '07-24',
    endMmDd: '05-29',
    winterBreakStartMmDd: '12-13',
    winterBreakEndMmDd: '02-05',
    label: 'Jul 24 – May 29 (Break Dec 13 – Feb 5)',
  },
  'league-denmark-superliga': {
    startMmDd: '07-24',
    endMmDd: '05-30',
    winterBreakStartMmDd: '12-14',
    winterBreakEndMmDd: '02-12',
    label: 'Jul 24 – May 30 (Break Dec 14 – Feb 12)',
  },
  'league-denmark-1-div': {
    startMmDd: '07-24',
    endMmDd: '05-31',
    winterBreakStartMmDd: '12-14',
    winterBreakEndMmDd: '02-12',
    label: 'Jul 24 – May 31 (Break Dec 14 – Feb 12)',
  },
  'league-norway-eliteserien': {
    startMmDd: '07-18',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-14',
    winterBreakEndMmDd: '03-14',
    label: 'Solar-Aligned (Mar 14 – Dec 13)',
  },
  'league-norway-obos': {
    startMmDd: '07-18',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-14',
    winterBreakEndMmDd: '03-14',
    label: 'Solar-Aligned (Apr 5 – Nov 8)',
  },
  'league-austria-bundesliga': {
    startMmDd: '07-31',
    endMmDd: '05-31',
    winterBreakStartMmDd: '12-14',
    winterBreakEndMmDd: '01-21',
    label: 'Jul 31 – May 31 (Break Dec 14 – Jan 21)',
  },
  'league-austria-2-liga': {
    startMmDd: '07-31',
    endMmDd: '05-23',
    winterBreakStartMmDd: '12-14',
    winterBreakEndMmDd: '01-21',
    label: 'Jul 31 – May 23 (Break Dec 14 – Jan 21)',
  },
  'league-cyprus-first': {
    startMmDd: '08-28',
    endMmDd: '05-23',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-03',
    label: 'Aug 28 – May 23 (Break Dec 22 – Jan 3)',
  },
  'league-ukraine-premier': {
    startMmDd: '07-25',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-14',
    winterBreakEndMmDd: '02-20',
    label: 'Jul 25 – May 24 (Break Dec 14 – Feb 20)',
  },
  'league-croatia-hnl': {
    startMmDd: '07-25',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-20',
    winterBreakEndMmDd: '01-24',
    label: 'Jul 25 – May 24 (Break Dec 20 – Jan 24)',
  },
  'league-serbia-superliga': {
    startMmDd: '07-19',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-21',
    winterBreakEndMmDd: '02-01',
    label: 'Jul 19 – May 24 (Break Dec 21 – Feb 1)',
  },
  'league-hungary-nb1': {
    startMmDd: '07-26',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-15',
    winterBreakEndMmDd: '01-31',
    label: 'Jul 26 – May 24 (Break Dec 15 – Jan 31)',
  },
  'league-romania-superliga': {
    startMmDd: '07-18',
    endMmDd: '05-24',
    winterBreakStartMmDd: '12-21',
    winterBreakEndMmDd: '01-17',
    label: 'Jul 18 – May 24 (Break Dec 21 – Jan 17)',
  },
  'league-slovakia-nike-liga': {
    startMmDd: '07-26',
    endMmDd: '05-23',
    winterBreakStartMmDd: '12-14',
    winterBreakEndMmDd: '02-07',
    label: 'Jul 26 – May 23 (Break Dec 14 – Feb 7)',
  },
  'league-slovenia-prvaliga': {
    startMmDd: '07-19',
    endMmDd: '05-23',
    winterBreakStartMmDd: '12-14',
    winterBreakEndMmDd: '01-31',
    label: 'Jul 19 – May 23 (Break Dec 14 – Jan 31)',
  },
  'league-bulgaria-first': {
    startMmDd: '07-19',
    endMmDd: '05-25',
    winterBreakStartMmDd: '12-15',
    winterBreakEndMmDd: '02-07',
    label: 'Jul 19 – May 25 (Break Dec 15 – Feb 7)',
  },
  'league-israel-ligat-haal': {
    startMmDd: '08-23',
    endMmDd: '05-23',
    winterBreakStartMmDd: null,
    winterBreakEndMmDd: null,
    label: 'Aug 23 – May 23 (No Winter Break)',
  },
  // Block 3 (Fascia C) — 3 Playable Nations
  'league-ireland-premier': {
    startMmDd: '07-25',
    endMmDd: '05-29',
    winterBreakStartMmDd: '11-10',
    winterBreakEndMmDd: '02-04',
    label: 'Solar 2027 (Feb 4 – Oct 29)',
  },
  'league-ireland-first': {
    startMmDd: '07-25',
    endMmDd: '05-22',
    winterBreakStartMmDd: '11-10',
    winterBreakEndMmDd: '02-05',
    label: 'Solar 2027 (Feb 5 – Oct 15)',
  },
  'league-nireland-premiership': {
    startMmDd: '08-07',
    endMmDd: '04-24',
    winterBreakStartMmDd: null,
    winterBreakEndMmDd: null,
    label: 'Aug 7 – Apr 24 (Split Top/Bottom 6)',
  },
  'league-nireland-championship': {
    startMmDd: '08-07',
    endMmDd: '04-25',
    winterBreakStartMmDd: null,
    winterBreakEndMmDd: null,
    label: 'Aug 7 – Apr 25 (30 MW + Split)',
  },
  'league-san-marino': {
    startMmDd: '08-28',
    endMmDd: '05-16',
    winterBreakStartMmDd: '12-21',
    winterBreakEndMmDd: '01-10',
    label: 'Aug 28 – May 16 (Single Division)',
  },
};

const DEFAULT_CALENDAR_PROFILE: LeagueCalendarProfile = {
  startMmDd: '08-16',
  endMmDd: '05-24',
  winterBreakStartMmDd: '12-21',
  winterBreakEndMmDd: '01-04',
  label: 'Aug 16 – May 24 (Break Dec 21 – Jan 4)',
};

function parseUtcDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function toIsoDate(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * European football sporting year runs strictly July 1 -> June 30.
 * Season 1 = 2026-07-01 .. 2027-06-30.
 */
export function getSeasonStartDate(season: number, baseStartYear = 2026): string {
  return `${baseStartYear + season - 1}-07-01`;
}

export function getSeasonEndDate(season: number, baseStartYear = 2026): string {
  return `${baseStartYear + season}-06-30`;
}

export function getLeagueCalendarProfile(leagueId: string): LeagueCalendarProfile {
  return LEAGUE_CALENDAR_PROFILES[leagueId] ?? DEFAULT_CALENDAR_PROFILE;
}

const HISTORICAL_2000_CALENDAR_PROFILES: Record<string, LeagueCalendarProfile> = {
  'league-ligue-1': {
    startMmDd: '07-28',
    endMmDd: '05-19',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-12',
    label: 'Jul 28, 2000 – May 19, 2001 (Division 1, 18 clubs)',
  },
  'league-bundesliga': {
    startMmDd: '08-11',
    endMmDd: '05-19',
    winterBreakStartMmDd: '12-18',
    winterBreakEndMmDd: '01-26',
    label: 'Aug 11, 2000 – May 19, 2001 (Bundesliga, 18 clubs)',
  },
  'league-premier-league': {
    startMmDd: '08-19',
    endMmDd: '05-19',
    winterBreakStartMmDd: null,
    winterBreakEndMmDd: null,
    label: 'Aug 19, 2000 – May 19, 2001 (FA Premier League, 20 clubs)',
  },
  'league-serie-b': {
    startMmDd: '09-03',
    endMmDd: '06-10',
    winterBreakStartMmDd: '12-24',
    winterBreakEndMmDd: '01-13',
    label: 'Sep 3, 2000 – Jun 10, 2001 (Serie B, 20 clubs)',
  },
  'league-serie-c-a': {
    startMmDd: '09-03',
    endMmDd: '05-13',
    winterBreakStartMmDd: '12-24',
    winterBreakEndMmDd: '01-13',
    label: 'Sep 3, 2000 – May 13, 2001 (Serie C1, 34 MW)',
  },
  'league-serie-c-b': {
    startMmDd: '09-03',
    endMmDd: '05-13',
    winterBreakStartMmDd: '12-24',
    winterBreakEndMmDd: '01-13',
    label: 'Sep 3, 2000 – May 13, 2001 (Serie C1, 34 MW)',
  },
  'league-la-liga': {
    startMmDd: '09-09',
    endMmDd: '06-17',
    winterBreakStartMmDd: '12-21',
    winterBreakEndMmDd: '01-06',
    label: 'Sep 9, 2000 – Jun 17, 2001 (La Liga, 20 clubs)',
  },
  'league-serie-a': {
    startMmDd: '09-30',
    endMmDd: '06-17',
    winterBreakStartMmDd: '12-24',
    winterBreakEndMmDd: '01-06',
    label: 'Sep 30, 2000 – Jun 17, 2001 (Serie A, 18 clubs / 34 MW)',
  },
  'league-ukr-1': {
    startMmDd: '07-12',
    endMmDd: '06-19',
    winterBreakStartMmDd: '11-20',
    winterBreakEndMmDd: '03-10',
    label: 'Jul 12, 2000 – Jun 19, 2001 (Vyshcha Liha)',
  },
};

const HISTORICAL_2005_CALENDAR_PROFILES: Record<string, LeagueCalendarProfile> = {
  'league-ligue-1': {
    startMmDd: '07-29',
    endMmDd: '05-13',
    winterBreakStartMmDd: '12-18',
    winterBreakEndMmDd: '01-03',
    label: 'Jul 29, 2005 – May 13, 2006 (Ligue 1, Break Dec 18 – Jan 3)',
  },
  'league-bundesliga': {
    startMmDd: '08-05',
    endMmDd: '05-13',
    winterBreakStartMmDd: '12-19',
    winterBreakEndMmDd: '01-27',
    label: 'Aug 5, 2005 – May 13, 2006 (Bundesliga, Winterpause Dec 19 – Jan 27)',
  },
  'league-premier-league': {
    startMmDd: '08-13',
    endMmDd: '05-07',
    winterBreakStartMmDd: null,
    winterBreakEndMmDd: null,
    label: 'Aug 13, 2005 – May 7, 2006 (FA Premier League, 20 clubs)',
  },
  'league-serie-a': {
    startMmDd: '08-27',
    endMmDd: '05-14',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-07',
    label: 'Aug 27, 2005 – May 14, 2006 (Serie A, Break Dec 22 – Jan 7)',
  },
  'league-serie-b': {
    startMmDd: '08-27',
    endMmDd: '06-07',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-06',
    label: 'Aug 27, 2005 – Jun 7, 2006 (Serie B, 22 clubs / 42 MW)',
  },
  'league-serie-c-a': {
    startMmDd: '08-27',
    endMmDd: '05-07',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-07',
    label: 'Aug 27, 2005 – May 7, 2006 (Serie C1, 34 MW)',
  },
  'league-serie-c-b': {
    startMmDd: '08-27',
    endMmDd: '05-07',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-07',
    label: 'Aug 27, 2005 – May 7, 2006 (Serie C1, 34 MW)',
  },
  'league-la-liga': {
    startMmDd: '08-27',
    endMmDd: '05-19',
    winterBreakStartMmDd: '12-22',
    winterBreakEndMmDd: '01-06',
    label: 'Aug 27, 2005 – May 19, 2006 (Primera División, Break Dec 22 – Jan 6)',
  },
};

export function getLeagueSeasonDates(
  leagueId: string,
  season: number,
  baseStartYear = 2026
): {
  startDate: string;
  endDate: string;
  winterBreakStart: string | null;
  winterBreakEnd: string | null;
  label: string;
} {
  const y1 = baseStartYear + season - 1;
  const y2 = y1 + 1;
  const profile =
    baseStartYear === 2000 && season === 1 && HISTORICAL_2000_CALENDAR_PROFILES[leagueId]
      ? HISTORICAL_2000_CALENDAR_PROFILES[leagueId]
      : baseStartYear === 2005 && season === 1 && HISTORICAL_2005_CALENDAR_PROFILES[leagueId]
        ? HISTORICAL_2005_CALENDAR_PROFILES[leagueId]
        : getLeagueCalendarProfile(leagueId);
  return {
    startDate: `${y1}-${profile.startMmDd}`,
    endDate: `${y2}-${profile.endMmDd}`,
    winterBreakStart: profile.winterBreakStartMmDd ? `${y1}-${profile.winterBreakStartMmDd}` : null,
    winterBreakEnd: profile.winterBreakEndMmDd ? `${y2}-${profile.winterBreakEndMmDd}` : null,
    label: profile.label,
  };
}

export function addDays(isoDate: string, days: number): string {
  const dt = parseUtcDate(isoDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return toIsoDate(dt);
}

export function diffDays(fromIso: string, toIso: string): number {
  const a = parseUtcDate(fromIso).getTime();
  const b = parseUtcDate(toIso).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function getDayOfWeek(isoDate: string): number {
  return parseUtcDate(isoDate).getUTCDay();
}

export function formatCalendarDate(isoDate: string): string {
  const dt = parseUtcDate(isoDate);
  const dow = DAYS_SHORT[dt.getUTCDay()];
  const day = dt.getUTCDate();
  const mon = MONTHS_SHORT[dt.getUTCMonth()];
  const year = dt.getUTCFullYear();
  return `${dow}, ${day} ${mon} ${year}`;
}

export function formatShortCalendarDate(isoDate: string): string {
  const dt = parseUtcDate(isoDate);
  const day = dt.getUTCDate();
  const mon = MONTHS_SHORT[dt.getUTCMonth()];
  return `${day} ${mon}`;
}

/**
 * Transfer windows on the European sporting calendar:
 * - Summer Window: Jul 1 – Sep 1
 * - Winter Window: Jan 1 – Feb 1
 */
export function isTransferWindowOpenOnDate(isoDate: string): boolean {
  const parts = isoDate.split('-').map((n) => parseInt(n, 10));
  const m = parts[1];
  const d = parts[2];
  const inSummer = m === 7 || m === 8 || (m === 9 && d <= 1);
  const inWinter = m === 1 || (m === 2 && d <= 1);
  return inSummer || inWinter;
}

function isInsideWinterBreak(
  isoDate: string,
  winterBreakStart: string | null,
  winterBreakEnd: string | null
): boolean {
  if (!winterBreakStart || !winterBreakEnd) return false;
  return isoDate >= winterBreakStart && isoDate <= winterBreakEnd;
}

function generateLeagueMatchdayDates(
  leagueId: string,
  season: number,
  maxMw: number,
  baseStartYear = 2026
): string[] {
  const { startDate, endDate, winterBreakStart, winterBreakEnd } = getLeagueSeasonDates(
    leagueId,
    season,
    baseStartYear
  );
  if (maxMw <= 1) return [startDate];

  // Collect candidate valid weekend (Sat/Sun) and midweek (Wed) slots avoiding winter break
  const validWeekends: string[] = [];
  const validSlots: string[] = [];
  const totalDays = Math.max(1, diffDays(startDate, endDate));

  for (let offset = 0; offset <= totalDays; offset++) {
    const dtIso = addDays(startDate, offset);
    if (isInsideWinterBreak(dtIso, winterBreakStart, winterBreakEnd)) continue;
    if (offset === 0 || offset === totalDays) {
      validWeekends.push(dtIso);
      validSlots.push(dtIso);
      continue;
    }
    const dow = getDayOfWeek(dtIso);
    if (dow === 6 || dow === 0) {
      validWeekends.push(dtIso);
      validSlots.push(dtIso);
    } else if (dow === 3) {
      validSlots.push(dtIso);
    }
  }

  // Group weekend pairs so we pick one matchday per weekend (~38-40 weekends) + midweek rounds as needed
  const distinctWeekendDays: string[] = [];
  for (const d of validWeekends) {
    const last = distinctWeekendDays[distinctWeekendDays.length - 1];
    if (!last || diffDays(last, d) >= 5) {
      distinctWeekendDays.push(d);
    }
  }

  // Build ordered match slots guaranteeing MW 1 = startDate and MW maxMw = endDate
  const pool: string[] = [startDate];
  for (const w of distinctWeekendDays) {
    if (w > startDate && w < endDate && diffDays(pool[pool.length - 1], w) >= 5) {
      pool.push(w);
    }
  }

  // If league has more matchweeks than available weekends (e.g. 46-MW Championship or 38-MW w/ break), insert midweek Wednesdays
  let midweekCandidates = validSlots.filter((d) => {
    const dow = getDayOfWeek(d);
    return dow === 3 && d > startDate && d < endDate;
  });

  if (pool.length + 1 < maxMw) {
    const needed = maxMw - (pool.length + 1);
    const chosenMidweeks: string[] = [];
    if (midweekCandidates.length > 0) {
      const step = Math.max(1, midweekCandidates.length / Math.max(1, needed));
      for (let i = 0; i < needed && Math.floor(i * step) < midweekCandidates.length; i++) {
        const cand = midweekCandidates[Math.floor(i * step)];
        if (!chosenMidweeks.includes(cand)) chosenMidweeks.push(cand);
      }
    }
    pool.push(...chosenMidweeks);
    pool.sort();
  }

  if (!pool.includes(endDate)) {
    pool.push(endDate);
  }

  // Sample exactly maxMw dates cleanly preserving first and last
  if (pool.length >= maxMw) {
    const picked: string[] = [startDate];
    const innerPool = pool.filter((d) => d > startDate && d < endDate);
    const innerNeeded = Math.max(0, maxMw - 2);
    for (let i = 0; i < innerNeeded; i++) {
      const idx =
        innerNeeded === 1
          ? Math.floor(innerPool.length / 2)
          : Math.round((i / Math.max(1, innerNeeded - 1)) * Math.max(0, innerPool.length - 1));
      const candidate = innerPool[Math.min(innerPool.length - 1, Math.max(0, idx))];
      if (candidate && !picked.includes(candidate)) {
        picked.push(candidate);
      }
    }
    // Fill any missing slots sequentially from remaining innerPool
    if (picked.length < maxMw - 1) {
      for (const c of innerPool) {
        if (!picked.includes(c)) picked.push(c);
        if (picked.length >= maxMw - 1) break;
      }
    }
    picked.sort();
    picked.push(endDate);
    return picked.slice(0, maxMw);
  }

  // Fallback linear spread skipping winter break if pool somehow had fewer entries
  const fallback: string[] = [];
  for (let mw = 1; mw <= maxMw; mw++) {
    let dtIso =
      mw === 1
        ? startDate
        : mw === maxMw
          ? endDate
          : addDays(startDate, Math.round(((mw - 1) / (maxMw - 1)) * totalDays));
    while (isInsideWinterBreak(dtIso, winterBreakStart, winterBreakEnd)) {
      dtIso = addDays(dtIso, 1);
    }
    if (fallback.length > 0 && dtIso <= fallback[fallback.length - 1]) {
      dtIso = addDays(fallback[fallback.length - 1], 3);
      while (isInsideWinterBreak(dtIso, winterBreakStart, winterBreakEnd)) {
        dtIso = addDays(dtIso, 1);
      }
    }
    fallback.push(dtIso);
  }
  return fallback;
}

/**
 * Assigns authentic official calendar dates (`scheduledDate`) across all leagues,
 * honoring per-league start/end dates and winter break periods.
 */
export function assignFixtureDates(
  fixtures: Fixture[],
  season: number,
  baseStartYear = 2026
): Fixture[] {
  const maxMwByComp = new Map<string, number>();
  for (const f of fixtures) {
    if (f.competitionType !== 'League') continue;
    const cur = maxMwByComp.get(f.competitionId) ?? 1;
    if (f.matchweek > cur) maxMwByComp.set(f.competitionId, f.matchweek);
  }

  const dateByCompMw = new Map<string, string>();
  for (const [compId, maxMw] of maxMwByComp.entries()) {
    const dates = generateLeagueMatchdayDates(compId, season, maxMw, baseStartYear);
    dates.forEach((dt, idx) => {
      dateByCompMw.set(`${compId}::${idx + 1}`, dt);
    });
  }

  const defaultStart = getLeagueSeasonDates('league-serie-a', season, baseStartYear).startDate;
  return fixtures.map((f) => {
    if (f.competitionType !== 'League') return f;
    return {
      ...f,
      scheduledDate: dateByCompMw.get(`${f.competitionId}::${f.matchweek}`) ?? defaultStart,
    };
  });
}
