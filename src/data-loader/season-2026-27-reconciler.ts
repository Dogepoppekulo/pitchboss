import { ROLE_OPTIONS_BY_GROUP } from '../core-domain/tactics';
import {
  Club,
  FREE_AGENT_CLUB_ID,
  League,
  Player,
  PlayStyleId,
  Position,
  getPositionGroup,
} from '../core-domain/types';
import { calculateXTV } from '../core-domain/xtv';
import { SeededRng } from '../match-engine/prng';

interface ReconcileMove {
  playerId: string;
  toClubId: string;
  onLoanFromClubId?: string;
  loanMinMinutesPct?: number;
  contractYearsLeft?: number;
  wageWeekly?: number;
  joinedDate?: string;
}

const SEASON_2026_27_MOVES: readonly ReconcileMove[] = [
  // =========================================================================
  // SERIE A — 2026/27 Summer Window
  // =========================================================================
  // Juventus Outgoings
  {
    playerId: 'real-p-246430', // Dušan Vlahović
    toClubId: 'real-club-327', // Beşiktaş
    contractYearsLeft: 3,
    wageWeekly: 150_000,
    joinedDate: '2026-08-15',
  },
  {
    playerId: 'real-p-235840', // Michele Di Gregorio
    toClubId: 'real-club-1943', // AFC Bournemouth
    onLoanFromClubId: 'real-club-45',
    loanMinMinutesPct: 60,
    joinedDate: '2026-08-01',
  },
  {
    playerId: 'real-p-198009', // Mattia Perin
    toClubId: 'real-club-1843', // Palermo
    contractYearsLeft: 2,
    wageWeekly: 42_000,
    joinedDate: '2026-07-24',
  },
  {
    playerId: 'real-p-243630', // Jonathan David
    toClubId: 'real-club-240', // Atlético Madrid
    onLoanFromClubId: 'real-club-45',
    loanMinMinutesPct: 50,
    joinedDate: '2026-08-20',
  },
  {
    playerId: 'real-p-268802', // Fabio Miretti
    toClubId: 'real-club-327', // Beşiktaş
    onLoanFromClubId: 'real-club-45',
    loanMinMinutesPct: 50,
    joinedDate: '2026-08-18',
  },
  {
    playerId: 'real-p-257290', // João Mário
    toClubId: 'real-club-110374', // Fiorentina
    onLoanFromClubId: 'real-club-45',
    loanMinMinutesPct: 45,
    joinedDate: '2026-08-22',
  },
  {
    playerId: 'real-p-208574', // Filip Kostić
    toClubId: FREE_AGENT_CLUB_ID,
    contractYearsLeft: 0,
  },

  // Juventus Incomings
  {
    playerId: 'real-p-240091', // Guglielmo Vicario
    toClubId: 'real-club-45',
    contractYearsLeft: 4,
    wageWeekly: 120_000,
    joinedDate: '2026-07-18',
  },
  {
    playerId: 'real-p-228383', // Kamil Grabara
    toClubId: 'real-club-45',
    contractYearsLeft: 4,
    wageWeekly: 85_000,
    joinedDate: '2026-07-28',
  },
  {
    playerId: 'real-p-231207', // Jhon Lucumí
    toClubId: 'real-club-45',
    contractYearsLeft: 4,
    wageWeekly: 85_000,
    joinedDate: '2026-08-05',
  },
  {
    playerId: 'real-p-259868', // Pape Sarr
    toClubId: 'real-club-45',
    contractYearsLeft: 4,
    wageWeekly: 105_000,
    joinedDate: '2026-08-07',
  },
  {
    playerId: 'real-p-254022', // Nick Woltemade
    toClubId: 'real-club-45',
    contractYearsLeft: 4,
    wageWeekly: 110_000,
    joinedDate: '2026-08-12',
  },
  {
    playerId: 'real-p-224490', // Zeki Çelik
    toClubId: 'real-club-45',
    contractYearsLeft: 3,
    wageWeekly: 75_000,
    joinedDate: '2026-07-20',
  },
  {
    playerId: 'real-p-224422', // Jérémie Boga
    toClubId: 'real-club-45',
    contractYearsLeft: 3,
    wageWeekly: 78_000,
    joinedDate: '2026-08-03',
  },
  {
    playerId: 'real-p-236499', // Douglas Luiz (loan return)
    toClubId: 'real-club-45',
    contractYearsLeft: 3,
    joinedDate: '2026-07-01',
  },
  {
    playerId: 'real-p-240690', // Nico González (loan return)
    toClubId: 'real-club-45',
    contractYearsLeft: 3,
    joinedDate: '2026-07-01',
  },
  {
    playerId: 'exp-pl-exp-club-at1-fc-red-bull-salzburg-75533', // Kerim Alajbegović
    toClubId: 'real-club-45',
    contractYearsLeft: 4,
    wageWeekly: 32_000,
    joinedDate: '2026-08-14',
  },

  // Inter
  {
    playerId: 'real-p-203574', // John Stones (from Man City)
    toClubId: 'real-club-44',
    contractYearsLeft: 3,
    wageWeekly: 145_000,
    joinedDate: '2026-07-22',
  },
  {
    playerId: 'real-p-243702', // Djed Spence (from Tottenham)
    toClubId: 'real-club-44',
    contractYearsLeft: 4,
    wageWeekly: 95_000,
    joinedDate: '2026-08-04',
  },
  {
    playerId: 'real-p-242434', // Curtis Jones (from Liverpool)
    toClubId: 'real-club-44',
    contractYearsLeft: 4,
    wageWeekly: 115_000,
    joinedDate: '2026-08-11',
  },
  {
    playerId: 'real-p-278318', // Aleksandar Stanković (from Club Brugge)
    toClubId: 'real-club-44',
    contractYearsLeft: 4,
    wageWeekly: 38_000,
    joinedDate: '2026-07-16',
  },

  // AC Milan
  {
    playerId: 'real-p-256903', // Gonçalo Ramos (from PSG)
    toClubId: 'real-club-47',
    contractYearsLeft: 5,
    wageWeekly: 135_000,
    joinedDate: '2026-08-09',
  },
  {
    playerId: 'real-p-270039', // Diego Moreira (from Strasbourg)
    toClubId: 'real-club-47',
    contractYearsLeft: 5,
    wageWeekly: 82_000,
    joinedDate: '2026-08-14',
  },
  {
    playerId: 'real-p-268804', // Mario Gila (from Lazio)
    toClubId: 'real-club-47',
    contractYearsLeft: 4,
    wageWeekly: 90_000,
    joinedDate: '2026-07-29',
  },
  {
    playerId: 'real-p-241721', // Rafael Leão -> Galatasaray
    toClubId: 'real-club-325',
    contractYearsLeft: 4,
    wageWeekly: 155_000,
    joinedDate: '2026-08-24',
  },
  {
    playerId: 'real-p-252060', // Tommaso Pobega (permanent @ Bologna)
    toClubId: 'real-club-189',
    contractYearsLeft: 3,
    joinedDate: '2026-07-01',
  },
  {
    playerId: 'real-p-201153', // Morata (permanent @ Como)
    toClubId: 'real-club-1745',
    contractYearsLeft: 2,
    joinedDate: '2026-07-01',
  },
  {
    playerId: 'real-p-278928', // Álex Jiménez (permanent @ Bournemouth)
    toClubId: 'real-club-1943',
    contractYearsLeft: 4,
    joinedDate: '2026-07-01',
  },

  // Napoli
  {
    playerId: 'real-p-259399', // Rasmus Højlund (permanent @ Napoli)
    toClubId: 'real-club-48',
    contractYearsLeft: 5,
    wageWeekly: 120_000,
    joinedDate: '2026-07-15',
  },

  // Roma
  {
    playerId: 'real-p-231352', // Tammy Abraham (loan return to Roma)
    toClubId: 'real-club-52',
    contractYearsLeft: 2,
    joinedDate: '2026-07-01',
  },
  {
    playerId: 'real-p-231447', // Donyell Malen (from Aston Villa)
    toClubId: 'real-club-52',
    contractYearsLeft: 4,
    wageWeekly: 105_000,
    joinedDate: '2026-07-25',
  },
  {
    playerId: 'real-p-267861', // Santiago Castro (from Bologna)
    toClubId: 'real-club-52',
    contractYearsLeft: 5,
    wageWeekly: 75_000,
    joinedDate: '2026-08-06',
  },
  {
    playerId: 'real-p-208461', // Marten de Roon (from Atalanta)
    toClubId: 'real-club-52',
    contractYearsLeft: 2,
    wageWeekly: 78_000,
    joinedDate: '2026-08-19',
  },
  {
    playerId: 'real-p-190813', // Stephan El Shaarawy -> Genoa
    toClubId: 'real-club-110556',
    contractYearsLeft: 2,
    wageWeekly: 45_000,
    joinedDate: '2026-08-12',
  },
  {
    playerId: 'real-p-246688', // Saud Abdulhamid (permanent @ RC Lens)
    toClubId: 'real-club-64',
    contractYearsLeft: 4,
    joinedDate: '2026-07-01',
  },

  // Atalanta & Fiorentina & Como & Cagliari
  {
    playerId: 'real-p-266500', // Jonathan Rowe (loan from Bologna)
    toClubId: 'real-club-115845',
    onLoanFromClubId: 'real-club-189',
    loanMinMinutesPct: 45,
    joinedDate: '2026-08-10',
  },
  {
    playerId: 'real-p-246877', // Gianluca Gaetano (from Cagliari)
    toClubId: 'real-club-115845',
    contractYearsLeft: 4,
    wageWeekly: 55_000,
    joinedDate: '2026-07-30',
  },
  {
    playerId: 'real-p-241390', // Eljif Elmas (loan from RB Leipzig)
    toClubId: 'real-club-115845',
    onLoanFromClubId: 'real-club-112172',
    loanMinMinutesPct: 50,
    joinedDate: '2026-08-21',
  },
  {
    playerId: 'real-p-208165', // Berat Djimsiti -> Al-Diriyah (Free Agent)
    toClubId: FREE_AGENT_CLUB_ID,
    contractYearsLeft: 0,
  },
  {
    playerId: 'real-p-257785', // Marco Brescianini (from Atalanta) -> Fiorentina
    toClubId: 'real-club-110374',
    contractYearsLeft: 4,
    wageWeekly: 52_000,
    joinedDate: '2026-08-02',
  },
  {
    playerId: 'real-p-272783', // Arthur Atta (from Udinese) -> Fiorentina
    toClubId: 'real-club-110374',
    contractYearsLeft: 4,
    wageWeekly: 48_000,
    joinedDate: '2026-08-11',
  },
  {
    playerId: 'real-p-271019', // Giovanni Fabbian (from Bologna) -> Fiorentina
    toClubId: 'real-club-110374',
    contractYearsLeft: 4,
    wageWeekly: 54_000,
    joinedDate: '2026-08-08',
  },
  {
    playerId: 'real-p-236610', // Moise Kean (from Fiorentina) -> Como
    toClubId: 'real-club-1745',
    contractYearsLeft: 4,
    wageWeekly: 105_000,
    joinedDate: '2026-08-16',
  },
  {
    playerId: 'real-p-240452', // M'Bala Nzola -> Cagliari (loan from Fiorentina)
    toClubId: 'real-club-1842',
    onLoanFromClubId: 'real-club-110374',
    loanMinMinutesPct: 45,
    joinedDate: '2026-08-23',
  },

  // =========================================================================
  // PREMIER LEAGUE — 2026/27 Summer Window
  // =========================================================================
  // Manchester City
  {
    playerId: 'real-p-247090', // Enzo Fernández (from Chelsea)
    toClubId: 'real-club-10',
    contractYearsLeft: 5,
    wageWeekly: 210_000,
    joinedDate: '2026-07-20',
  },
  {
    playerId: 'real-p-254243', // Elliot Anderson (from Nottingham Forest)
    toClubId: 'real-club-10',
    contractYearsLeft: 5,
    wageWeekly: 145_000,
    joinedDate: '2026-08-03',
  },
  {
    playerId: 'real-p-278901', // Ayyoub Bouaddi (from Lille)
    toClubId: 'real-club-10',
    contractYearsLeft: 5,
    wageWeekly: 95_000,
    joinedDate: '2026-08-09',
  },
  {
    playerId: 'real-p-261188', // Iliman Ndiaye (from Everton)
    toClubId: 'real-club-10',
    contractYearsLeft: 4,
    wageWeekly: 120_000,
    joinedDate: '2026-08-14',
  },
  {
    playerId: 'real-p-240638', // Tijjani Reijnders -> Al Qadsiah (Free Agent)
    toClubId: FREE_AGENT_CLUB_ID,
    contractYearsLeft: 0,
  },

  // Chelsea
  {
    playerId: 'real-p-260247', // Morgan Rogers (from Aston Villa)
    toClubId: 'real-club-5',
    contractYearsLeft: 5,
    wageWeekly: 165_000,
    joinedDate: '2026-07-26',
  },

  // Liverpool
  {
    playerId: 'real-p-264652', // Bradley Barcola (from PSG)
    toClubId: 'real-club-9',
    contractYearsLeft: 5,
    wageWeekly: 175_000,
    joinedDate: '2026-08-01',
  },
  {
    playerId: 'real-p-278903', // Jérémy Jacquet (from Stade Rennais)
    toClubId: 'real-club-9',
    contractYearsLeft: 5,
    wageWeekly: 85_000,
    joinedDate: '2026-07-19',
  },

  // Tottenham Hotspur
  {
    playerId: 'real-p-241096', // Sandro Tonali (from Newcastle)
    toClubId: 'real-club-18',
    contractYearsLeft: 5,
    wageWeekly: 185_000,
    joinedDate: '2026-08-05',
  },
  {
    playerId: 'real-p-270857', // Mateus Fernandes (from West Ham)
    toClubId: 'real-club-18',
    contractYearsLeft: 5,
    wageWeekly: 115_000,
    joinedDate: '2026-08-13',
  },
  {
    playerId: 'real-p-270409', // Savinho (from Man City)
    toClubId: 'real-club-18',
    contractYearsLeft: 5,
    wageWeekly: 145_000,
    joinedDate: '2026-08-17',
  },
  {
    playerId: 'real-p-236480', // Yves Bissouma -> Free Agent
    toClubId: FREE_AGENT_CLUB_ID,
    contractYearsLeft: 0,
  },

  // Arsenal
  {
    playerId: 'real-p-247851', // Bruno Guimarães (from Newcastle)
    toClubId: 'real-club-1',
    contractYearsLeft: 4,
    wageWeekly: 195_000,
    joinedDate: '2026-07-23',
  },
  {
    playerId: 'real-p-227678', // Ezri Konsa (from Aston Villa)
    toClubId: 'real-club-1',
    contractYearsLeft: 4,
    wageWeekly: 130_000,
    joinedDate: '2026-08-02',
  },
  {
    playerId: 'real-p-256948', // Christos Tzolis (from Club Brugge)
    toClubId: 'real-club-1',
    contractYearsLeft: 4,
    wageWeekly: 95_000,
    joinedDate: '2026-08-18',
  },
  {
    playerId: 'real-p-207421', // Leandro Trossard -> Beşiktaş
    toClubId: 'real-club-327',
    contractYearsLeft: 3,
    wageWeekly: 110_000,
    joinedDate: '2026-08-25',
  },
  {
    playerId: 'real-p-251566', // Gabriel Martinelli -> Al-Hilal (Free Agent)
    toClubId: FREE_AGENT_CLUB_ID,
    contractYearsLeft: 0,
  },

  // Manchester United & EFL
  {
    playerId: 'real-p-272500', // Carlos Baleba (from Brighton)
    toClubId: 'real-club-11',
    contractYearsLeft: 5,
    wageWeekly: 145_000,
    joinedDate: '2026-07-27',
  },
  {
    playerId: 'real-p-273018', // Andrey Santos (from Chelsea)
    toClubId: 'real-club-11',
    contractYearsLeft: 5,
    wageWeekly: 125_000,
    joinedDate: '2026-08-08',
  },
  {
    playerId: 'real-p-216393', // Youri Tielemans (from Aston Villa)
    toClubId: 'real-club-11',
    contractYearsLeft: 3,
    wageWeekly: 150_000,
    joinedDate: '2026-08-15',
  },
  {
    playerId: 'real-p-231677', // Marcus Rashford (loan return from Barcelona)
    toClubId: 'real-club-11',
    contractYearsLeft: 2,
    joinedDate: '2026-07-01',
  },
  {
    playerId: 'real-p-268439', // Toby Collyer (permanent @ West Brom)
    toClubId: 'real-club-109',
    contractYearsLeft: 4,
    joinedDate: '2026-07-14',
  },
  {
    playerId: 'real-p-269694', // Radek Vítek -> Middlesbrough
    toClubId: 'real-club-12',
    contractYearsLeft: 4,
    joinedDate: '2026-07-18',
  },

  // =========================================================================
  // LA LIGA, BUNDESLIGA & LIGUE 1 — 2026/27 Summer Window
  // =========================================================================
  // Real Madrid
  {
    playerId: 'real-p-239231', // Marc Cucurella (from Chelsea)
    toClubId: 'real-club-243',
    contractYearsLeft: 4,
    wageWeekly: 160_000,
    joinedDate: '2026-07-29',
  },
  {
    playerId: 'real-p-233096', // Denzel Dumfries (from Inter)
    toClubId: 'real-club-243',
    contractYearsLeft: 4,
    wageWeekly: 150_000,
    joinedDate: '2026-07-17',
  },
  {
    playerId: 'real-p-218667', // Bernardo Silva (from Man City, free)
    toClubId: 'real-club-243',
    contractYearsLeft: 3,
    wageWeekly: 210_000,
    joinedDate: '2026-07-05',
  },
  {
    playerId: 'real-p-70967', // Carlos Espí (from Levante)
    toClubId: 'real-club-243',
    contractYearsLeft: 5,
    wageWeekly: 45_000,
    joinedDate: '2026-08-06',
  },

  // FC Barcelona
  {
    playerId: 'real-p-231866', // Rodri (from Man City)
    toClubId: 'real-club-241',
    contractYearsLeft: 4,
    wageWeekly: 240_000,
    joinedDate: '2026-08-04',
  },
  {
    playerId: 'real-p-242964', // Anthony Gordon (from Newcastle)
    toClubId: 'real-club-241',
    contractYearsLeft: 5,
    wageWeekly: 165_000,
    joinedDate: '2026-08-12',
  },
  {
    playerId: 'real-p-251852', // Karim Adeyemi (from Borussia Dortmund)
    toClubId: 'real-club-241',
    contractYearsLeft: 4,
    wageWeekly: 135_000,
    joinedDate: '2026-08-19',
  },

  // Atlético Madrid
  {
    playerId: 'real-p-244669', // Morten Hjulmand (from Sporting CP)
    toClubId: 'real-club-240',
    contractYearsLeft: 5,
    wageWeekly: 115_000,
    joinedDate: '2026-07-24',
  },
  {
    playerId: 'real-p-243780', // Lee Kang-in (from PSG)
    toClubId: 'real-club-240',
    contractYearsLeft: 4,
    wageWeekly: 110_000,
    joinedDate: '2026-08-07',
  },
  {
    playerId: 'real-p-232488', // Cristian Romero (from Tottenham)
    toClubId: 'real-club-240',
    contractYearsLeft: 4,
    wageWeekly: 145_000,
    joinedDate: '2026-08-11',
  },
  {
    playerId: 'real-p-210035', // Grimaldo (from Bayer Leverkusen)
    toClubId: 'real-club-240',
    contractYearsLeft: 3,
    wageWeekly: 135_000,
    joinedDate: '2026-07-31',
  },
  {
    playerId: 'real-p-194765', // Antoine Griezmann -> Free Agent
    toClubId: FREE_AGENT_CLUB_ID,
    contractYearsLeft: 0,
  },

  // Bundesliga & Aston Villa
  {
    playerId: 'real-p-269701', // Nathaniel Brown (from Eintracht Frankfurt) -> Bayern
    toClubId: 'real-club-21',
    contractYearsLeft: 5,
    wageWeekly: 75_000,
    joinedDate: '2026-07-21',
  },
  {
    playerId: 'real-p-259480', // Ismael Saibari (from PSV) -> Bayern
    toClubId: 'real-club-21',
    contractYearsLeft: 5,
    wageWeekly: 95_000,
    joinedDate: '2026-08-10',
  },
  {
    playerId: 'real-p-209658', // Leon Goretzka (from Bayern) -> Aston Villa
    toClubId: 'real-club-2',
    contractYearsLeft: 3,
    wageWeekly: 140_000,
    joinedDate: '2026-08-14',
  },
];

const ADDED_2026_27_PLAYER_IDS = [
  'real-p-kolo-muani',
  'real-p-yan-diomande',
  'real-p-kessie-26',
] as const;

/**
 * Player IDs whose 2026/27 club/loan status is authoritatively reconciled here,
 * so stale 2025/26 FC26 loans from legacy-uefa-hydration.json are not re-applied.
 */
export const RECONCILED_2026_27_PLAYER_IDS: ReadonlySet<string> = new Set([
  ...SEASON_2026_27_MOVES.map((m) => m.playerId),
  ...ADDED_2026_27_PLAYER_IDS,
]);

interface AddedSummerPlayerSpec {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  nationality: string;
  heightCm: number;
  weightKg: number;
  preferredFoot: 'Left' | 'Right';
  weakFoot: 1 | 2 | 3 | 4 | 5;
  skillMoves: 1 | 2 | 3 | 4 | 5;
  bodyType: 'Lean' | 'Average' | 'Stocky';
  accelerate: 'Explosive' | 'Controlled' | 'Lengthy';
  baselineOvr: number;
  potential: number;
  primaryPosition: Position;
  secondaryPositions: Position[];
  attributes: {
    pace: number;
    shooting: number;
    passing: number;
    dribbling: number;
    defending: number;
    physical: number;
  };
  playStyles: { id: PlayStyleId; level: 'Base' | 'Plus' }[];
  clubId: string;
  wageWeekly: number;
  contractYearsLeft: number;
  joinedDate: string;
  birthDay: number;
  birthMonth: number;
}

const ADDED_SUMMER_2026_27_PLAYERS: readonly AddedSummerPlayerSpec[] = [
  {
    id: 'real-p-kolo-muani',
    firstName: 'Randal',
    lastName: 'Kolo Muani',
    age: 27,
    nationality: 'France',
    heightCm: 187,
    weightKg: 73,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    bodyType: 'Lean',
    accelerate: 'Explosive',
    baselineOvr: 82,
    potential: 84,
    primaryPosition: 'ST',
    secondaryPositions: ['RW', 'LW'],
    attributes: { pace: 89, shooting: 81, passing: 75, dribbling: 83, defending: 42, physical: 78 },
    playStyles: [
      { id: 'rapid', level: 'Base' },
      { id: 'quick-step', level: 'Base' },
      { id: 'finesse-shot', level: 'Base' },
    ],
    clubId: 'real-club-45', // Juventus
    wageWeekly: 135_000,
    contractYearsLeft: 4,
    joinedDate: '2026-08-10',
    birthDay: 5,
    birthMonth: 12,
  },
  {
    id: 'real-p-yan-diomande',
    firstName: 'Yan',
    lastName: 'Diomande',
    age: 19,
    nationality: 'Ivory Coast',
    heightCm: 180,
    weightKg: 74,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    bodyType: 'Lean',
    accelerate: 'Explosive',
    baselineOvr: 80,
    potential: 90,
    primaryPosition: 'RW',
    secondaryPositions: ['LW', 'RM'],
    attributes: { pace: 91, shooting: 77, passing: 76, dribbling: 85, defending: 38, physical: 71 },
    playStyles: [
      { id: 'quick-step', level: 'Plus' },
      { id: 'technical', level: 'Base' },
      { id: 'rapid', level: 'Base' },
    ],
    clubId: 'real-club-243', // Real Madrid
    wageWeekly: 125_000,
    contractYearsLeft: 5,
    joinedDate: '2026-08-08',
    birthDay: 14,
    birthMonth: 11,
  },
  {
    id: 'real-p-kessie-26',
    firstName: 'Franck',
    lastName: 'Kessié',
    age: 29,
    nationality: 'Ivory Coast',
    heightCm: 183,
    weightKg: 81,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 3,
    bodyType: 'Stocky',
    accelerate: 'Controlled',
    baselineOvr: 81,
    potential: 82,
    primaryPosition: 'CM',
    secondaryPositions: ['CDM', 'CAM'],
    attributes: { pace: 77, shooting: 76, passing: 79, dribbling: 79, defending: 80, physical: 88 },
    playStyles: [
      { id: 'relentless', level: 'Plus' },
      { id: 'bruiser', level: 'Base' },
      { id: 'intercept', level: 'Base' },
    ],
    clubId: 'real-club-115845', // Atalanta
    wageWeekly: 92_000,
    contractYearsLeft: 3,
    joinedDate: '2026-07-28',
    birthDay: 19,
    birthMonth: 12,
  },
];

function createAddedSummerPlayer(spec: AddedSummerPlayerSpec, leaguePrestige: number): Player {
  const posGroup = getPositionGroup(spec.primaryPosition);
  const player: Player = {
    id: spec.id,
    firstName: spec.firstName,
    lastName: spec.lastName,
    age: spec.age,
    nationality: spec.nationality,
    heightCm: spec.heightCm,
    weightKg: spec.weightKg,
    preferredFoot: spec.preferredFoot,
    weakFoot: spec.weakFoot,
    skillMoves: spec.skillMoves,
    bodyType: spec.bodyType,
    accelerate: spec.accelerate,
    baselineOvr: spec.baselineOvr,
    dynamicOvrMod: 0,
    potential: spec.potential,
    growthProfile: spec.age <= 21 ? 'Explosive Start' : 'Consistent Performer',
    growthProgress: 0,
    recentRatings: [],
    recentMinutes: [],
    primaryPosition: spec.primaryPosition,
    secondaryPositions: spec.secondaryPositions,
    preferredRoles: ROLE_OPTIONS_BY_GROUP[posGroup].slice(0, 3).map((role, idx) => ({
      role,
      affinity: idx === 0 ? 'Role++' : 'Role+',
    })),
    attributes: spec.attributes,
    igs: Math.round(
      (spec.attributes.pace +
        spec.attributes.shooting +
        spec.attributes.passing +
        spec.attributes.dribbling +
        spec.attributes.defending +
        spec.attributes.physical) *
        4.7
    ),
    playStyles: spec.playStyles,
    personality: 'Team Player',
    temper: 'Normal',
    morale: 76,
    fitness: 100,
    sharpness: 84,
    injuredWeeks: 0,
    injuredDays: 0,
    yellowCardsSeason: 0,
    suspendedMatches: 0,
    clubId: spec.clubId,
    wageWeekly: spec.wageWeekly,
    contractYearsLeft: spec.contractYearsLeft,
    releaseClause: null,
    squadRolePromised: 'Important',
    xtv: 0,
    birthDay: spec.birthDay,
    birthMonth: spec.birthMonth,
    spawnType: 'REAL',
    originPlayerId: null,
    formEma: 6.8,
    bookValue: 0,
    annualAmortization: 0,
    joinedDate: spec.joinedDate,
    isHomegrown: false,
    loyaltyToClub: 58,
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
  player.bookValue = Math.round(player.xtv * 0.7);
  player.annualAmortization = Math.round(
    player.bookValue / Math.min(5, Math.max(1, spec.contractYearsLeft))
  );
  return player;
}

/**
 * Reconciles Summer 2026/27 transfers & loans across Serie A, Premier League,
 * La Liga, Bundesliga, Ligue 1 & UEFA clubs for the `'26-27'` seasonal database.
 * Universal squad safety (`>= 2 GK`, `>= 16` players, tactics/schemes rebuild)
 * is executed immediately after by `finalizeAndValidateWorld`.
 */
export function reconcileSeason202627Squads(
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  leagues: League[],
  _rng: SeededRng
): void {
  const leagueById = new Map(leagues.map((l) => [l.id, l]));

  for (const spec of ADDED_SUMMER_2026_27_PLAYERS) {
    const club = clubs[spec.clubId];
    if (!club || players[spec.id]) continue;
    const prestige = leagueById.get(club.leagueId)?.prestige ?? club.prestige ?? 80;
    players[spec.id] = createAddedSummerPlayer(spec, prestige);
  }

  for (const move of SEASON_2026_27_MOVES) {
    const player = players[move.playerId];
    if (!player) continue;
    const isFreeAgent = move.toClubId === FREE_AGENT_CLUB_ID;
    const targetClub = isFreeAgent ? undefined : clubs[move.toClubId];
    if (!isFreeAgent && !targetClub) continue;

    player.clubId = move.toClubId;
    if (move.onLoanFromClubId && clubs[move.onLoanFromClubId]) {
      player.onLoanFromClubId = move.onLoanFromClubId;
      player.loanMinMinutesPct = move.loanMinMinutesPct ?? 45;
      player.loanMatchesSinceJoined = 0;
      player.loanMinutesPlayed = 0;
      player.loanAvailableMinutes = 0;
    } else {
      player.onLoanFromClubId = undefined;
      player.loanMinMinutesPct = undefined;
      player.loanMatchesSinceJoined = undefined;
      player.loanMinutesPlayed = undefined;
      player.loanAvailableMinutes = undefined;
    }

    if (move.contractYearsLeft !== undefined) {
      player.contractYearsLeft = move.contractYearsLeft;
    }
    if (move.wageWeekly !== undefined) {
      player.wageWeekly = move.wageWeekly;
    }
    if (move.joinedDate) {
      player.joinedDate = move.joinedDate;
    }

    const leaguePrestige = targetClub
      ? (leagueById.get(targetClub.leagueId)?.prestige ?? targetClub.prestige)
      : 75;
    player.xtv = calculateXTV(player, leaguePrestige);
    if (targetClub) {
      player.squadRolePromised =
        player.baselineOvr >= targetClub.prestige - 4
          ? 'Crucial'
          : player.baselineOvr >= targetClub.prestige - 9
            ? 'Important'
            : 'Rotation';
      if (!player.onLoanFromClubId && !player.isHomegrown && player.contractYearsLeft >= 3) {
        const estBook = Math.round(player.xtv * (player.contractYearsLeft / 6));
        player.bookValue = estBook;
        player.annualAmortization = Math.round(
          estBook / Math.min(5, Math.max(1, player.contractYearsLeft))
        );
      }
    }
  }
}
