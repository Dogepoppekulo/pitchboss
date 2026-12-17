export type SeasonDatabaseId = '26-27' | '25-26' | '20' | '15' | '10' | '05' | '00';

export const DEFAULT_SEASON_DATABASE_ID: SeasonDatabaseId = '26-27';

export interface SeasonDatabaseMeta {
  readonly id: SeasonDatabaseId;
  readonly label: string;
  readonly fullLabel: string;
  readonly startYear: number;
  readonly endYear: number;
  readonly referenceAgeDelta: number;
  readonly description: string;
  readonly highlights: readonly string[];
  readonly reigningChampions?: readonly { readonly competition: string; readonly club: string }[];
  readonly eraStorylines?: readonly string[];
  readonly isDefault: boolean;
  readonly isRemakeHistory: boolean;
}

export const SEASON_DATABASES: readonly SeasonDatabaseMeta[] = [
  {
    id: '26-27',
    label: '26/27',
    fullLabel: 'Season 2026/27',
    startYear: 2026,
    endYear: 2027,
    referenceAgeDelta: 0,
    description:
      '2026/27 squads, summer 2026 transfers (e.g. Vlahovic to Besiktas, Juventus 26/27 rebuild), and 2026/27 league structure.',
    highlights: ['Vlahovic @ Besiktas', 'Kolo Muani @ Juventus', 'Rodri @ Barcelona'],
    isDefault: true,
    isRemakeHistory: false,
  },
  {
    id: '25-26',
    label: '25-26',
    fullLabel: 'Season 2025/26',
    startYear: 2025,
    endYear: 2026,
    referenceAgeDelta: -1,
    description:
      '2025/26 squads, managers, active 2025/26 loans (e.g. Vlahovic at Juventus, Abraham on loan at Besiktas), and 2025/26 age/xTV profile.',
    highlights: ['Vlahovic @ Juventus', 'Tudor @ Juventus', 'Rodri @ Man City'],
    isDefault: false,
    isRemakeHistory: true,
  },
  {
    id: '20',
    label: '20',
    fullLabel: 'Season 2020/21',
    startYear: 2020,
    endYear: 2021,
    referenceAgeDelta: -6,
    description:
      'Remake History 2020/21: Messi at Barcelona, Cristiano Ronaldo at Juventus, Haaland at Dortmund, Mbappe & Neymar at PSG, Conte at Inter.',
    highlights: ['Messi @ Barcelona', 'CR7 @ Juventus', 'Haaland @ Dortmund'],
    isDefault: false,
    isRemakeHistory: true,
  },
  {
    id: '15',
    label: '15',
    fullLabel: 'Season 2015/16',
    startYear: 2015,
    endYear: 2016,
    referenceAgeDelta: -11,
    description:
      'Remake History 2015/16: MSN Barcelona, BBC Real Madrid, Guardiola Bayern, Ibrahimovic PSG, Buffon Juventus, Hazard Chelsea.',
    highlights: ['MSN @ Barcelona', 'BBC @ Real Madrid', 'Guardiola @ Bayern'],
    isDefault: false,
    isRemakeHistory: true,
  },
  {
    id: '10',
    label: '10',
    fullLabel: 'Season 2010/11',
    startYear: 2010,
    endYear: 2011,
    referenceAgeDelta: -16,
    description:
      'Remake History 2010/11: Guardiola tiki-taka Barcelona, Mourinho Real Madrid, Sneijder & Eto\'o Inter, Rooney Man Utd, Del Piero Juventus.',
    highlights: ['Messi & Xavi @ Barca', 'Sneijder @ Inter', 'Mourinho @ Real'],
    isDefault: false,
    isRemakeHistory: true,
  },
  {
    id: '05',
    label: '05',
    fullLabel: 'Season 2005/06',
    startYear: 2005,
    endYear: 2006,
    referenceAgeDelta: -21,
    description:
      'Remake History 2005/06 (July 2005): verified Top-5 & Italian pyramids (Serie A 20, Serie B 22, C1 2x18, PL 20, Bundesliga 18, La Liga 20, Ligue 1 20), July 2005 managers, anti-anachronism transfers, and controlled minimum-roster completion.',
    highlights: ['Ronaldinho @ Barca', 'Kaka @ AC Milan', 'Henry @ Arsenal'],
    reigningChampions: [
      { competition: 'UEFA Champions League', club: 'Liverpool' },
      { competition: 'UEFA Cup', club: 'CSKA Moscow' },
      { competition: 'FA Premier League', club: 'Chelsea' },
      { competition: 'La Liga', club: 'FC Barcelona' },
      { competition: 'Ligue 1', club: 'Olympique Lyonnais' },
      { competition: 'Coppa Italia', club: 'Inter' },
    ],
    eraStorylines: [
      'Pre-World Cup 2006 Top-5 calendars closing in May 2006',
      'Capello Juventus (Ibrahimovic, Vieira, Cannavaro, Buffon) & Figo/Samuel to Inter',
      'Ramos, Robinho & Baptista to Real Madrid; UCL Final in Paris & UEFA Cup in Eindhoven',
    ],
    isDefault: false,
    isRemakeHistory: true,
  },
  {
    id: '00',
    label: '00',
    fullLabel: 'Season 2000/01',
    startYear: 2000,
    endYear: 2001,
    referenceAgeDelta: -26,
    description:
      'Remake History 2000/01 (July 2000): certified real 2000/01 squads, transfers & managers across major European clubs, with controlled minimum-roster completion for unmapped clubs.',
    highlights: ['Zidane @ Juventus', 'Totti & Batigol @ Roma', 'Ronaldo @ Inter'],
    reigningChampions: [
      { competition: 'Serie A', club: 'Lazio' },
      { competition: 'FA Premier League', club: 'Manchester United' },
      { competition: 'La Liga', club: 'Deportivo La Coruña' },
      { competition: 'Bundesliga', club: 'FC Bayern München' },
      { competition: 'Division 1', club: 'AS Monaco' },
      { competition: 'UEFA Champions League', club: 'Real Madrid' },
      { competition: 'UEFA Cup', club: 'Galatasaray' },
    ],
    eraStorylines: [
      'Lazio defend Serie A title vs Ancelotti Juventus (Zidane) & Capello Roma (Batistuta)',
      'Luis Figo €60M move to Real Madrid; Atletico, Betis & Sevilla in Segunda Division',
      'UCL Double Group Stage to San Siro Final (23 May 2001) & UEFA Super Cup (25 Aug 2000)',
    ],
    isDefault: false,
    isRemakeHistory: true,
  },
] as const;

export const REMAKE_HISTORY_DATABASES: readonly SeasonDatabaseMeta[] = SEASON_DATABASES.filter(
  (db) => db.isRemakeHistory
);

const SEASON_DATABASE_BY_ID: Readonly<Record<SeasonDatabaseId, SeasonDatabaseMeta>> = {
  '26-27': SEASON_DATABASES[0],
  '25-26': SEASON_DATABASES[1],
  '20': SEASON_DATABASES[2],
  '15': SEASON_DATABASES[3],
  '10': SEASON_DATABASES[4],
  '05': SEASON_DATABASES[5],
  '00': SEASON_DATABASES[6],
};

export function isSeasonDatabaseId(value: unknown): value is SeasonDatabaseId {
  return (
    value === '26-27' ||
    value === '25-26' ||
    value === '20' ||
    value === '15' ||
    value === '10' ||
    value === '05' ||
    value === '00'
  );
}

export function normalizeSeasonDatabaseId(value?: unknown): SeasonDatabaseId {
  return isSeasonDatabaseId(value) ? value : DEFAULT_SEASON_DATABASE_ID;
}

export function getSeasonDatabaseMeta(id?: SeasonDatabaseId): SeasonDatabaseMeta {
  return SEASON_DATABASE_BY_ID[normalizeSeasonDatabaseId(id)];
}

export function getSeasonStartYear(id?: SeasonDatabaseId): number {
  return getSeasonDatabaseMeta(id).startYear;
}

export function formatCareerSeasonLabel(
  databaseSeason: SeasonDatabaseId | undefined,
  seasonNumber: number
): string {
  const y1 = getSeasonStartYear(normalizeSeasonDatabaseId(databaseSeason)) + seasonNumber - 1;
  return `${y1}/${String((y1 + 1) % 100).padStart(2, '0')}`;
}
