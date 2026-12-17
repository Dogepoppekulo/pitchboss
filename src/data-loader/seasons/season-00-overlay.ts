import { ROLE_OPTIONS_BY_GROUP, findFormationPreset } from '../../core-domain/tactics';
import {
  Club,
  FREE_AGENT_CLUB_ID,
  League,
  Player,
  PlayStyleId,
  Position,
  getPositionGroup,
} from '../../core-domain/types';
import { calculateXTV } from '../../core-domain/xtv';
import { SeededRng } from '../../match-engine/prng';
import { SeasonOverlayAdapter } from '../world-integrity-pipeline';

export const SEASON_00_CERTIFIED_FLAGSHIP_CLUB_IDS = [
  'real-club-45', // Juventus
  'real-club-52', // Roma
  'real-club-115841', // Lazio
  'real-club-47', // AC Milan
  'real-club-44', // Inter
  'real-club-50', // Parma
  'real-club-243', // Real Madrid
  'real-club-241', // FC Barcelona
  'real-club-11', // Manchester United
  'real-club-1', // Arsenal
  'real-club-9', // Liverpool
  'real-club-21', // FC Bayern München
] as const;

/**
 * Explicit allowlist of 2026 base player IDs verified to have been active senior
 * first-team players at the same club on July 1, 2000. Since all players in
 * real-world-db.json and legacy-uefa-hydration.json are age <= 42 in 2026
 * (<= 16 in July 2000), zero modern base players are carried over.
 */
const VERIFIED_2000_BASE_CARRYOVER_IDS = new Set<string>();

export function computeAgeOnJuly1_2000(
  birthYear: number,
  birthMonth: number,
  birthDay: number
): number {
  let age = 2000 - birthYear;
  if (birthMonth > 7 || (birthMonth === 7 && birthDay > 1)) {
    age -= 1;
  }
  return age;
}

const MANAGER_OVERRIDES_2000_01: Readonly<
  Record<string, { readonly name: string; readonly nationality: string }>
> = {
  // Serie A (18/18 verified at 1 July 2000)
  'real-club-115845': { name: 'Giovanni Vavassori', nationality: 'Italy' },
  'hist-00-club-bari': { name: 'Eugenio Fascetti', nationality: 'Italy' },
  'real-club-189': { name: 'Francesco Guidolin', nationality: 'Italy' },
  'tm-club-132806': { name: 'Carlo Mazzone', nationality: 'Italy' },
  'real-club-110374': { name: 'Fatih Terim', nationality: 'Turkey' },
  'real-club-44': { name: 'Marcello Lippi', nationality: 'Italy' },
  'real-club-45': { name: 'Carlo Ancelotti', nationality: 'Italy' },
  'real-club-115841': { name: 'Sven-Göran Eriksson', nationality: 'Sweden' },
  'real-club-347': { name: 'Alberto Cavasin', nationality: 'Italy' },
  'real-club-47': { name: 'Alberto Zaccheroni', nationality: 'Italy' },
  'real-club-48': { name: 'Zdeněk Zeman', nationality: 'Czech Republic' },
  'real-club-50': { name: 'Alberto Malesani', nationality: 'Italy' },
  'tm-club-839': { name: 'Serse Cosmi', nationality: 'Italy' },
  'hist-00-club-reggina': { name: 'Franco Colomba', nationality: 'Italy' },
  'real-club-52': { name: 'Fabio Capello', nationality: 'Italy' },
  'real-club-55': { name: 'Luigi De Canio', nationality: 'Italy' },
  'real-club-206': { name: 'Attilio Perotti', nationality: 'Italy' },
  'tm-club-2655': { name: 'Edoardo Reja', nationality: 'Italy' },
  // Serie B (20/20 verified at 1 July 2000)
  'hist-00-club-ancona': { name: 'Fabio Brini', nationality: 'Italy' },
  'real-club-1842': { name: 'Gianfranco Bellotto', nationality: 'Italy' },
  'hist-00-club-chievo': { name: 'Luigi Delneri', nationality: 'Italy' },
  'tm-club-4084': { name: 'Ezio Glerean', nationality: 'Italy' },
  'tm-club-4031': { name: 'Bortolo Mutti', nationality: 'Italy' },
  'tm-club-4083': { name: 'Antonello Cuccureddu', nationality: 'Italy' },
  'real-club-1746': { name: 'Silvio Baldini', nationality: 'Italy' },
  'real-club-110556': { name: 'Bruno Bolchi', nationality: 'Italy' },
  'real-club-111811': { name: 'Roberto Antonelli', nationality: 'Italy' },
  'hist-00-club-pescara': { name: 'Delio Rossi', nationality: 'Italy' },
  'hist-00-club-piacenza': { name: 'Walter Novellino', nationality: 'Italy' },
  'hist-00-club-pistoiese': { name: 'Giuseppe Pillon', nationality: 'Italy' },
  'tm-club-1105': { name: 'Sergio Santarini', nationality: 'Italy' },
  'tm-club-380': { name: 'Francesco Oddo', nationality: 'Italy' },
  'real-club-1837': { name: 'Luigi Cagni', nationality: 'Italy' },
  'hist-00-club-siena': { name: 'Antonio Sala', nationality: 'Italy' },
  'tm-club-1103': { name: 'Andrea Agostinelli', nationality: 'Italy' },
  'real-club-54': { name: 'Luigi Simoni', nationality: 'Italy' },
  'hist-00-club-treviso': { name: 'Elio Gustinetti', nationality: 'Italy' },
  'real-club-205': { name: 'Cesare Prandelli', nationality: 'Italy' },
  // Premier League (verified 1 July 2000)
  'real-club-11': { name: 'Alex Ferguson', nationality: 'Scotland' },
  'real-club-1': { name: 'Arsène Wenger', nationality: 'France' },
  'real-club-9': { name: 'Gérard Houllier', nationality: 'France' },
  'real-club-8': { name: "David O'Leary", nationality: 'Republic of Ireland' },
  'real-club-5': { name: 'Gianluca Vialli', nationality: 'Italy' },
  'real-club-13': { name: 'Bobby Robson', nationality: 'England' },
  'real-club-18': { name: 'George Graham', nationality: 'Scotland' },
  'real-club-2': { name: 'John Gregory', nationality: 'England' },
  'real-club-7': { name: 'Walter Smith', nationality: 'Scotland' },
  'real-club-106': { name: 'Peter Reid', nationality: 'England' },
  'real-club-94': { name: 'George Burley', nationality: 'Scotland' },
  'real-club-10': { name: 'Joe Royle', nationality: 'England' },
  'real-club-17': { name: 'Glenn Hoddle', nationality: 'England' },
  'real-club-19': { name: 'Harry Redknapp', nationality: 'England' },
  'real-club-95': { name: 'Peter Taylor', nationality: 'England' },
  'real-club-1804': { name: 'Chris Hutchings', nationality: 'England' },
  'real-club-89': { name: 'Alan Curbishley', nationality: 'England' },
  'real-club-12': { name: 'Bryan Robson', nationality: 'England' },
  'real-club-1800': { name: 'Gordon Strachan', nationality: 'Scotland' },
  'real-club-91': { name: 'Jim Smith', nationality: 'England' },
  // La Liga
  'real-club-243': { name: 'Vicente del Bosque', nationality: 'Spain' },
  'real-club-241': { name: 'Llorenç Serra Ferrer', nationality: 'Spain' },
  'real-club-242': { name: 'Javier Irureta', nationality: 'Spain' },
  'real-club-461': { name: 'Héctor Cúper', nationality: 'Argentina' },
  'real-club-450': { name: 'Víctor Fernández', nationality: 'Spain' },
  'real-club-448': { name: 'Txetxu Rojo', nationality: 'Spain' },
  'real-club-452': { name: 'Paco Flores', nationality: 'Spain' },
  'real-club-463': { name: 'Mané', nationality: 'Spain' },
  'real-club-457': { name: 'Javier Clemente', nationality: 'Spain' },
  'real-club-240': { name: 'Fernando Zambrano', nationality: 'Spain' },
  // Bundesliga
  'real-club-21': { name: 'Ottmar Hitzfeld', nationality: 'Germany' },
  'real-club-32': { name: 'Christoph Daum', nationality: 'Germany' },
  'real-club-34': { name: 'Huub Stevens', nationality: 'Netherlands' },
  'real-club-22': { name: 'Matthias Sammer', nationality: 'Germany' },
  'real-club-28': { name: 'Frank Pagelsdorf', nationality: 'Germany' },
  'real-club-38': { name: 'Thomas Schaaf', nationality: 'Germany' },
  'real-club-36': { name: 'Ralf Rangnick', nationality: 'Germany' },
  // Ligue 1 & Other Europe
  'real-club-69': { name: 'Claude Puel', nationality: 'France' },
  'real-club-73': { name: 'Philippe Bergeroo', nationality: 'France' },
  'real-club-66': { name: 'Jacques Santini', nationality: 'France' },
  'real-club-219': { name: 'Abel Braga', nationality: 'Brazil' },
  'real-club-57': { name: 'Guy Roux', nationality: 'France' },
  'real-club-64': { name: 'Rolland Courbis', nationality: 'France' },
  'tm-club-610': { name: 'Co Adriaanse', nationality: 'Netherlands' },
  'tm-club-383': { name: 'Eric Gerets', nationality: 'Belgium' },
  'tm-club-234': { name: 'Bert van Marwijk', nationality: 'Netherlands' },
  'real-club-236': { name: 'Fernando Santos', nationality: 'Portugal' },
  'real-club-237': { name: 'Augusto Inácio', nationality: 'Portugal' },
  'real-club-234': { name: 'Jupp Heynckes', nationality: 'Germany' },
  'real-club-325': { name: 'Mircea Lucescu', nationality: 'Romania' },
  'real-club-78': { name: "Martin O'Neill", nationality: 'Northern Ireland' },
  'real-club-86': { name: 'Dick Advocaat', nationality: 'Netherlands' },
};

interface Historical2000Spec {
  readonly slug: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly birthYear: number;
  readonly birthMonth: number;
  readonly birthDay: number;
  readonly nationality: string;
  readonly clubId: string;
  readonly primaryPosition: Position;
  readonly secondaryPositions: readonly Position[];
  readonly baselineOvr: number;
  readonly potential: number;
  readonly preferredFoot?: 'Left' | 'Right';
  readonly weakFoot?: 1 | 2 | 3 | 4 | 5;
  readonly skillMoves?: 1 | 2 | 3 | 4 | 5;
  readonly heightCm?: number;
  readonly weightKg?: number;
  readonly attributes?: {
    readonly pace: number;
    readonly shooting: number;
    readonly passing: number;
    readonly dribbling: number;
    readonly defending: number;
    readonly physical: number;
  };
  readonly playStyles?: readonly { readonly id: PlayStyleId; readonly level: 'Base' | 'Plus' }[];
  readonly wageWeekly?: number;
  readonly contractYearsLeft?: number;
  readonly summer2000Signing?: boolean;
}

function cSpec(
  slug: string,
  firstName: string,
  lastName: string,
  birthYear: number,
  birthMonth: number,
  birthDay: number,
  nationality: string,
  clubId: string,
  primaryPosition: Position,
  secondaryPositions: readonly Position[],
  baselineOvr: number,
  potential: number,
  summer2000Signing = false,
  preferredFoot: 'Left' | 'Right' = 'Right',
  playStyles?: readonly { readonly id: PlayStyleId; readonly level: 'Base' | 'Plus' }[]
): Historical2000Spec {
  return {
    slug,
    firstName,
    lastName,
    birthYear,
    birthMonth,
    birthDay,
    nationality,
    clubId,
    primaryPosition,
    secondaryPositions,
    baselineOvr,
    potential,
    summer2000Signing,
    preferredFoot,
    playStyles,
  };
}

const FEATURED_STARS_2000_01: readonly Historical2000Spec[] = [
  {
    slug: 'zidane',
    firstName: 'Zinedine',
    lastName: 'Zidane',
    birthYear: 1972,
    birthMonth: 6,
    birthDay: 23,
    nationality: 'France',
    clubId: 'real-club-45',
    primaryPosition: 'CAM',
    secondaryPositions: ['CM'],
    baselineOvr: 93,
    potential: 93,
    preferredFoot: 'Right',
    weakFoot: 5,
    skillMoves: 5,
    heightCm: 185,
    weightKg: 80,
    attributes: { pace: 81, shooting: 85, passing: 93, dribbling: 95, defending: 56, physical: 80 },
    playStyles: [
      { id: 'first-touch', level: 'Plus' },
      { id: 'technical', level: 'Plus' },
      { id: 'incisive-pass', level: 'Base' },
    ],
    wageWeekly: 185_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'del-piero',
    firstName: 'Alessandro',
    lastName: 'Del Piero',
    birthYear: 1974,
    birthMonth: 11,
    birthDay: 9,
    nationality: 'Italy',
    clubId: 'real-club-45',
    primaryPosition: 'CAM',
    secondaryPositions: ['ST'],
    baselineOvr: 90,
    potential: 91,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    heightCm: 174,
    weightKg: 73,
    attributes: { pace: 84, shooting: 89, passing: 87, dribbling: 91, defending: 30, physical: 68 },
    playStyles: [
      { id: 'finesse-shot', level: 'Plus' },
      { id: 'dead-ball', level: 'Plus' },
    ],
    wageWeekly: 145_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'totti',
    firstName: 'Francesco',
    lastName: 'Totti',
    birthYear: 1976,
    birthMonth: 9,
    birthDay: 27,
    nationality: 'Italy',
    clubId: 'real-club-52',
    primaryPosition: 'CAM',
    secondaryPositions: ['ST', 'LW'],
    baselineOvr: 91,
    potential: 93,
    preferredFoot: 'Right',
    weakFoot: 5,
    skillMoves: 4,
    heightCm: 180,
    weightKg: 80,
    attributes: { pace: 82, shooting: 89, passing: 91, dribbling: 91, defending: 35, physical: 76 },
    playStyles: [
      { id: 'incisive-pass', level: 'Plus' },
      { id: 'finesse-shot', level: 'Plus' },
    ],
    wageWeekly: 135_000,
    contractYearsLeft: 5,
  },
  {
    slug: 'batistuta',
    firstName: 'Gabriel',
    lastName: 'Batistuta',
    birthYear: 1969,
    birthMonth: 2,
    birthDay: 1,
    nationality: 'Argentina',
    clubId: 'real-club-52',
    primaryPosition: 'ST',
    secondaryPositions: [],
    baselineOvr: 91,
    potential: 91,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 3,
    heightCm: 185,
    weightKg: 82,
    attributes: { pace: 84, shooting: 94, passing: 73, dribbling: 82, defending: 34, physical: 88 },
    playStyles: [
      { id: 'power-shot', level: 'Plus' },
      { id: 'power-header', level: 'Plus' },
    ],
    wageWeekly: 150_000,
    contractYearsLeft: 3,
    summer2000Signing: true,
  },
  {
    slug: 'raul',
    firstName: 'Raúl',
    lastName: 'González',
    birthYear: 1977,
    birthMonth: 6,
    birthDay: 27,
    nationality: 'Spain',
    clubId: 'real-club-243',
    primaryPosition: 'ST',
    secondaryPositions: ['CAM'],
    baselineOvr: 91,
    potential: 93,
    preferredFoot: 'Left',
    weakFoot: 4,
    skillMoves: 4,
    heightCm: 180,
    weightKg: 68,
    attributes: { pace: 84, shooting: 90, passing: 83, dribbling: 89, defending: 36, physical: 72 },
    playStyles: [
      { id: 'finesse-shot', level: 'Plus' },
      { id: 'first-touch', level: 'Plus' },
    ],
    wageWeekly: 165_000,
    contractYearsLeft: 5,
  },
  {
    slug: 'figo',
    firstName: 'Luís',
    lastName: 'Figo',
    birthYear: 1972,
    birthMonth: 11,
    birthDay: 4,
    nationality: 'Portugal',
    clubId: 'real-club-243',
    primaryPosition: 'RW',
    secondaryPositions: ['RM', 'CAM'],
    baselineOvr: 92,
    potential: 92,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 5,
    heightCm: 180,
    weightKg: 75,
    attributes: { pace: 86, shooting: 84, passing: 91, dribbling: 93, defending: 38, physical: 75 },
    playStyles: [
      { id: 'whipped-pass', level: 'Plus' },
      { id: 'flair', level: 'Plus' },
    ],
    wageWeekly: 175_000,
    contractYearsLeft: 5,
    summer2000Signing: true,
  },
  {
    slug: 'rivaldo',
    firstName: '',
    lastName: 'Rivaldo',
    birthYear: 1972,
    birthMonth: 4,
    birthDay: 19,
    nationality: 'Brazil',
    clubId: 'real-club-241',
    primaryPosition: 'CAM',
    secondaryPositions: ['LW', 'ST'],
    baselineOvr: 92,
    potential: 92,
    preferredFoot: 'Left',
    weakFoot: 3,
    skillMoves: 5,
    heightCm: 186,
    weightKg: 75,
    attributes: { pace: 86, shooting: 91, passing: 87, dribbling: 92, defending: 36, physical: 77 },
    playStyles: [
      { id: 'power-shot', level: 'Plus' },
      { id: 'dead-ball', level: 'Plus' },
    ],
    wageWeekly: 170_000,
    contractYearsLeft: 3,
  },
  {
    slug: 'ronaldo-nazario',
    firstName: '',
    lastName: 'Ronaldo',
    birthYear: 1976,
    birthMonth: 9,
    birthDay: 18,
    nationality: 'Brazil',
    clubId: 'real-club-44',
    primaryPosition: 'ST',
    secondaryPositions: [],
    baselineOvr: 92,
    potential: 95,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 5,
    heightCm: 183,
    weightKg: 80,
    attributes: { pace: 94, shooting: 93, passing: 77, dribbling: 94, defending: 28, physical: 80 },
    playStyles: [
      { id: 'quick-step', level: 'Plus' },
      { id: 'rapid', level: 'Plus' },
    ],
    wageWeekly: 175_000,
    contractYearsLeft: 3,
  },
  {
    slug: 'vieri',
    firstName: 'Christian',
    lastName: 'Vieri',
    birthYear: 1973,
    birthMonth: 7,
    birthDay: 12,
    nationality: 'Italy',
    clubId: 'real-club-44',
    primaryPosition: 'ST',
    secondaryPositions: [],
    baselineOvr: 90,
    potential: 90,
    preferredFoot: 'Left',
    weakFoot: 3,
    skillMoves: 3,
    heightCm: 185,
    weightKg: 82,
    attributes: { pace: 83, shooting: 91, passing: 72, dribbling: 82, defending: 35, physical: 91 },
    playStyles: [
      { id: 'power-shot', level: 'Plus' },
      { id: 'power-header', level: 'Plus' },
    ],
    wageWeekly: 155_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'maldini',
    firstName: 'Paolo',
    lastName: 'Maldini',
    birthYear: 1968,
    birthMonth: 6,
    birthDay: 26,
    nationality: 'Italy',
    clubId: 'real-club-47',
    primaryPosition: 'CB',
    secondaryPositions: ['LB'],
    baselineOvr: 91,
    potential: 91,
    preferredFoot: 'Left',
    weakFoot: 5,
    skillMoves: 2,
    heightCm: 186,
    weightKg: 85,
    attributes: { pace: 79, shooting: 54, passing: 76, dribbling: 74, defending: 94, physical: 84 },
    playStyles: [
      { id: 'anticipate', level: 'Plus' },
      { id: 'intercept', level: 'Plus' },
    ],
    wageWeekly: 150_000,
    contractYearsLeft: 3,
  },
  {
    slug: 'shevchenko',
    firstName: 'Andriy',
    lastName: 'Shevchenko',
    birthYear: 1976,
    birthMonth: 9,
    birthDay: 29,
    nationality: 'Ukraine',
    clubId: 'real-club-47',
    primaryPosition: 'ST',
    secondaryPositions: [],
    baselineOvr: 90,
    potential: 92,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    heightCm: 183,
    weightKg: 72,
    attributes: { pace: 91, shooting: 90, passing: 76, dribbling: 87, defending: 35, physical: 77 },
    playStyles: [{ id: 'power-shot', level: 'Plus' }],
    wageWeekly: 140_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'nesta',
    firstName: 'Alessandro',
    lastName: 'Nesta',
    birthYear: 1976,
    birthMonth: 3,
    birthDay: 19,
    nationality: 'Italy',
    clubId: 'real-club-115841',
    primaryPosition: 'CB',
    secondaryPositions: [],
    baselineOvr: 90,
    potential: 92,
    preferredFoot: 'Right',
    weakFoot: 3,
    skillMoves: 2,
    heightCm: 187,
    weightKg: 79,
    attributes: { pace: 82, shooting: 45, passing: 72, dribbling: 70, defending: 92, physical: 83 },
    playStyles: [{ id: 'anticipate', level: 'Plus' }],
    wageWeekly: 120_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'buffon',
    firstName: 'Gianluigi',
    lastName: 'Buffon',
    birthYear: 1978,
    birthMonth: 1,
    birthDay: 28,
    nationality: 'Italy',
    clubId: 'real-club-50',
    primaryPosition: 'GK',
    secondaryPositions: [],
    baselineOvr: 88,
    potential: 93,
    preferredFoot: 'Right',
    weakFoot: 2,
    skillMoves: 1,
    heightCm: 191,
    weightKg: 82,
    attributes: { pace: 52, shooting: 74, passing: 72, dribbling: 85, defending: 89, physical: 89 },
    playStyles: [{ id: 'far-reach', level: 'Plus' }],
    wageWeekly: 75_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'beckham',
    firstName: 'David',
    lastName: 'Beckham',
    birthYear: 1975,
    birthMonth: 5,
    birthDay: 2,
    nationality: 'England',
    clubId: 'real-club-11',
    primaryPosition: 'RM',
    secondaryPositions: ['CM', 'RW'],
    baselineOvr: 89,
    potential: 90,
    preferredFoot: 'Right',
    weakFoot: 3,
    skillMoves: 3,
    heightCm: 183,
    weightKg: 76,
    attributes: { pace: 78, shooting: 85, passing: 93, dribbling: 81, defending: 62, physical: 73 },
    playStyles: [
      { id: 'whipped-pass', level: 'Plus' },
      { id: 'dead-ball', level: 'Plus' },
    ],
    wageWeekly: 145_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'henry',
    firstName: 'Thierry',
    lastName: 'Henry',
    birthYear: 1977,
    birthMonth: 8,
    birthDay: 17,
    nationality: 'France',
    clubId: 'real-club-1',
    primaryPosition: 'ST',
    secondaryPositions: ['LW'],
    baselineOvr: 89,
    potential: 93,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    heightCm: 188,
    weightKg: 83,
    attributes: { pace: 94, shooting: 88, passing: 81, dribbling: 89, defending: 34, physical: 76 },
    playStyles: [
      { id: 'finesse-shot', level: 'Plus' },
      { id: 'rapid', level: 'Plus' },
    ],
    wageWeekly: 130_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'kahn',
    firstName: 'Oliver',
    lastName: 'Kahn',
    birthYear: 1969,
    birthMonth: 6,
    birthDay: 15,
    nationality: 'Germany',
    clubId: 'real-club-21',
    primaryPosition: 'GK',
    secondaryPositions: [],
    baselineOvr: 91,
    potential: 91,
    preferredFoot: 'Right',
    weakFoot: 2,
    skillMoves: 1,
    heightCm: 188,
    weightKg: 91,
    attributes: { pace: 50, shooting: 76, passing: 72, dribbling: 87, defending: 91, physical: 92 },
    playStyles: [{ id: 'far-reach', level: 'Plus' }],
    wageWeekly: 135_000,
    contractYearsLeft: 3,
  },
  {
    slug: 'owen',
    firstName: 'Michael',
    lastName: 'Owen',
    birthYear: 1979,
    birthMonth: 12,
    birthDay: 14,
    nationality: 'England',
    clubId: 'real-club-9',
    primaryPosition: 'ST',
    secondaryPositions: [],
    baselineOvr: 88,
    potential: 91,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 3,
    heightCm: 173,
    weightKg: 70,
    attributes: { pace: 95, shooting: 88, passing: 72, dribbling: 86, defending: 28, physical: 66 },
    playStyles: [{ id: 'quick-step', level: 'Plus' }],
    wageWeekly: 110_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'rui-costa',
    firstName: 'Rui',
    lastName: 'Costa',
    birthYear: 1972,
    birthMonth: 3,
    birthDay: 29,
    nationality: 'Portugal',
    clubId: 'real-club-110374',
    primaryPosition: 'CAM',
    secondaryPositions: ['CM'],
    baselineOvr: 88,
    potential: 88,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    heightCm: 180,
    weightKg: 74,
    attributes: { pace: 77, shooting: 80, passing: 90, dribbling: 88, defending: 42, physical: 68 },
    playStyles: [{ id: 'incisive-pass', level: 'Plus' }],
    wageWeekly: 105_000,
    contractYearsLeft: 3,
  },
];

const COMPACT_SQUAD_SPECS_2000_01: readonly Historical2000Spec[] = [
  // ================= JUVENTUS (real-club-45) — 15 more + Zidane + Del Piero = 17 (2 GKs) =================
  cSpec('van-der-sar', 'Edwin', 'van der Sar', 1970, 10, 29, 'Netherlands', 'real-club-45', 'GK', [], 85, 85),
  cSpec('rampulla', 'Michelangelo', 'Rampulla', 1962, 8, 10, 'Italy', 'real-club-45', 'GK', [], 74, 74),
  cSpec('ferrara', 'Ciro', 'Ferrara', 1967, 2, 11, 'Italy', 'real-club-45', 'CB', ['RB'], 84, 84),
  cSpec('montero', 'Paolo', 'Montero', 1971, 9, 3, 'Uruguay', 'real-club-45', 'CB', [], 85, 85),
  cSpec('iuliano', 'Mark', 'Iuliano', 1973, 8, 12, 'Italy', 'real-club-45', 'CB', [], 81, 82),
  cSpec('tudor', 'Igor', 'Tudor', 1978, 4, 16, 'Croatia', 'real-club-45', 'CB', ['CDM'], 81, 85),
  cSpec('pessotto', 'Gianluca', 'Pessotto', 1970, 8, 11, 'Italy', 'real-club-45', 'LB', ['RB', 'LM'], 81, 81),
  cSpec('zambrotta', 'Gianluca', 'Zambrotta', 1977, 2, 19, 'Italy', 'real-club-45', 'RM', ['RB', 'LB'], 82, 87),
  cSpec('davids', 'Edgar', 'Davids', 1973, 3, 13, 'Netherlands', 'real-club-45', 'CDM', ['CM'], 88, 88, false, 'Left', [{ id: 'relentless', level: 'Plus' }, { id: 'bruiser', level: 'Base' }]),
  cSpec('conte', 'Antonio', 'Conte', 1969, 7, 31, 'Italy', 'real-club-45', 'CM', ['CDM'], 82, 82),
  cSpec('tacchinardi', 'Alessio', 'Tacchinardi', 1975, 7, 23, 'Italy', 'real-club-45', 'CDM', ['CM'], 82, 84),
  cSpec('oneill-fabian', "Fabián", "O'Neill", 1973, 10, 14, 'Uruguay', 'real-club-45', 'CAM', ['CM'], 78, 79, true),
  cSpec('f-inzaghi', 'Filippo', 'Inzaghi', 1973, 8, 9, 'Italy', 'real-club-45', 'ST', [], 87, 88, false, 'Right', [{ id: 'finesse-shot', level: 'Base' }]),
  cSpec('trezeguet', 'David', 'Trezeguet', 1977, 10, 15, 'France', 'real-club-45', 'ST', [], 84, 89, true, 'Right', [{ id: 'power-header', level: 'Plus' }]),
  cSpec('kovacevic', 'Darko', 'Kovačević', 1973, 11, 18, 'Serbia', 'real-club-45', 'ST', [], 80, 81),

  // ================= ROMA (real-club-52) — 15 more + Totti + Batistuta = 17 (2 GKs) =================
  cSpec('antonioli', 'Francesco', 'Antonioli', 1969, 9, 14, 'Italy', 'real-club-52', 'GK', [], 81, 81),
  cSpec('lupatelli', 'Cristiano', 'Lupatelli', 1978, 6, 21, 'Italy', 'real-club-52', 'GK', [], 74, 79),
  cSpec('cafu', '', 'Cafu', 1970, 6, 7, 'Brazil', 'real-club-52', 'RB', ['RM'], 87, 87, false, 'Right', [{ id: 'relentless', level: 'Plus' }, { id: 'whipped-pass', level: 'Base' }]),
  cSpec('samuel', 'Walter', 'Samuel', 1978, 3, 23, 'Argentina', 'real-club-52', 'CB', [], 85, 89, true, 'Left', [{ id: 'anticipate', level: 'Plus' }]),
  cSpec('aldair', '', 'Aldair', 1965, 11, 30, 'Brazil', 'real-club-52', 'CB', [], 84, 84),
  cSpec('zago', 'Antônio Carlos', 'Zago', 1969, 5, 18, 'Brazil', 'real-club-52', 'CB', [], 82, 82),
  cSpec('zebina', 'Jonathan', 'Zebina', 1978, 7, 19, 'France', 'real-club-52', 'CB', ['RB'], 79, 83, true),
  cSpec('candela', 'Vincent', 'Candela', 1973, 10, 24, 'France', 'real-club-52', 'LB', ['LM'], 84, 85, false, 'Right'),
  cSpec('tommasi', 'Damiano', 'Tommasi', 1974, 5, 17, 'Italy', 'real-club-52', 'CM', ['CDM'], 83, 84),
  cSpec('emerson', '', 'Emerson', 1976, 4, 4, 'Brazil', 'real-club-52', 'CDM', ['CM'], 85, 88, true, 'Right', [{ id: 'intercept', level: 'Plus' }]),
  cSpec('nakata', 'Hidetoshi', 'Nakata', 1977, 1, 22, 'Japan', 'real-club-52', 'CAM', ['CM'], 83, 86),
  cSpec('c-zanetti', 'Cristiano', 'Zanetti', 1977, 4, 14, 'Italy', 'real-club-52', 'CDM', ['CM'], 80, 84),
  cSpec('assuncao', 'Marcos', 'Assunção', 1976, 7, 25, 'Brazil', 'real-club-52', 'CM', ['CDM'], 81, 83, false, 'Right', [{ id: 'dead-ball', level: 'Plus' }]),
  cSpec('montella', 'Vincenzo', 'Montella', 1974, 6, 18, 'Italy', 'real-club-52', 'ST', [], 86, 87, false, 'Left', [{ id: 'finesse-shot', level: 'Base' }]),
  cSpec('delvecchio', 'Marco', 'Delvecchio', 1973, 4, 7, 'Italy', 'real-club-52', 'ST', ['LW'], 82, 83, false, 'Left'),

  // ================= LAZIO (real-club-115841) — 16 more + Nesta = 17 (2 GKs) =================
  cSpec('peruzzi', 'Angelo', 'Peruzzi', 1970, 2, 16, 'Italy', 'real-club-115841', 'GK', [], 86, 86, true),
  cSpec('marchegiani', 'Luca', 'Marchegiani', 1966, 2, 22, 'Italy', 'real-club-115841', 'GK', [], 80, 80),
  cSpec('mihajlovic', 'Siniša', 'Mihajlović', 1969, 2, 20, 'Serbia', 'real-club-115841', 'CB', ['LB'], 85, 85, false, 'Left', [{ id: 'dead-ball', level: 'Plus' }]),
  cSpec('couto', 'Fernando', 'Couto', 1969, 8, 2, 'Portugal', 'real-club-115841', 'CB', [], 83, 83),
  cSpec('pancaro', 'Giuseppe', 'Pancaro', 1971, 8, 26, 'Italy', 'real-club-115841', 'RB', ['LB'], 81, 81),
  cSpec('favalli', 'Giuseppe', 'Favalli', 1972, 1, 8, 'Italy', 'real-club-115841', 'LB', ['CB'], 81, 81, false, 'Left'),
  cSpec('negro', 'Paolo', 'Negro', 1972, 4, 16, 'Italy', 'real-club-115841', 'CB', ['RB'], 81, 81),
  cSpec('simeone', 'Diego', 'Simeone', 1970, 4, 28, 'Argentina', 'real-club-115841', 'CDM', ['CM'], 84, 84),
  cSpec('veron', 'Juan Sebastián', 'Verón', 1975, 3, 9, 'Argentina', 'real-club-115841', 'CM', ['CAM'], 89, 90, false, 'Right', [{ id: 'incisive-pass', level: 'Plus' }, { id: 'long-ball-pass', level: 'Plus' }]),
  cSpec('nedved', 'Pavel', 'Nedvěd', 1972, 8, 30, 'Czech Republic', 'real-club-115841', 'LM', ['CAM', 'CM'], 88, 89, false, 'Right', [{ id: 'relentless', level: 'Plus' }, { id: 'power-shot', level: 'Base' }]),
  cSpec('stankovic', 'Dejan', 'Stanković', 1978, 9, 11, 'Serbia', 'real-club-115841', 'CM', ['CAM'], 82, 87),
  cSpec('lombardo', 'Attilio', 'Lombardo', 1966, 1, 6, 'Italy', 'real-club-115841', 'RM', ['RW'], 77, 77),
  cSpec('crespo', 'Hernán', 'Crespo', 1975, 7, 5, 'Argentina', 'real-club-115841', 'ST', [], 88, 90, true, 'Right', [{ id: 'finesse-shot', level: 'Plus' }]),
  cSpec('claudio-lopez', 'Claudio', 'López', 1974, 7, 17, 'Argentina', 'real-club-115841', 'ST', ['LW'], 86, 87, true, 'Left', [{ id: 'rapid', level: 'Plus' }]),
  cSpec('salas', 'Marcelo', 'Salas', 1974, 12, 24, 'Chile', 'real-club-115841', 'ST', [], 85, 86, false, 'Left'),
  cSpec('s-inzaghi', 'Simone', 'Inzaghi', 1976, 4, 5, 'Italy', 'real-club-115841', 'ST', [], 79, 82),

  // ================= AC MILAN (real-club-47) — 15 more + Maldini + Shevchenko = 17 (2 GKs) =================
  cSpec('abbiati', 'Christian', 'Abbiati', 1977, 7, 8, 'Italy', 'real-club-47', 'GK', [], 82, 86),
  cSpec('dida', '', 'Dida', 1973, 10, 7, 'Brazil', 'real-club-47', 'GK', [], 80, 86, true, 'Left'),
  cSpec('costacurta', 'Alessandro', 'Costacurta', 1966, 4, 24, 'Italy', 'real-club-47', 'CB', ['RB'], 83, 83),
  cSpec('roque-junior', '', 'Roque Júnior', 1976, 8, 31, 'Brazil', 'real-club-47', 'CB', [], 80, 84, true),
  cSpec('chamot', 'José', 'Chamot', 1969, 5, 17, 'Argentina', 'real-club-47', 'CB', ['LB'], 78, 78),
  cSpec('helveg', 'Thomas', 'Helveg', 1971, 6, 24, 'Denmark', 'real-club-47', 'RB', ['RM'], 80, 80),
  cSpec('sala', 'Luigi', 'Sala', 1974, 2, 21, 'Italy', 'real-club-47', 'CB', [], 77, 79),
  cSpec('serginho', '', 'Serginho', 1971, 6, 27, 'Brazil', 'real-club-47', 'LM', ['LB', 'LW'], 83, 83, false, 'Left', [{ id: 'rapid', level: 'Plus' }]),
  cSpec('albertini', 'Demetrio', 'Albertini', 1971, 8, 23, 'Italy', 'real-club-47', 'CM', ['CDM'], 86, 86, false, 'Right', [{ id: 'long-ball-pass', level: 'Plus' }]),
  cSpec('gattuso', 'Gennaro', 'Gattuso', 1978, 1, 9, 'Italy', 'real-club-47', 'CDM', ['CM'], 81, 87, false, 'Right', [{ id: 'bruiser', level: 'Plus' }]),
  cSpec('ambrosini', 'Massimo', 'Ambrosini', 1977, 5, 29, 'Italy', 'real-club-47', 'CM', ['CDM'], 81, 85),
  cSpec('boban', 'Zvonimir', 'Boban', 1968, 10, 8, 'Croatia', 'real-club-47', 'CAM', ['CM'], 84, 84),
  cSpec('leonardo', '', 'Leonardo', 1969, 9, 5, 'Brazil', 'real-club-47', 'CAM', ['LM'], 82, 82, false, 'Left'),
  cSpec('bierhoff', 'Oliver', 'Bierhoff', 1968, 5, 1, 'Germany', 'real-club-47', 'ST', [], 85, 85, false, 'Right', [{ id: 'power-header', level: 'Plus' }]),
  cSpec('jose-mari', 'José', 'Mari', 1978, 12, 10, 'Spain', 'real-club-47', 'ST', ['RW'], 78, 83),

  // ================= INTER (real-club-44) — 16 more + Ronaldo + Vieri = 18 (2 GKs) =================
  cSpec('frey', 'Sébastien', 'Frey', 1980, 3, 18, 'France', 'real-club-44', 'GK', [], 80, 88),
  cSpec('ballotta', 'Marco', 'Ballotta', 1964, 4, 3, 'Italy', 'real-club-44', 'GK', [], 74, 74),
  cSpec('j-zanetti', 'Javier', 'Zanetti', 1973, 8, 10, 'Argentina', 'real-club-44', 'RB', ['RM', 'CM'], 87, 88, false, 'Right', [{ id: 'relentless', level: 'Plus' }]),
  cSpec('cordoba', 'Iván', 'Córdoba', 1976, 8, 11, 'Colombia', 'real-club-44', 'CB', [], 84, 87),
  cSpec('blanc', 'Laurent', 'Blanc', 1965, 11, 19, 'France', 'real-club-44', 'CB', [], 85, 85),
  cSpec('simic', 'Dario', 'Šimić', 1975, 11, 12, 'Croatia', 'real-club-44', 'CB', ['RB'], 79, 82),
  cSpec('serena', 'Michele', 'Serena', 1970, 3, 10, 'Italy', 'real-club-44', 'LB', [], 77, 77, false, 'Left'),
  cSpec('ferrari-matteo', 'Matteo', 'Ferrari', 1979, 12, 5, 'Italy', 'real-club-44', 'CB', ['LB'], 75, 83),
  cSpec('di-biagio', 'Luigi', 'Di Biagio', 1971, 6, 3, 'Italy', 'real-club-44', 'CDM', ['CM'], 83, 83),
  cSpec('seedorf', 'Clarence', 'Seedorf', 1976, 4, 1, 'Netherlands', 'real-club-44', 'CM', ['CAM', 'LM'], 86, 89, false, 'Right', [{ id: 'power-shot', level: 'Plus' }]),
  cSpec('jugovic', 'Vladimir', 'Jugović', 1969, 8, 30, 'Serbia', 'real-club-44', 'CM', [], 80, 80),
  cSpec('cauet', 'Benoît', 'Cauet', 1969, 5, 2, 'France', 'real-club-44', 'CM', ['CDM'], 78, 78),
  cSpec('moriero', 'Francesco', 'Moriero', 1969, 3, 31, 'Italy', 'real-club-44', 'RM', ['RW'], 78, 78),
  cSpec('recoba', 'Álvaro', 'Recoba', 1976, 3, 17, 'Uruguay', 'real-club-44', 'CAM', ['ST', 'LW'], 85, 88, false, 'Left', [{ id: 'dead-ball', level: 'Plus' }]),
  cSpec('robbie-keane', 'Robbie', 'Keane', 1980, 7, 8, 'Republic of Ireland', 'real-club-44', 'ST', [], 78, 86, true),
  cSpec('hakan-sukur', 'Hakan', 'Şükür', 1971, 9, 1, 'Turkey', 'real-club-44', 'ST', [], 83, 83, true),

  // ================= PARMA (real-club-50) — 16 more + Buffon = 17 (2 GKs) =================
  cSpec('guardalben', 'Matteo', 'Guardalben', 1974, 6, 5, 'Italy', 'real-club-50', 'GK', [], 74, 77),
  cSpec('thuram', 'Lilian', 'Thuram', 1972, 1, 1, 'France', 'real-club-50', 'RB', ['CB'], 89, 89, false, 'Right', [{ id: 'anticipate', level: 'Plus' }]),
  cSpec('f-cannavaro', 'Fabio', 'Cannavaro', 1973, 9, 13, 'Italy', 'real-club-50', 'CB', [], 88, 90, false, 'Right', [{ id: 'anticipate', level: 'Plus' }, { id: 'power-header', level: 'Base' }]),
  cSpec('p-cannavaro', 'Paolo', 'Cannavaro', 1981, 6, 26, 'Italy', 'real-club-50', 'CB', [], 72, 82),
  cSpec('benarrivo', 'Antonio', 'Benarrivo', 1968, 8, 21, 'Italy', 'real-club-50', 'LB', ['RB'], 79, 79),
  cSpec('sartor', 'Luigi', 'Sartor', 1975, 1, 30, 'Italy', 'real-club-50', 'RB', ['CB'], 78, 80),
  cSpec('torrisi', 'Stefano', 'Torrisi', 1971, 5, 7, 'Italy', 'real-club-50', 'CB', [], 77, 77),
  cSpec('junior-parma', '', 'Júnior', 1973, 6, 20, 'Brazil', 'real-club-50', 'LB', ['LM'], 80, 82, true, 'Left'),
  cSpec('almeyda', 'Matías', 'Almeyda', 1973, 12, 21, 'Argentina', 'real-club-50', 'CDM', ['CM'], 82, 83, true),
  cSpec('lamouchi', 'Sabri', 'Lamouchi', 1971, 11, 9, 'France', 'real-club-50', 'CM', ['CDM'], 79, 79, true),
  cSpec('s-conceicao', 'Sérgio', 'Conceição', 1974, 11, 15, 'Portugal', 'real-club-50', 'RM', ['RW'], 83, 84, true),
  cSpec('micoud', 'Johan', 'Micoud', 1973, 7, 24, 'France', 'real-club-50', 'CAM', ['CM'], 83, 84, true),
  cSpec('fuser', 'Diego', 'Fuser', 1968, 11, 11, 'Italy', 'real-club-50', 'RM', ['CM'], 79, 79),
  cSpec('di-vaio', 'Marco', 'Di Vaio', 1976, 7, 15, 'Italy', 'real-club-50', 'ST', [], 81, 85),
  cSpec('milosevic', 'Savo', 'Milošević', 1973, 9, 2, 'Serbia', 'real-club-50', 'ST', [], 82, 83, true, 'Left'),
  cSpec('amoroso', 'Márcio', 'Amoroso', 1974, 7, 5, 'Brazil', 'real-club-50', 'ST', ['CAM'], 83, 84),

  // ================= REAL MADRID (real-club-243) — 16 more + Raúl + Figo = 18 (2 GKs) =================
  cSpec('casillas', 'Iker', 'Casillas', 1981, 5, 20, 'Spain', 'real-club-243', 'GK', [], 83, 92, false, 'Left', [{ id: 'far-reach', level: 'Plus' }]),
  cSpec('cesar-sanchez', 'César', 'Sánchez', 1971, 9, 2, 'Spain', 'real-club-243', 'GK', [], 78, 79, true),
  cSpec('salgado', 'Míchel', 'Salgado', 1975, 10, 22, 'Spain', 'real-club-243', 'RB', [], 83, 85),
  cSpec('hierro', 'Fernando', 'Hierro', 1968, 3, 23, 'Spain', 'real-club-243', 'CB', ['CDM'], 87, 87),
  cSpec('helguera', 'Iván', 'Helguera', 1975, 3, 28, 'Spain', 'real-club-243', 'CB', ['CDM'], 84, 86),
  cSpec('karanka', 'Aitor', 'Karanka', 1973, 9, 18, 'Spain', 'real-club-243', 'CB', [], 79, 80),
  cSpec('roberto-carlos', 'Roberto', 'Carlos', 1973, 4, 10, 'Brazil', 'real-club-243', 'LB', ['LM'], 90, 90, false, 'Left', [{ id: 'power-shot', level: 'Plus' }, { id: 'dead-ball', level: 'Plus' }]),
  cSpec('ivan-campo', 'Iván', 'Campo', 1974, 2, 21, 'Spain', 'real-club-243', 'CB', ['CDM'], 78, 80),
  cSpec('makelele', 'Claude', 'Makélélé', 1973, 2, 18, 'France', 'real-club-243', 'CDM', ['CM'], 86, 88, true, 'Right', [{ id: 'intercept', level: 'Plus' }]),
  cSpec('guti', '', 'Guti', 1976, 10, 31, 'Spain', 'real-club-243', 'CAM', ['CM'], 82, 86, false, 'Left', [{ id: 'incisive-pass', level: 'Base' }]),
  cSpec('mcmanaman', 'Steve', 'McManaman', 1972, 2, 11, 'England', 'real-club-243', 'RM', ['LM', 'CAM'], 83, 83),
  cSpec('flavio-conceicao', 'Flávio', 'Conceição', 1974, 6, 12, 'Brazil', 'real-club-243', 'CM', ['CDM'], 81, 83, true),
  cSpec('savio', '', 'Savio', 1974, 1, 9, 'Brazil', 'real-club-243', 'LW', ['LM'], 82, 83, false, 'Left'),
  cSpec('solari', 'Santiago', 'Solari', 1976, 10, 7, 'Argentina', 'real-club-243', 'LM', ['LW', 'CM'], 80, 84, true, 'Left'),
  cSpec('morientes', 'Fernando', 'Morientes', 1976, 4, 5, 'Spain', 'real-club-243', 'ST', [], 85, 87, false, 'Right', [{ id: 'power-header', level: 'Plus' }]),
  cSpec('munitis', 'Pedro', 'Munitis', 1975, 6, 19, 'Spain', 'real-club-243', 'LW', ['ST'], 79, 81, true),

  // ================= FC BARCELONA (real-club-241) — 17 more + Rivaldo = 18 (2 GKs) =================
  cSpec('dutruel', 'Richard', 'Dutruel', 1972, 12, 24, 'France', 'real-club-241', 'GK', [], 79, 80, true),
  cSpec('arnau', 'Francesc', 'Arnau', 1975, 3, 23, 'Spain', 'real-club-241', 'GK', [], 75, 78),
  cSpec('reiziger', 'Michael', 'Reiziger', 1973, 5, 3, 'Netherlands', 'real-club-241', 'RB', ['CB'], 80, 81),
  cSpec('frank-de-boer', 'Frank', 'de Boer', 1970, 5, 15, 'Netherlands', 'real-club-241', 'CB', ['LB'], 85, 85, false, 'Left'),
  cSpec('abelardo', 'Abelardo', 'Fernández', 1970, 4, 19, 'Spain', 'real-club-241', 'CB', [], 81, 81),
  cSpec('puyol', 'Carles', 'Puyol', 1978, 4, 13, 'Spain', 'real-club-241', 'RB', ['CB'], 81, 90, false, 'Right', [{ id: 'anticipate', level: 'Plus' }]),
  cSpec('sergi-barjuan', 'Sergi', 'Barjuán', 1971, 12, 28, 'Spain', 'real-club-241', 'LB', [], 82, 82, false, 'Left'),
  cSpec('gabri', 'Gabri', 'García', 1979, 2, 10, 'Spain', 'real-club-241', 'CM', ['RB'], 77, 83),
  cSpec('guardiola', 'Pep', 'Guardiola', 1971, 1, 18, 'Spain', 'real-club-241', 'CDM', ['CM'], 86, 86, false, 'Right', [{ id: 'tiki-taka', level: 'Plus' }]),
  cSpec('xavi', 'Xavi', 'Hernández', 1980, 1, 25, 'Spain', 'real-club-241', 'CM', ['CDM'], 80, 91, false, 'Right', [{ id: 'tiki-taka', level: 'Plus' }]),
  cSpec('luis-enrique', 'Luis', 'Enrique', 1970, 5, 8, 'Spain', 'real-club-241', 'CM', ['CAM', 'RW'], 86, 86),
  cSpec('cocu', 'Phillip', 'Cocu', 1970, 10, 29, 'Netherlands', 'real-club-241', 'CM', ['CDM', 'CB'], 85, 85, false, 'Left'),
  cSpec('petit', 'Emmanuel', 'Petit', 1970, 9, 22, 'France', 'real-club-241', 'CDM', ['CM'], 84, 84, true, 'Left'),
  cSpec('de-la-pena', 'Iván', 'de la Peña', 1976, 5, 6, 'Spain', 'real-club-241', 'CAM', ['CM'], 80, 83, true),
  cSpec('overmars', 'Marc', 'Overmars', 1973, 3, 29, 'Netherlands', 'real-club-241', 'LW', ['LM'], 86, 86, true, 'Right', [{ id: 'rapid', level: 'Plus' }]),
  cSpec('kluivert', 'Patrick', 'Kluivert', 1976, 7, 1, 'Netherlands', 'real-club-241', 'ST', [], 87, 89),
  cSpec('alfonso-perez', 'Alfonso', 'Pérez', 1972, 9, 26, 'Spain', 'real-club-241', 'ST', [], 81, 81, true),

  // ================= MANCHESTER UNITED (real-club-11) — 17 more + Beckham = 18 (2 GKs) =================
  cSpec('barthez', 'Fabien', 'Barthez', 1971, 6, 28, 'France', 'real-club-11', 'GK', [], 86, 87, true),
  cSpec('van-der-gouw', 'Raimond', 'van der Gouw', 1963, 3, 24, 'Netherlands', 'real-club-11', 'GK', [], 75, 75),
  cSpec('g-neville', 'Gary', 'Neville', 1975, 2, 18, 'England', 'real-club-11', 'RB', [], 83, 85),
  cSpec('stam', 'Jaap', 'Stam', 1972, 7, 17, 'Netherlands', 'real-club-11', 'CB', [], 89, 89, false, 'Right', [{ id: 'bruiser', level: 'Plus' }]),
  cSpec('johnsen', 'Ronny', 'Johnsen', 1969, 6, 10, 'Norway', 'real-club-11', 'CB', ['CDM'], 80, 80),
  cSpec('wes-brown', 'Wes', 'Brown', 1979, 10, 13, 'England', 'real-club-11', 'CB', ['RB'], 77, 84),
  cSpec('irwin', 'Denis', 'Irwin', 1965, 10, 31, 'Republic of Ireland', 'real-club-11', 'LB', ['RB'], 81, 81),
  cSpec('silvestre', 'Mikaël', 'Silvestre', 1977, 8, 9, 'France', 'real-club-11', 'LB', ['CB'], 79, 83, false, 'Left'),
  cSpec('p-neville', 'Phil', 'Neville', 1977, 1, 21, 'England', 'real-club-11', 'LB', ['RB', 'CDM'], 78, 81),
  cSpec('roy-keane', 'Roy', 'Keane', 1971, 8, 10, 'Republic of Ireland', 'real-club-11', 'CDM', ['CM'], 89, 89, false, 'Right', [{ id: 'bruiser', level: 'Plus' }, { id: 'relentless', level: 'Plus' }]),
  cSpec('scholes', 'Paul', 'Scholes', 1974, 11, 16, 'England', 'real-club-11', 'CM', ['CAM'], 87, 89, false, 'Right', [{ id: 'power-shot', level: 'Plus' }, { id: 'incisive-pass', level: 'Plus' }]),
  cSpec('giggs', 'Ryan', 'Giggs', 1973, 11, 29, 'Wales', 'real-club-11', 'LM', ['LW'], 88, 88, false, 'Left', [{ id: 'rapid', level: 'Plus' }]),
  cSpec('butt', 'Nicky', 'Butt', 1975, 1, 21, 'England', 'real-club-11', 'CDM', ['CM'], 80, 82),
  cSpec('andy-cole', 'Andy', 'Cole', 1971, 10, 15, 'England', 'real-club-11', 'ST', [], 85, 85),
  cSpec('yorke', 'Dwight', 'Yorke', 1971, 11, 3, 'Trinidad and Tobago', 'real-club-11', 'ST', [], 84, 84),
  cSpec('sheringham', 'Teddy', 'Sheringham', 1966, 4, 2, 'England', 'real-club-11', 'ST', ['CAM'], 83, 83),
  cSpec('solskjaer', 'Ole Gunnar', 'Solskjær', 1973, 2, 26, 'Norway', 'real-club-11', 'ST', ['RW'], 82, 83),

  // ================= ARSENAL (real-club-1) — 17 more + Henry = 18 (2 GKs) =================
  cSpec('seaman', 'David', 'Seaman', 1963, 9, 19, 'England', 'real-club-1', 'GK', [], 85, 85),
  cSpec('manninger', 'Alex', 'Manninger', 1977, 6, 4, 'Austria', 'real-club-1', 'GK', [], 76, 81),
  cSpec('dixon', 'Lee', 'Dixon', 1964, 3, 17, 'England', 'real-club-1', 'RB', [], 80, 80),
  cSpec('tony-adams', 'Tony', 'Adams', 1966, 10, 10, 'England', 'real-club-1', 'CB', [], 85, 85),
  cSpec('keown', 'Martin', 'Keown', 1966, 7, 24, 'England', 'real-club-1', 'CB', [], 82, 82),
  cSpec('ashley-cole', 'Ashley', 'Cole', 1980, 12, 20, 'England', 'real-club-1', 'LB', [], 77, 88, false, 'Left'),
  cSpec('sylvinho', '', 'Sylvinho', 1974, 4, 12, 'Brazil', 'real-club-1', 'LB', [], 80, 82, false, 'Left'),
  cSpec('luzhny', 'Oleh', 'Luzhny', 1968, 8, 5, 'Ukraine', 'real-club-1', 'RB', ['CB'], 77, 77),
  cSpec('grimandi', 'Gilles', 'Grimandi', 1970, 11, 11, 'France', 'real-club-1', 'CDM', ['CB'], 78, 78),
  cSpec('vieira', 'Patrick', 'Vieira', 1976, 6, 23, 'France', 'real-club-1', 'CDM', ['CM'], 89, 91, false, 'Right', [{ id: 'intercept', level: 'Plus' }, { id: 'relentless', level: 'Plus' }]),
  cSpec('parlour', 'Ray', 'Parlour', 1973, 3, 7, 'England', 'real-club-1', 'CM', ['RM'], 81, 82),
  cSpec('ljungberg', 'Fredrik', 'Ljungberg', 1977, 4, 16, 'Sweden', 'real-club-1', 'RM', ['LM', 'CAM'], 82, 86),
  cSpec('pires', 'Robert', 'Pirès', 1973, 10, 29, 'France', 'real-club-1', 'LM', ['LW', 'CAM'], 85, 87, true, 'Right', [{ id: 'finesse-shot', level: 'Plus' }]),
  cSpec('lauren', '', 'Lauren', 1977, 1, 19, 'Cameroon', 'real-club-1', 'RB', ['RM'], 79, 83, true),
  cSpec('bergkamp', 'Dennis', 'Bergkamp', 1969, 5, 10, 'Netherlands', 'real-club-1', 'CAM', ['ST'], 88, 88, false, 'Right', [{ id: 'first-touch', level: 'Plus' }, { id: 'incisive-pass', level: 'Plus' }]),
  cSpec('kanu', '', 'Kanu', 1976, 8, 1, 'Nigeria', 'real-club-1', 'ST', [], 82, 84),
  cSpec('wiltord', 'Sylvain', 'Wiltord', 1974, 5, 10, 'France', 'real-club-1', 'ST', ['RW'], 83, 85, true),

  // ================= LIVERPOOL (real-club-9) — 16 more + Owen = 17 (2 GKs) =================
  cSpec('westerveld', 'Sander', 'Westerveld', 1974, 10, 23, 'Netherlands', 'real-club-9', 'GK', [], 81, 83),
  cSpec('arphexad', 'Pegguy', 'Arphexad', 1973, 5, 18, 'France', 'real-club-9', 'GK', [], 74, 75),
  cSpec('babbel', 'Markus', 'Babbel', 1972, 9, 8, 'Germany', 'real-club-9', 'RB', ['CB'], 82, 82, true),
  cSpec('hyypia', 'Sami', 'Hyypiä', 1973, 10, 7, 'Finland', 'real-club-9', 'CB', [], 85, 87),
  cSpec('henchoz', 'Stéphane', 'Henchoz', 1974, 9, 7, 'Switzerland', 'real-club-9', 'CB', [], 81, 82),
  cSpec('carragher', 'Jamie', 'Carragher', 1978, 1, 28, 'England', 'real-club-9', 'LB', ['CB', 'RB'], 80, 86),
  cSpec('ziege', 'Christian', 'Ziege', 1972, 2, 1, 'Germany', 'real-club-9', 'LB', ['LM'], 81, 81, true, 'Left'),
  cSpec('gerrard', 'Steven', 'Gerrard', 1980, 5, 30, 'England', 'real-club-9', 'CM', ['CDM', 'RM'], 81, 91, false, 'Right', [{ id: 'power-shot', level: 'Plus' }]),
  cSpec('hamann', 'Dietmar', 'Hamann', 1973, 8, 27, 'Germany', 'real-club-9', 'CDM', ['CM'], 82, 83),
  cSpec('mcallister', 'Gary', 'McAllister', 1964, 12, 25, 'Scotland', 'real-club-9', 'CM', [], 80, 80, true),
  cSpec('danny-murphy', 'Danny', 'Murphy', 1977, 3, 18, 'England', 'real-club-9', 'CM', ['RM'], 78, 82),
  cSpec('smicer', 'Vladimír', 'Šmicer', 1973, 5, 24, 'Czech Republic', 'real-club-9', 'RM', ['CAM'], 80, 81),
  cSpec('berger', 'Patrik', 'Berger', 1973, 11, 10, 'Czech Republic', 'real-club-9', 'LM', ['CAM'], 81, 81, false, 'Left'),
  cSpec('barmby', 'Nick', 'Barmby', 1974, 2, 11, 'England', 'real-club-9', 'LM', ['CAM'], 79, 80, true),
  cSpec('fowler', 'Robbie', 'Fowler', 1975, 4, 9, 'England', 'real-club-9', 'ST', [], 84, 85, false, 'Left'),
  cSpec('heskey', 'Emile', 'Heskey', 1978, 1, 11, 'England', 'real-club-9', 'ST', [], 81, 84),

  // ================= FC BAYERN MÜNCHEN (real-club-21) — 17 more + Kahn = 18 (2 GKs) =================
  cSpec('dreher', 'Bernd', 'Dreher', 1966, 11, 2, 'Germany', 'real-club-21', 'GK', [], 74, 74),
  cSpec('sagnol', 'Willy', 'Sagnol', 1977, 3, 18, 'France', 'real-club-21', 'RB', [], 82, 86, true),
  cSpec('p-andersson', 'Patrik', 'Andersson', 1971, 8, 18, 'Sweden', 'real-club-21', 'CB', [], 83, 83),
  cSpec('kuffour', 'Samuel', 'Kuffour', 1976, 9, 3, 'Ghana', 'real-club-21', 'CB', [], 83, 85),
  cSpec('linke', 'Thomas', 'Linke', 1969, 12, 26, 'Germany', 'real-club-21', 'CB', [], 81, 81),
  cSpec('lizarazu', 'Bixente', 'Lizarazu', 1969, 12, 9, 'France', 'real-club-21', 'LB', [], 86, 86, false, 'Left'),
  cSpec('effenberg', 'Stefan', 'Effenberg', 1968, 8, 2, 'Germany', 'real-club-21', 'CM', ['CDM'], 87, 87, false, 'Right', [{ id: 'incisive-pass', level: 'Plus' }]),
  cSpec('jeremies', 'Jens', 'Jeremies', 1974, 3, 5, 'Germany', 'real-club-21', 'CDM', ['CM'], 82, 83),
  cSpec('scholl', 'Mehmet', 'Scholl', 1970, 10, 16, 'Germany', 'real-club-21', 'CAM', ['LM'], 86, 86, false, 'Right', [{ id: 'dead-ball', level: 'Plus' }]),
  cSpec('salihamidzic', 'Hasan', 'Salihamidžić', 1977, 1, 1, 'Bosnia and Herzegovina', 'real-club-21', 'RM', ['RB', 'LM'], 82, 85),
  cSpec('hargreaves', 'Owen', 'Hargreaves', 1981, 1, 20, 'England', 'real-club-21', 'CDM', ['CM', 'RB'], 76, 85),
  cSpec('sforza', 'Ciriaco', 'Sforza', 1970, 3, 2, 'Switzerland', 'real-club-21', 'CM', ['CDM'], 80, 80, true),
  cSpec('fink', 'Thorsten', 'Fink', 1967, 10, 29, 'Germany', 'real-club-21', 'CDM', [], 77, 77),
  cSpec('elber', '', 'Élber', 1972, 7, 23, 'Brazil', 'real-club-21', 'ST', [], 87, 87, false, 'Right', [{ id: 'finesse-shot', level: 'Plus' }]),
  cSpec('jancker', 'Carsten', 'Jancker', 1974, 8, 28, 'Germany', 'real-club-21', 'ST', [], 81, 82),
  cSpec('santa-cruz', 'Roque', 'Santa Cruz', 1981, 8, 16, 'Paraguay', 'real-club-21', 'ST', [], 77, 86),
  cSpec('paulo-sergio', 'Paulo', 'Sérgio', 1969, 6, 2, 'Brazil', 'real-club-21', 'RW', ['ST'], 82, 82),

  // ================= KEY STARS & SUMMER 2000 TRANSFERS ACROSS EUROPE =================
  // Fiorentina (real-club-110374)
  cSpec('toldo', 'Francesco', 'Toldo', 1971, 12, 2, 'Italy', 'real-club-110374', 'GK', [], 87, 88),
  cSpec('chiesa-enrico', 'Enrico', 'Chiesa', 1970, 12, 29, 'Italy', 'real-club-110374', 'ST', [], 85, 85),
  cSpec('nuno-gomes', 'Nuno', 'Gomes', 1976, 7, 5, 'Portugal', 'real-club-110374', 'ST', [], 83, 86, true),
  cSpec('di-livio', 'Angelo', 'Di Livio', 1966, 7, 26, 'Italy', 'real-club-110374', 'RM', ['CM'], 80, 80),
  cSpec('mijatovic', 'Predrag', 'Mijatović', 1969, 1, 19, 'Montenegro', 'real-club-110374', 'ST', ['CAM'], 82, 82),
  // Valencia (real-club-461)
  cSpec('canizares', 'Santiago', 'Cañizares', 1969, 12, 18, 'Spain', 'real-club-461', 'GK', [], 87, 87),
  cSpec('ayala', 'Roberto', 'Ayala', 1973, 4, 14, 'Argentina', 'real-club-461', 'CB', [], 86, 88, true),
  cSpec('pellegrino', 'Mauricio', 'Pellegrino', 1971, 10, 5, 'Argentina', 'real-club-461', 'CB', [], 82, 82),
  cSpec('mendieta', 'Gaizka', 'Mendieta', 1974, 3, 27, 'Spain', 'real-club-461', 'CM', ['RM', 'CAM'], 88, 89),
  cSpec('baraja', 'Rubén', 'Baraja', 1975, 7, 11, 'Spain', 'real-club-461', 'CM', ['CDM'], 82, 85, true),
  cSpec('kily-gonzalez', 'Kily', 'González', 1974, 8, 4, 'Argentina', 'real-club-461', 'LM', ['LW'], 84, 85, false, 'Left'),
  cSpec('carew', 'John', 'Carew', 1979, 9, 5, 'Norway', 'real-club-461', 'ST', [], 80, 85, true),
  // Deportivo La Coruña (real-club-242)
  cSpec('molina', 'José Francisco', 'Molina', 1970, 8, 8, 'Spain', 'real-club-242', 'GK', [], 82, 82, true),
  cSpec('mauro-silva', 'Mauro', 'Silva', 1968, 1, 12, 'Brazil', 'real-club-242', 'CDM', [], 85, 85),
  cSpec('fran', '', 'Fran', 1969, 7, 14, 'Spain', 'real-club-242', 'LM', ['CM'], 82, 82, false, 'Left'),
  cSpec('valeron', 'Juan Carlos', 'Valerón', 1975, 6, 17, 'Spain', 'real-club-242', 'CAM', ['CM'], 84, 87, true),
  cSpec('tristan', 'Diego', 'Tristán', 1976, 1, 5, 'Spain', 'real-club-242', 'ST', [], 83, 86, true),
  cSpec('makaay', 'Roy', 'Makaay', 1975, 3, 9, 'Netherlands', 'real-club-242', 'ST', [], 85, 87),
  // Chelsea (real-club-5)
  cSpec('de-goey', 'Ed', 'de Goey', 1966, 12, 20, 'Netherlands', 'real-club-5', 'GK', [], 81, 81),
  cSpec('desailly', 'Marcel', 'Desailly', 1968, 9, 7, 'France', 'real-club-5', 'CB', ['CDM'], 86, 86),
  cSpec('leboeuf', 'Frank', 'Leboeuf', 1968, 1, 22, 'France', 'real-club-5', 'CB', [], 82, 82),
  cSpec('wise', 'Dennis', 'Wise', 1966, 12, 16, 'England', 'real-club-5', 'CM', [], 80, 80),
  cSpec('zola', 'Gianfranco', 'Zola', 1966, 7, 5, 'Italy', 'real-club-5', 'CAM', ['ST'], 86, 86),
  cSpec('hasselbaink', 'Jimmy Floyd', 'Hasselbaink', 1972, 3, 27, 'Netherlands', 'real-club-5', 'ST', [], 85, 85, true),
  cSpec('gudjohnsen', 'Eiður', 'Guðjohnsen', 1978, 9, 15, 'Iceland', 'real-club-5', 'ST', ['CAM'], 78, 84, true),
  // Leeds United (real-club-8)
  cSpec('martyn', 'Nigel', 'Martyn', 1966, 8, 11, 'England', 'real-club-8', 'GK', [], 82, 82),
  cSpec('woodgate', 'Jonathan', 'Woodgate', 1980, 1, 22, 'England', 'real-club-8', 'CB', [], 80, 87),
  cSpec('bowyer', 'Lee', 'Bowyer', 1977, 1, 3, 'England', 'real-club-8', 'CM', [], 81, 84),
  cSpec('kewell', 'Harry', 'Kewell', 1978, 9, 22, 'Australia', 'real-club-8', 'LW', ['LM'], 83, 88, false, 'Left'),
  cSpec('viduka', 'Mark', 'Viduka', 1975, 10, 9, 'Australia', 'real-club-8', 'ST', [], 83, 85, true),
  cSpec('alan-smith', 'Alan', 'Smith', 1980, 10, 28, 'England', 'real-club-8', 'ST', [], 78, 85),
  // Bayer Leverkusen (real-club-32) & Dortmund (real-club-22)
  cSpec('nowotny', 'Jens', 'Nowotny', 1974, 1, 11, 'Germany', 'real-club-32', 'CB', [], 84, 85),
  cSpec('ze-roberto', 'Zé', 'Roberto', 1974, 7, 6, 'Brazil', 'real-club-32', 'LM', ['CM'], 84, 86, false, 'Left'),
  cSpec('ballack', 'Michael', 'Ballack', 1976, 9, 26, 'Germany', 'real-club-32', 'CM', ['CAM'], 84, 89),
  cSpec('kirsten', 'Ulf', 'Kirsten', 1965, 12, 4, 'Germany', 'real-club-32', 'ST', [], 83, 83),
  cSpec('lehmann', 'Jens', 'Lehmann', 1969, 11, 10, 'Germany', 'real-club-22', 'GK', [], 84, 84),
  cSpec('worns', 'Christian', 'Wörns', 1972, 5, 10, 'Germany', 'real-club-22', 'CB', [], 82, 82),
  cSpec('ricken', 'Lars', 'Ricken', 1976, 7, 10, 'Germany', 'real-club-22', 'CAM', ['CM'], 80, 83),
  // Ligue 1 (PSG, Lyon, Monaco)
  cSpec('letizi', 'Lionel', 'Letizi', 1973, 5, 28, 'France', 'real-club-73', 'GK', [], 80, 82, true),
  cSpec('okocha', 'Jay-Jay', 'Okocha', 1973, 8, 14, 'Nigeria', 'real-club-73', 'CAM', ['RM'], 84, 85),
  cSpec('laurent-robert', 'Laurent', 'Robert', 1975, 5, 21, 'France', 'real-club-73', 'LM', ['LW'], 82, 84, false, 'Left'),
  cSpec('anelka', 'Nicolas', 'Anelka', 1979, 3, 14, 'France', 'real-club-73', 'ST', [], 84, 89, true),
  cSpec('coupet', 'Grégory', 'Coupet', 1972, 12, 31, 'France', 'real-club-66', 'GK', [], 82, 84),
  cSpec('sonny-anderson', 'Sonny', 'Anderson', 1970, 9, 19, 'Brazil', 'real-club-66', 'ST', [], 85, 85),
  cSpec('gallardo', 'Marcelo', 'Gallardo', 1976, 1, 18, 'Argentina', 'real-club-69', 'CAM', ['CM'], 83, 85),
  cSpec('giuly', 'Ludovic', 'Giuly', 1976, 7, 10, 'France', 'real-club-69', 'RM', ['RW'], 81, 85),
  cSpec('marco-simone', 'Marco', 'Simone', 1969, 1, 7, 'Italy', 'real-club-69', 'ST', [], 82, 82),
  // Eredivisie / Portugal / Turkey / Scotland
  cSpec('chivu', 'Cristian', 'Chivu', 1980, 10, 26, 'Romania', 'tm-club-610', 'CB', ['LB'], 79, 87, false, 'Left'),
  cSpec('van-der-vaart', 'Rafael', 'van der Vaart', 1983, 2, 11, 'Netherlands', 'tm-club-610', 'CAM', ['CM'], 75, 88, false, 'Left'),
  cSpec('van-nistelrooy', 'Ruud', 'van Nistelrooy', 1976, 7, 1, 'Netherlands', 'tm-club-383', 'ST', [], 86, 90),
  cSpec('van-bommel', 'Mark', 'van Bommel', 1977, 4, 22, 'Netherlands', 'tm-club-383', 'CM', ['CDM'], 82, 86),
  cSpec('kezman', 'Mateja', 'Kežman', 1979, 4, 12, 'Serbia', 'tm-club-383', 'ST', [], 79, 85, true),
  cSpec('vitor-baia', 'Vítor', 'Baía', 1969, 10, 15, 'Portugal', 'real-club-236', 'GK', [], 83, 83),
  cSpec('jorge-costa', 'Jorge', 'Costa', 1971, 10, 14, 'Portugal', 'real-club-236', 'CB', [], 82, 82),
  cSpec('deco', '', 'Deco', 1977, 8, 27, 'Portugal', 'real-club-236', 'CAM', ['CM'], 81, 88),
  cSpec('p-schmeichel', 'Peter', 'Schmeichel', 1963, 11, 18, 'Denmark', 'real-club-237', 'GK', [], 85, 85),
  cSpec('taffarel', 'Cláudio', 'Taffarel', 1966, 5, 8, 'Brazil', 'real-club-325', 'GK', [], 82, 82),
  cSpec('hagi', 'Gheorghe', 'Hagi', 1965, 2, 5, 'Romania', 'real-club-325', 'CAM', [], 84, 84, false, 'Left'),
  cSpec('emre-belozoglu', 'Emre', 'Belözoğlu', 1980, 9, 7, 'Turkey', 'real-club-325', 'CM', ['CAM'], 78, 86, false, 'Left'),
  cSpec('jardel', 'Mário', 'Jardel', 1973, 9, 18, 'Brazil', 'real-club-325', 'ST', [], 85, 85, true),
  cSpec('larsson', 'Henrik', 'Larsson', 1971, 9, 20, 'Sweden', 'real-club-78', 'ST', [], 86, 86),
  cSpec('van-bronckhorst', 'Giovanni', 'van Bronckhorst', 1975, 2, 5, 'Netherlands', 'real-club-86', 'CM', ['LB'], 82, 85, false, 'Left'),
  // Verified anti-anachronism & Summer 2000 players from Dossier §4.1
  cSpec('fiore', 'Stefano', 'Fiore', 1975, 4, 17, 'Italy', 'real-club-55', 'CAM', ['CM', 'RM'], 83, 86),
  cSpec('giannichedda', 'Giuliano', 'Giannichedda', 1974, 9, 21, 'Italy', 'real-club-55', 'CDM', ['CM'], 79, 82),
  cSpec('celades', 'Albert', 'Celades', 1975, 9, 29, 'Spain', 'real-club-243', 'CDM', ['CM'], 78, 82, true),
  cSpec('colonnese', 'Francesco', 'Colonnese', 1971, 8, 10, 'Italy', 'real-club-115841', 'CB', ['RB'], 77, 77, true),
  cSpec('baronio', 'Roberto', 'Baronio', 1977, 12, 11, 'Italy', 'real-club-115841', 'CM', ['CDM'], 77, 83, true),
  // Free Agent on July 1, 2000 (left Inter 30 Jun 2000 before joining Brescia in Sept 2000)
  cSpec('roberto-baggio', 'Roberto', 'Baggio', 1967, 2, 18, 'Italy', FREE_AGENT_CLUB_ID, 'CAM', ['ST'], 86, 86, false, 'Right', [{ id: 'finesse-shot', level: 'Plus' }, { id: 'dead-ball', level: 'Plus' }]),
];

const ALL_2000_01_SPECS: readonly Historical2000Spec[] = [
  ...FEATURED_STARS_2000_01,
  ...COMPACT_SQUAD_SPECS_2000_01,
];

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deriveAttributesFromOvr(
  pos: Position,
  ovr: number
): {
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  physical: number;
} {
  const clamp = (v: number) => Math.max(30, Math.min(95, Math.round(v)));
  if (pos === 'GK') {
    return {
      pace: clamp(ovr - 28),
      shooting: clamp(ovr - 12),
      passing: clamp(ovr - 10),
      dribbling: clamp(ovr - 2),
      defending: clamp(ovr),
      physical: clamp(ovr),
    };
  }
  if (pos === 'CB') {
    return {
      pace: clamp(ovr - 8),
      shooting: clamp(ovr - 26),
      passing: clamp(ovr - 10),
      dribbling: clamp(ovr - 12),
      defending: clamp(ovr + 3),
      physical: clamp(ovr + 2),
    };
  }
  if (pos === 'LB' || pos === 'RB') {
    return {
      pace: clamp(ovr + 1),
      shooting: clamp(ovr - 18),
      passing: clamp(ovr - 4),
      dribbling: clamp(ovr - 4),
      defending: clamp(ovr - 1),
      physical: clamp(ovr - 4),
    };
  }
  if (pos === 'CDM') {
    return {
      pace: clamp(ovr - 7),
      shooting: clamp(ovr - 12),
      passing: clamp(ovr - 1),
      dribbling: clamp(ovr - 4),
      defending: clamp(ovr + 1),
      physical: clamp(ovr + 1),
    };
  }
  if (pos === 'CM') {
    return {
      pace: clamp(ovr - 5),
      shooting: clamp(ovr - 6),
      passing: clamp(ovr + 2),
      dribbling: clamp(ovr),
      defending: clamp(ovr - 10),
      physical: clamp(ovr - 6),
    };
  }
  if (pos === 'CAM') {
    return {
      pace: clamp(ovr - 4),
      shooting: clamp(ovr - 2),
      passing: clamp(ovr + 3),
      dribbling: clamp(ovr + 3),
      defending: clamp(ovr - 34),
      physical: clamp(ovr - 14),
    };
  }
  if (pos === 'LM' || pos === 'RM' || pos === 'LW' || pos === 'RW') {
    return {
      pace: clamp(ovr + 4),
      shooting: clamp(ovr - 5),
      passing: clamp(ovr - 2),
      dribbling: clamp(ovr + 3),
      defending: clamp(ovr - 32),
      physical: clamp(ovr - 14),
    };
  }
  return {
    pace: clamp(ovr + 1),
    shooting: clamp(ovr + 3),
    passing: clamp(ovr - 10),
    dribbling: clamp(ovr - 2),
    defending: clamp(ovr - 42),
    physical: clamp(ovr - 4),
  };
}

function buildHistorical2000Player(
  spec: Historical2000Spec,
  leaguePrestige: number
): Player {
  const id = `hist-00-${spec.slug}`;
  const age = computeAgeOnJuly1_2000(spec.birthYear, spec.birthMonth, spec.birthDay);
  const clampedPot =
    age >= 30
      ? spec.baselineOvr
      : age === 29
        ? Math.max(spec.baselineOvr, Math.min(spec.potential, spec.baselineOvr + 1))
        : Math.max(spec.baselineOvr, spec.potential);
  const attributes = spec.attributes
    ? { ...spec.attributes }
    : deriveAttributesFromOvr(spec.primaryPosition, spec.baselineOvr);
  const posGroup = getPositionGroup(spec.primaryPosition);
  const h = hashStr(id);
  const heightCm =
    spec.heightCm ?? (spec.primaryPosition === 'GK' ? 189 : spec.primaryPosition === 'CB' ? 185 : 179);
  const weightKg = spec.weightKg ?? (spec.primaryPosition === 'GK' ? 84 : 76);
  const contractYearsLeft =
    spec.clubId === FREE_AGENT_CLUB_ID ? 0 : (spec.contractYearsLeft ?? (spec.summer2000Signing ? 4 : 3));
  const wageWeekly =
    spec.wageWeekly ??
    (spec.clubId === FREE_AGENT_CLUB_ID
      ? 40_000
      : Math.max(8_000, Math.round(Math.pow(Math.max(1, spec.baselineOvr - 58), 2.1) * 140)));

  const player: Player = {
    id,
    firstName: spec.firstName,
    lastName: spec.lastName,
    age,
    nationality: spec.nationality,
    heightCm,
    weightKg,
    preferredFoot: spec.preferredFoot ?? 'Right',
    weakFoot: spec.weakFoot ?? 3,
    skillMoves: spec.skillMoves ?? (spec.primaryPosition === 'GK' ? 1 : 3),
    bodyType: heightCm >= 187 ? 'Stocky' : heightCm <= 176 ? 'Lean' : 'Average',
    accelerate:
      attributes.pace >= 85 && heightCm <= 179
        ? 'Explosive'
        : heightCm >= 186 && attributes.physical >= 78
          ? 'Lengthy'
          : 'Controlled',
    baselineOvr: spec.baselineOvr,
    dynamicOvrMod: 0,
    potential: clampedPot,
    growthProfile: age <= 22 ? 'Explosive Start' : 'Consistent Performer',
    growthProgress: 0,
    recentRatings: [],
    recentMinutes: [],
    primaryPosition: spec.primaryPosition,
    secondaryPositions: [...spec.secondaryPositions],
    preferredRoles: ROLE_OPTIONS_BY_GROUP[posGroup].slice(0, 3).map((role, idx) => ({
      role,
      affinity: idx === 0 ? 'Role++' : 'Role+',
    })),
    attributes,
    igs: Math.round(
      (attributes.pace +
        attributes.shooting +
        attributes.passing +
        attributes.dribbling +
        attributes.defending +
        attributes.physical) *
        4.7
    ),
    playStyles: (spec.playStyles ?? []).map((ps) => ({ id: ps.id, level: ps.level })),
    personality: 'Ultimate Professional',
    temper: 'Normal',
    morale: 78,
    fitness: 100,
    sharpness: 85,
    injuredWeeks: 0,
    injuredDays: 0,
    yellowCardsSeason: 0,
    suspendedMatches: 0,
    clubId: spec.clubId,
    wageWeekly,
    contractYearsLeft,
    releaseClause: null,
    squadRolePromised: spec.baselineOvr >= 85 ? 'Crucial' : spec.baselineOvr >= 80 ? 'Important' : 'Rotation',
    xtv: 0,
    birthDay: spec.birthDay,
    birthMonth: spec.birthMonth,
    dob: `${spec.birthYear}-${String(spec.birthMonth).padStart(2, '0')}-${String(spec.birthDay).padStart(2, '0')}`,
    spawnType: 'REAL',
    originPlayerId: null,
    formEma: 7.0,
    bookValue: 0,
    annualAmortization: 0,
    joinedDate: spec.summer2000Signing ? '2000-07-01' : `${1999 - (h % 2)}-07-01`,
    isHomegrown: age <= 21 && !spec.summer2000Signing,
    loyaltyToClub: spec.summer2000Signing ? 60 : 78,
    isMinimumFallback: false,
    historicalCertifiedSeason: '00',
    seasonStats: {
      appearances: 0,
      starts: 0,
      minutes: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
      avgRating: 0,
    },
  };

  player.xtv = calculateXTV(player, leaguePrestige);
  if (spec.clubId !== FREE_AGENT_CLUB_ID && !player.isHomegrown && player.contractYearsLeft >= 3) {
    const estBook = Math.round(player.xtv * (player.contractYearsLeft / 6));
    player.bookValue = estBook;
    player.annualAmortization = Math.round(
      estBook / Math.min(5, Math.max(1, player.contractYearsLeft))
    );
  }
  return player;
}

interface HistoricalClubSeed {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly leagueId: string;
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly stadiumName: string;
  readonly prestige: number;
  readonly managerName: string;
  readonly managerNationality: string;
}

function createHistoricalClub(seed: HistoricalClubSeed): Club {
  const preset = findFormationPreset('4-4-2');
  const budget = Math.max(1_200_000, Math.round(Math.pow(Math.max(1, seed.prestige - 52), 2.15) * 28_000));
  return {
    id: seed.id,
    name: seed.name,
    shortName: seed.shortName,
    leagueId: seed.leagueId,
    primaryColor: seed.primaryColor,
    secondaryColor: seed.secondaryColor,
    stadiumName: seed.stadiumName,
    prestige: seed.prestige,
    manager: {
      name: seed.managerName,
      nationality: seed.managerNationality,
      tacticalStyle: 'Balanced',
      preferredFormation: '4-4-2',
      age: 46,
    },
    rivalClubIds: [],
    boardObjective:
      seed.prestige >= 74
        ? 'Top Half'
        : seed.prestige >= 66
          ? 'Avoid Relegation'
          : 'Promotion Push',
    tactics: {
      formationName: preset.name,
      mentality: 'Balanced',
      defensiveLine: 'Balanced',
      pressing: 'Balanced',
      tempo: 'Balanced',
      width: 'Balanced',
      competitionPriority: 'Balanced',
      slots: preset.slots.map((s) => ({ ...s, playerId: null })),
      benchPlayerIds: [],
    },
    infrastructure: {
      trainingLevel: seed.prestige >= 72 ? 4 : 3,
      youthLevel: seed.prestige >= 72 ? 4 : 3,
      scoutingLevel: seed.prestige >= 72 ? 4 : 3,
      stadiumLevel: seed.prestige >= 74 ? 4 : 3,
      stadiumCapacity: seed.prestige >= 74 ? 32000 : 18000,
    },
    finances: {
      transferBudget: budget,
      wageBudgetWeekly: Math.round(budget / 28),
      balance: Math.round(budget * 1.35),
      ticketPrice: seed.prestige >= 74 ? 28 : 18,
      weeklySponsorIncome: Math.round(budget * 0.015),
      weeklyTvIncome: Math.round(budget * 0.02),
      seasonGateTotal: 0,
      seasonSponsorTotal: 0,
      seasonTvTotal: 0,
      seasonWagesTotal: 0,
      seasonTransferNet: 0,
      ledger: [],
    },
    trust: { fans: 72, dressingRoom: 72, board: 72 },
  };
}

const HISTORICAL_EXTRA_CLUBS_2000_01: readonly HistoricalClubSeed[] = [
  // Serie A 2000/01 additions
  { id: 'hist-00-club-bari', name: 'AS Bari', shortName: 'BAR', leagueId: 'league-serie-a', primaryColor: '#e11d48', secondaryColor: '#ffffff', stadiumName: 'Stadio San Nicola', prestige: 72, managerName: 'Eugenio Fascetti', managerNationality: 'Italy' },
  { id: 'hist-00-club-reggina', name: 'Reggina', shortName: 'REG', leagueId: 'league-serie-a', primaryColor: '#7f1d1d', secondaryColor: '#ffffff', stadiumName: 'Stadio Oreste Granillo', prestige: 71, managerName: 'Franco Colomba', managerNationality: 'Italy' },
  // Serie B 2000/01 additions
  { id: 'hist-00-club-ancona', name: 'Ancona', shortName: 'ANC', leagueId: 'league-serie-b', primaryColor: '#dc2626', secondaryColor: '#ffffff', stadiumName: 'Stadio del Conero', prestige: 67, managerName: 'Fabio Brini', managerNationality: 'Italy' },
  { id: 'hist-00-club-chievo', name: 'ChievoVerona', shortName: 'CHV', leagueId: 'league-serie-b', primaryColor: '#facc15', secondaryColor: '#1d4ed8', stadiumName: "Stadio Marcantonio Bentegodi", prestige: 71, managerName: 'Luigi Delneri', managerNationality: 'Italy' },
  { id: 'hist-00-club-pescara', name: 'Pescara', shortName: 'PES', leagueId: 'league-serie-b', primaryColor: '#0284c7', secondaryColor: '#ffffff', stadiumName: 'Stadio Adriatico', prestige: 67, managerName: 'Delio Rossi', managerNationality: 'Italy' },
  { id: 'hist-00-club-piacenza', name: 'Piacenza', shortName: 'PIA', leagueId: 'league-serie-b', primaryColor: '#dc2626', secondaryColor: '#ffffff', stadiumName: 'Stadio Leonardo Garilli', prestige: 70, managerName: 'Walter Novellino', managerNationality: 'Italy' },
  { id: 'hist-00-club-pistoiese', name: 'Pistoiese', shortName: 'PIS', leagueId: 'league-serie-b', primaryColor: '#ea580c', secondaryColor: '#1e293b', stadiumName: 'Stadio Marcello Melani', prestige: 65, managerName: 'Giuseppe Pillon', managerNationality: 'Italy' },
  { id: 'hist-00-club-siena', name: 'Siena', shortName: 'SIE', leagueId: 'league-serie-b', primaryColor: '#0f172a', secondaryColor: '#ffffff', stadiumName: 'Stadio Artemio Franchi', prestige: 68, managerName: 'Antonio Sala', managerNationality: 'Italy' },
  { id: 'hist-00-club-treviso', name: 'Treviso', shortName: 'TRE', leagueId: 'league-serie-b', primaryColor: '#0284c7', secondaryColor: '#ffffff', stadiumName: 'Stadio Omobono Tenni', prestige: 66, managerName: 'Elio Gustinetti', managerNationality: 'Italy' },
  // Serie C1 Girone A 2000/01 additions
  { id: 'hist-00-club-alessandria', name: 'Alessandria', shortName: 'ALE', leagueId: 'league-serie-c-a', primaryColor: '#475569', secondaryColor: '#ffffff', stadiumName: 'Stadio Giuseppe Moccagatta', prestige: 61, managerName: 'Giuliano Zoratti', managerNationality: 'Italy' },
  { id: 'hist-00-club-alzano', name: 'Alzano Virescit', shortName: 'ALZ', leagueId: 'league-serie-c-a', primaryColor: '#f8fafc', secondaryColor: '#0f172a', stadiumName: 'Stadio Carillo Pesenti Pigna', prestige: 61, managerName: 'Claudio Foscarini', managerNationality: 'Italy' },
  { id: 'hist-00-club-brescello', name: 'Brescello', shortName: 'BRE', leagueId: 'league-serie-c-a', primaryColor: '#eab308', secondaryColor: '#1d4ed8', stadiumName: 'Stadio Giovanni Morelli', prestige: 60, managerName: 'Giancarlo D\'Astoli', managerNationality: 'Italy' },
  { id: 'hist-00-club-lucchese', name: 'Lucchese', shortName: 'LUC', leagueId: 'league-serie-c-a', primaryColor: '#dc2626', secondaryColor: '#0f172a', stadiumName: 'Stadio Porta Elisa', prestige: 62, managerName: 'Corrado Orrico', managerNationality: 'Italy' },
  { id: 'hist-00-club-reggiana', name: 'Reggiana', shortName: 'RGG', leagueId: 'league-serie-c-a', primaryColor: '#7f1d1d', secondaryColor: '#ffffff', stadiumName: 'Stadio Giglio', prestige: 63, managerName: 'Luigi Maifredi', managerNationality: 'Italy' },
  { id: 'hist-00-club-spal', name: 'SPAL', shortName: 'SPA', leagueId: 'league-serie-c-a', primaryColor: '#0284c7', secondaryColor: '#ffffff', stadiumName: 'Stadio Paolo Mazza', prestige: 63, managerName: 'Alessandro Scanziani', managerNationality: 'Italy' },
  { id: 'hist-00-club-spezia', name: 'Spezia', shortName: 'SPE', leagueId: 'league-serie-c-a', primaryColor: '#f8fafc', secondaryColor: '#0f172a', stadiumName: 'Stadio Alberto Picco', prestige: 63, managerName: 'Andrea Mandorlini', managerNationality: 'Italy' },
  { id: 'hist-00-club-varese', name: 'Varese', shortName: 'VAR', leagueId: 'league-serie-c-a', primaryColor: '#dc2626', secondaryColor: '#ffffff', stadiumName: 'Stadio Franco Ossola', prestige: 62, managerName: 'Mario Beretta', managerNationality: 'Italy' },
  // Serie C1 Girone B 2000/01 additions
  { id: 'hist-00-club-messina', name: 'FC Messina', shortName: 'MES', leagueId: 'league-serie-c-b', primaryColor: '#facc15', secondaryColor: '#dc2626', stadiumName: 'Stadio Giovanni Celeste', prestige: 64, managerName: 'Carlo Florimbi', managerNationality: 'Italy' },
  { id: 'hist-00-club-castel-di-sangro', name: 'Castel di Sangro', shortName: 'CDS', leagueId: 'league-serie-c-b', primaryColor: '#facc15', secondaryColor: '#dc2626', stadiumName: 'Stadio Teofilo Patini', prestige: 60, managerName: 'Fabrizio Castori', managerNationality: 'Italy' },
  { id: 'hist-00-club-laquila', name: "L'Aquila", shortName: 'LAQ', leagueId: 'league-serie-c-b', primaryColor: '#dc2626', secondaryColor: '#1d4ed8', stadiumName: 'Stadio Tommaso Fattori', prestige: 60, managerName: 'Paolo Stringara', managerNationality: 'Italy' },
  { id: 'hist-00-club-lodigiani', name: 'Lodigiani', shortName: 'LOD', leagueId: 'league-serie-c-b', primaryColor: '#dc2626', secondaryColor: '#ffffff', stadiumName: 'Stadio Flaminio', prestige: 60, managerName: 'Guido Attardi', managerNationality: 'Italy' },
  { id: 'hist-00-club-giulianova', name: 'Giulianova', shortName: 'GIU', leagueId: 'league-serie-c-b', primaryColor: '#facc15', secondaryColor: '#dc2626', stadiumName: 'Stadio Rubens Fadini', prestige: 60, managerName: 'Francesco Giorgini', managerNationality: 'Italy' },
  { id: 'hist-00-club-nocerina', name: 'Nocerina', shortName: 'NOC', leagueId: 'league-serie-c-b', primaryColor: '#dc2626', secondaryColor: '#0f172a', stadiumName: 'Stadio San Francesco', prestige: 61, managerName: 'Piero Braglia', managerNationality: 'Italy' },
  { id: 'hist-00-club-viterbese', name: 'Viterbese', shortName: 'VIT', leagueId: 'league-serie-c-b', primaryColor: '#facc15', secondaryColor: '#1d4ed8', stadiumName: 'Stadio Enrico Rocchi', prestige: 60, managerName: 'Paolo Beruatto', managerNationality: 'Italy' },
  { id: 'hist-00-club-atletico-catania', name: 'Atletico Catania', shortName: 'ATC', leagueId: 'league-serie-c-b', primaryColor: '#dc2626', secondaryColor: '#0284c7', stadiumName: 'Stadio Cibali', prestige: 60, managerName: 'Rosario Foti', managerNationality: 'Italy' },
  { id: 'hist-00-club-fidelis-andria', name: 'Fidelis Andria', shortName: 'AND', leagueId: 'league-serie-c-b', primaryColor: '#1d4ed8', secondaryColor: '#ffffff', stadiumName: 'Stadio Degli Ulivi', prestige: 61, managerName: 'Aldo Papagni', managerNationality: 'Italy' },
  { id: 'hist-00-club-savoia', name: 'Savoia', shortName: 'SAV', leagueId: 'league-serie-c-b', primaryColor: '#f8fafc', secondaryColor: '#0f172a', stadiumName: 'Stadio Alfredo Giraud', prestige: 60, managerName: 'Gaetano Auteri', managerNationality: 'Italy' },
  // Bundesliga 2000/01 additions
  { id: 'hist-00-club-1860-munich', name: 'TSV 1860 Munich', shortName: 'M60', leagueId: 'league-bundesliga', primaryColor: '#0284c7', secondaryColor: '#ffffff', stadiumName: 'Olympiastadion', prestige: 77, managerName: 'Werner Lorant', managerNationality: 'Germany' },
  { id: 'hist-00-club-unterhaching', name: 'SpVgg Unterhaching', shortName: 'UNT', leagueId: 'league-bundesliga', primaryColor: '#dc2626', secondaryColor: '#1d4ed8', stadiumName: 'Sportpark Unterhaching', prestige: 69, managerName: 'Lorenz-Günther Köstner', managerNationality: 'Germany' },
  // La Liga 2000/01 additions
  { id: 'hist-00-club-zaragoza', name: 'Real Zaragoza', shortName: 'ZAR', leagueId: 'league-la-liga', primaryColor: '#ffffff', secondaryColor: '#1d4ed8', stadiumName: 'La Romareda', prestige: 77, managerName: 'Juan Manuel Lillo', managerNationality: 'Spain' },
  { id: 'hist-00-club-numancia', name: 'CD Numancia', shortName: 'NUM', leagueId: 'league-la-liga', primaryColor: '#dc2626', secondaryColor: '#1d4ed8', stadiumName: 'Los Pajaritos', prestige: 70, managerName: 'Paco Herrera', managerNationality: 'Spain' },
];

const CLUB_NAME_OVERRIDES_2000_01: Readonly<Record<string, { name: string; shortName: string }>> = {
  'tm-club-132806': { name: 'Brescia', shortName: 'BRE' },
  'tm-club-839': { name: 'Perugia', shortName: 'PER' },
  'tm-club-2655': { name: 'Vicenza', shortName: 'VIC' },
  'tm-club-4084': { name: 'Cittadella', shortName: 'CIT' },
};

function reassignLeagueClubs(
  league: League,
  clubIds: readonly string[],
  clubs: Record<string, Club>
): void {
  const validIds: string[] = [];
  for (const cid of clubIds) {
    const club = clubs[cid];
    if (!club) continue;
    club.leagueId = league.id;
    validIds.push(cid);
  }
  league.standings = validIds.map((clubId) => ({
    clubId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
    form: [],
  }));
}

function swapClubTiers(
  clubs: Record<string, Club>,
  upperLeague: League | undefined,
  lowerLeague: League | undefined,
  moveUp: readonly string[],
  moveDown: readonly string[]
): void {
  if (!upperLeague || !lowerLeague) return;
  const moveDownSet = new Set(moveDown);
  const moveUpSet = new Set(moveUp);
  const upperRemaining = upperLeague.standings
    .map((r) => r.clubId)
    .filter((id) => !moveDownSet.has(id) && !moveUpSet.has(id));
  const lowerRemaining = lowerLeague.standings
    .map((r) => r.clubId)
    .filter((id) => !moveUpSet.has(id) && !moveDownSet.has(id));
  reassignLeagueClubs(upperLeague, [...upperRemaining, ...moveUp], clubs);
  reassignLeagueClubs(lowerLeague, [...lowerRemaining, ...moveDown], clubs);
}

function realignHistorical2000Pyramid(
  clubs: Record<string, Club>,
  leagues: League[]
): void {
  for (const seed of HISTORICAL_EXTRA_CLUBS_2000_01) {
    if (!clubs[seed.id]) {
      clubs[seed.id] = createHistoricalClub(seed);
    }
  }
  for (const [cid, ov] of Object.entries(CLUB_NAME_OVERRIDES_2000_01)) {
    if (clubs[cid]) {
      clubs[cid].name = ov.name;
      clubs[cid].shortName = ov.shortName;
    }
  }

  const findLeague = (id: string) => leagues.find((l) => l.id === id);

  // --- ITALY (18 Serie A, 20 Serie B, 18 C1-A, 16 C1-B; remove C1-C) ---
  const serieA = findLeague('league-serie-a');
  const serieB = findLeague('league-serie-b');
  const serieC1A = findLeague('league-serie-c-a');
  const serieC1B = findLeague('league-serie-c-b');
  if (serieA) {
    serieA.relegationSpots = 4;
    serieA.continentalSpots = 6;
    serieA.dataStatus = 'VERIFIED';
    serieA.historicalNote = '18/18 verified 2000/01 Serie A clubs & managers';
    reassignLeagueClubs(
      serieA,
      [
        'real-club-115845', 'hist-00-club-bari', 'real-club-189', 'tm-club-132806',
        'real-club-110374', 'real-club-44', 'real-club-45', 'real-club-115841',
        'real-club-347', 'real-club-47', 'real-club-48', 'real-club-50',
        'tm-club-839', 'hist-00-club-reggina', 'real-club-52', 'real-club-55',
        'real-club-206', 'tm-club-2655',
      ],
      clubs
    );
  }
  if (serieB) {
    serieB.promotionSpots = 4;
    serieB.relegationSpots = 4;
    serieB.dataStatus = 'VERIFIED';
    serieB.historicalNote = '20/20 verified 2000/01 Serie B clubs & managers';
    reassignLeagueClubs(
      serieB,
      [
        'hist-00-club-ancona', 'real-club-1842', 'hist-00-club-chievo', 'tm-club-4084',
        'tm-club-4031', 'tm-club-4083', 'real-club-1746', 'real-club-110556',
        'real-club-111811', 'hist-00-club-pescara', 'hist-00-club-piacenza', 'hist-00-club-pistoiese',
        'tm-club-1105', 'tm-club-380', 'real-club-1837', 'hist-00-club-siena',
        'tm-club-1103', 'real-club-54', 'hist-00-club-treviso', 'real-club-205',
      ],
      clubs
    );
  }
  if (serieC1A) {
    serieC1A.name = 'Serie C1 - Girone A';
    serieC1A.shortName = 'C1A';
    serieC1A.dataStatus = 'VERIFIED';
    serieC1A.historicalNote = '18/18 verified 2000/01 Serie C1 Girone A clubs';
    reassignLeagueClubs(
      serieC1A,
      [
        'tm-club-4541', 'hist-00-club-alessandria', 'hist-00-club-alzano', 'tm-club-4255',
        'hist-00-club-brescello', 'real-club-112493', 'real-club-110915', 'real-club-1745',
        'tm-club-5514', 'tm-club-1210', 'hist-00-club-lucchese', 'tm-club-4103',
        'real-club-1744', 'real-club-110738', 'hist-00-club-reggiana', 'hist-00-club-spal',
        'hist-00-club-spezia', 'hist-00-club-varese',
      ],
      clubs
    );
  }
  if (serieC1B) {
    serieC1B.name = 'Serie C1 - Girone B';
    serieC1B.shortName = 'C1B';
    serieC1B.dataStatus = 'PARTIAL_VERIFIED';
    serieC1B.historicalNote = '16/18 verified 2000/01 Serie C1 Girone B clubs (2 slots pending verification)';
    reassignLeagueClubs(
      serieC1B,
      [
        'real-club-1843', 'hist-00-club-messina', 'tm-club-1627', 'tm-club-408',
        'real-club-2038', 'tm-club-4171', 'hist-00-club-castel-di-sangro', 'hist-00-club-laquila',
        'hist-00-club-lodigiani', 'hist-00-club-giulianova', 'hist-00-club-nocerina',
        'hist-00-club-viterbese', 'hist-00-club-atletico-catania', 'hist-00-club-fidelis-andria',
        'hist-00-club-savoia', 'tm-club-7030',
      ],
      clubs
    );
  }
  const cIdx = leagues.findIndex((l) => l.id === 'league-serie-c-c');
  if (cIdx !== -1) leagues.splice(cIdx, 1);

  const italianAllowed = new Set<string>([
    ...(serieA?.standings.map((r) => r.clubId) ?? []),
    ...(serieB?.standings.map((r) => r.clubId) ?? []),
    ...(serieC1A?.standings.map((r) => r.clubId) ?? []),
    ...(serieC1B?.standings.map((r) => r.clubId) ?? []),
  ]);
  for (const [cid, c] of Object.entries(clubs)) {
    if (
      (c.leagueId === 'league-serie-a' ||
        c.leagueId === 'league-serie-b' ||
        c.leagueId === 'league-serie-c-a' ||
        c.leagueId === 'league-serie-c-b' ||
        c.leagueId === 'league-serie-c-c') &&
      !italianAllowed.has(cid)
    ) {
      delete clubs[cid];
    }
  }

  // --- ENGLAND (20/20 FA Premier League verified + historical division names) ---
  const pl = findLeague('league-premier-league');
  const div1 = findLeague('league-championship');
  const div2 = findLeague('league-league-one');
  if (pl) {
    pl.name = 'FA Premier League';
    pl.dataStatus = 'VERIFIED';
    pl.historicalNote = '20/20 verified 2000/01 FA Premier League clubs';
  }
  if (div1) {
    div1.name = 'First Division';
    div1.shortName = 'D1';
    div1.dataStatus = 'PENDING_VERIFICATION';
    div1.historicalNote = 'Historical 2000/01 division name (full 24-club list pending verification)';
  }
  if (div2) {
    div2.name = 'Second Division';
    div2.shortName = 'D2';
    div2.dataStatus = 'PENDING_VERIFICATION';
    div2.historicalNote = 'Historical 2000/01 division name (full 24-club list pending verification)';
  }
  swapClubTiers(
    clubs,
    pl,
    div1,
    ['real-club-12', 'real-club-17', 'real-club-19', 'real-club-89', 'real-club-91'],
    ['real-club-14', 'real-club-144', 'real-club-1799', 'real-club-1808', 'real-club-1925']
  );
  swapClubTiers(
    clubs,
    pl,
    div2,
    ['real-club-95', 'real-club-1804'],
    ['real-club-1943', 'real-club-1952']
  );

  // --- GERMANY (18/18 Bundesliga verified; purge RB Leipzig founded 2009) ---
  delete clubs['real-club-112172'];
  const buli = findLeague('league-bundesliga');
  const buli2 = findLeague('league-2-bundesliga');
  const liga3 = findLeague('league-3-liga');
  if (buli) {
    buli.dataStatus = 'VERIFIED';
    buli.historicalNote = '18/18 verified 2000/01 Bundesliga clubs';
    reassignLeagueClubs(
      buli,
      [
        'real-club-166', 'real-club-160', 'real-club-38', 'real-club-162',
        'real-club-22', 'real-club-1824', 'real-club-25', 'real-club-28',
        'real-club-29', 'real-club-31', 'real-club-32', 'hist-00-club-1860-munich',
        'real-club-21', 'real-club-27', 'real-club-34', 'real-club-36',
        'hist-00-club-unterhaching', 'real-club-175',
      ],
      clubs
    );
  }
  if (buli2) {
    buli2.dataStatus = 'PENDING_VERIFICATION';
    buli2.historicalNote = '2000/01 2. Bundesliga roster partially verified (modern overflow clubs parked)';
    const displacedBuli = ['real-club-23', 'real-club-169', 'real-club-1831', 'real-club-10029', 'real-club-100409', 'real-club-580', 'real-club-10030'];
    const buli2Ids = buli2.standings
      .map((r) => r.clubId)
      .filter((id) => clubs[id] && !buli?.standings.some((b) => b.clubId === id));
    for (const cid of displacedBuli) {
      if (clubs[cid] && !buli2Ids.includes(cid)) buli2Ids.push(cid);
    }
    reassignLeagueClubs(buli2, buli2Ids, clubs);
  }
  if (liga3) {
    liga3.dataStatus = 'PENDING_VERIFICATION';
    const liga3Ids = liga3.standings
      .map((r) => r.clubId)
      .filter(
        (id) =>
          clubs[id] &&
          !buli?.standings.some((b) => b.clubId === id) &&
          !buli2?.standings.some((b) => b.clubId === id)
      );
    reassignLeagueClubs(liga3, liga3Ids, clubs);
  }

  // --- SPAIN (Atlético Madrid, Real Betis & Sevilla in Segunda División) ---
  const laLiga = findLeague('league-la-liga');
  const segunda = findLeague('league-la-liga-2');
  if (laLiga && segunda) {
    laLiga.dataStatus = 'PARTIAL_VERIFIED';
    laLiga.historicalNote = '2000/01 La Liga (Atletico, Betis & Sevilla relegated to Segunda)';
    segunda.name = 'Segunda División';
    segunda.dataStatus = 'PARTIAL_VERIFIED';
    segunda.historicalNote = 'Includes relegated Atletico Madrid, Real Betis & Sevilla FC';
    swapClubTiers(
      clubs,
      laLiga,
      segunda,
      ['real-club-453', 'real-club-462', 'real-club-472', 'real-club-110827'],
      ['real-club-240', 'real-club-449', 'real-club-481', 'real-club-468', 'real-club-1853', 'real-club-1860']
    );
    reassignLeagueClubs(
      laLiga,
      [
        ...laLiga.standings.map((r) => r.clubId),
        'hist-00-club-zaragoza',
        'hist-00-club-numancia',
      ],
      clubs
    );
  }

  // --- FRANCE (Division 1 / Division 2) ---
  const div1Fr = findLeague('league-ligue-1');
  const div2Fr = findLeague('league-ligue-2');
  if (div1Fr && div2Fr) {
    div1Fr.name = 'Division 1';
    div1Fr.shortName = 'D1';
    div1Fr.dataStatus = 'PARTIAL_VERIFIED';
    div1Fr.historicalNote = 'Official 2000/01 Division 1 naming (18 clubs)';
    div2Fr.name = 'Division 2';
    div2Fr.shortName = 'D2';
    div2Fr.dataStatus = 'PENDING_VERIFICATION';
    swapClubTiers(
      clubs,
      div1Fr,
      div2Fr,
      ['real-club-71', 'real-club-1819', 'real-club-68', 'real-club-62'],
      ['real-club-378', 'real-club-1530', 'real-club-111817', 'real-club-1739']
    );
  }

  // Mark remaining leagues pending verification & clear any dangling reserve links
  for (const l of leagues) {
    if (!l.dataStatus) {
      l.dataStatus = 'PENDING_VERIFICATION';
      l.historicalNote = l.historicalNote ?? '2000/01 full league roster pending historical verification';
    }
  }
  for (const c of Object.values(clubs)) {
    if (c.reserveClubId && !clubs[c.reserveClubId]) c.reserveClubId = undefined;
    if (c.parentClubId && !clubs[c.parentClubId]) c.parentClubId = undefined;
  }
}

function applySeason2000Overlay(
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  leagues: League[],
  _rng: SeededRng
): void {
  // 0. Realign league pyramids, historical division names, and clubs for 2000/01
  realignHistorical2000Pyramid(clubs, leagues);
  const leagueById = new Map(leagues.map((l) => [l.id, l]));

  // 1. Apply authentic July 2000 head coaches
  for (const [clubId, mgr] of Object.entries(MANAGER_OVERRIDES_2000_01)) {
    const club = clubs[clubId];
    if (!club) continue;
    club.manager = {
      ...club.manager,
      name: mgr.name,
      nationality: mgr.nationality,
    };
  }

  // 2. Strict anti-invention filter: purge all 2026 base players whose July 2000 age < 18
  //    or who are not explicitly verified for the 2000/01 season.
  for (const [pid, p] of Object.entries(players)) {
    const ageInJuly2000 = p.age - 26;
    if (ageInJuly2000 < 18 || !VERIFIED_2000_BASE_CARRYOVER_IDS.has(pid)) {
      delete players[pid];
    }
  }

  // 3. Inject certified real 2000/01 players & summer 2000 transfers
  for (const spec of ALL_2000_01_SPECS) {
    const club = spec.clubId === FREE_AGENT_CLUB_ID ? undefined : clubs[spec.clubId];
    if (spec.clubId !== FREE_AGENT_CLUB_ID && !club) continue;
    const leaguePrestige = club
      ? (leagueById.get(club.leagueId)?.prestige ?? club.prestige ?? 80)
      : 75;
    const player = buildHistorical2000Player(spec, leaguePrestige);
    players[player.id] = player;
  }
}

export const SEASON_00_OVERLAY: SeasonOverlayAdapter = {
  id: '00',
  reconciledPlayerIds: new Set<string>(ALL_2000_01_SPECS.map((s) => `hist-00-${s.slug}`)),
  apply(clubs, players, leagues, rng) {
    applySeason2000Overlay(clubs, players, leagues, rng);
  },
};
