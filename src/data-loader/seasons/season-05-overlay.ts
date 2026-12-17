import { ROLE_OPTIONS_BY_GROUP, findFormationPreset } from '../../core-domain/tactics';
import {
  Club,
  League,
  Player,
  PlayStyleId,
  Position,
  getPositionGroup,
} from '../../core-domain/types';
import { calculateXTV } from '../../core-domain/xtv';
import { SeededRng } from '../../match-engine/prng';
import { SeasonOverlayAdapter } from '../world-integrity-pipeline';
import clubElo2005 from './clubelo-2005-07-01.json';

/**
 * Certified full >= 16-man 2005/06 rosters with verified ISO DOBs.
 */
export const SEASON_05_CERTIFIED_ROSTER_CLUB_IDS = [
  'real-club-66',   // Olympique Lyonnais (27 players, 4 GK)
  'real-club-241',  // FC Barcelona (22 players, 2 GK)
  'real-club-1819', // AS Saint-Étienne (26 players, 3 GK)
  'real-club-1809', // Toulouse FC (27 players, 3 GK)
] as const;

export const SEASON_05_VERIFIED_INDIVIDUAL_DOB_IDS = [
  'hist-05-cech',
  'hist-05-rensing',
  'hist-05-toldo',
  'hist-05-julio-cesar',
  'hist-05-orlandoni',
  'hist-05-materazzi',
  'hist-05-stankovic',
  'hist-05-kalac',
  'hist-05-scott-carson',
  'hist-05-thuram',
  'hist-05-heinen',
  'hist-05-langer',
] as const;

export function computeAgeOnJuly1_2005(
  birthYear: number,
  birthMonth: number,
  birthDay: number
): number {
  let age = 2005 - birthYear;
  if (birthMonth > 7 || (birthMonth === 7 && birthDay > 1)) {
    age -= 1;
  }
  return age;
}

/**
 * Explicit allowlist of 2026 base player IDs verified to have been active senior
 * first-team players at the exact same club on July 1, 2005.
 * Zero 2026 base players are carried over unverified.
 */
const VERIFIED_2005_BASE_CARRYOVER_IDS = new Set<string>();

const MANAGER_OVERRIDES_2005_06: Readonly<
  Record<string, { readonly name: string; readonly nationality: string }>
> = {
  // Serie A (20/20 verified at 1 July 2005)
  'tm-club-408': { name: 'Massimo Silva', nationality: 'Italy' }, // Ascoli
  'real-club-1842': { name: 'Attilio Tesser', nationality: 'Italy' }, // Cagliari
  'hist-05-club-chievo': { name: 'Giuseppe Pillon', nationality: 'Italy' }, // Chievo
  'real-club-1746': { name: 'Mario Somma', nationality: 'Italy' }, // Empoli
  'real-club-110374': { name: 'Cesare Prandelli', nationality: 'Italy' }, // Fiorentina
  'real-club-44': { name: 'Roberto Mancini', nationality: 'Italy' }, // Inter
  'real-club-45': { name: 'Fabio Capello', nationality: 'Italy' }, // Juventus
  'real-club-115841': { name: 'Delio Rossi', nationality: 'Italy' }, // Lazio
  'real-club-347': { name: 'Angelo Gregucci', nationality: 'Italy' }, // Lecce
  'tm-club-1210': { name: 'Roberto Donadoni', nationality: 'Italy' }, // Livorno
  'hist-05-club-messina': { name: 'Bortolo Mutti', nationality: 'Italy' }, // Messina
  'real-club-47': { name: 'Carlo Ancelotti', nationality: 'Italy' }, // Milan
  'real-club-1843': { name: 'Luigi Delneri', nationality: 'Italy' }, // Palermo
  'real-club-50': { name: 'Mario Beretta', nationality: 'Italy' }, // Parma
  'hist-05-club-reggina': { name: 'Walter Mazzarri', nationality: 'Italy' }, // Reggina
  'real-club-52': { name: 'Luciano Spalletti', nationality: 'Italy' }, // Roma
  'real-club-1837': { name: 'Walter Novellino', nationality: 'Italy' }, // Sampdoria
  'hist-05-club-siena': { name: 'Luigi De Canio', nationality: 'Italy' }, // Siena
  'hist-05-club-treviso': { name: 'Ezio Rossi', nationality: 'Italy' }, // Treviso
  'real-club-55': { name: 'Serse Cosmi', nationality: 'Italy' }, // Udinese

  // Serie B (22/22 verified at 1 July 2005)
  'tm-club-4541': { name: 'Vincenzo Esposito', nationality: 'Italy' }, // AlbinoLeffe
  'tm-club-4255': { name: 'Elio Gustinetti', nationality: 'Italy' }, // Arezzo
  'real-club-115845': { name: 'Stefano Colantuono', nationality: 'Italy' }, // Atalanta
  'real-club-2038': { name: 'Francesco Oddo', nationality: 'Italy' }, // Avellino
  'hist-05-club-bari': { name: 'Guido Carboni', nationality: 'Italy' }, // Bari
  'real-club-189': { name: 'Renzo Ulivieri', nationality: 'Italy' }, // Bologna
  'tm-club-132806': { name: 'Rolando Maran', nationality: 'Italy' }, // Brescia
  'tm-club-1627': { name: 'Pasquale Marino', nationality: 'Italy' }, // Catania
  'real-club-110908': { name: 'Sergio Buso', nationality: 'Italy' }, // Catanzaro
  'real-club-110915': { name: 'Fabrizio Castori', nationality: 'Italy' }, // Cesena
  'real-club-111434': { name: 'Giorgio Roselli', nationality: 'Italy' }, // Cremonese
  'tm-club-4083': { name: 'Gian Piero Gasperini', nationality: 'Italy' }, // Crotone
  'real-club-111433': { name: 'Domenico Di Carlo', nationality: 'Italy' }, // Mantova
  'real-club-1744': { name: 'Stefano Pioli', nationality: 'Italy' }, // Modena
  'hist-05-club-pescara': { name: 'Maurizio Sarri', nationality: 'Italy' }, // Pescara
  'hist-05-club-piacenza': { name: 'Giuseppe Iachini', nationality: 'Italy' }, // Piacenza
  'tm-club-4111': { name: 'Leonardo Acori', nationality: 'Italy' }, // Rimini
  'tm-club-1103': { name: 'Antonio Sala', nationality: 'Italy' }, // Ternana
  'real-club-54': { name: 'Gianni De Biasi', nationality: 'Italy' }, // Torino
  'tm-club-4271': { name: 'Alessandro Calori', nationality: 'Italy' }, // Triestina
  'real-club-206': { name: 'Massimo Ficcadenti', nationality: 'Italy' }, // Verona
  'tm-club-2655': { name: 'Giancarlo Camolese', nationality: 'Italy' }, // Vicenza

  // Serie C1/A (18/18 verified at 1 July 2005)
  'tm-club-4084': { name: 'Claudio Foscarini', nationality: 'Unknown' }, // Cittadella
  'hist-05-club-fermana': { name: 'Vincenzo Mora & Gianluca De Angelis', nationality: 'Italy' }, // Fermana
  'real-club-110556': { name: 'Giovanni Vavassori', nationality: 'Italy' }, // Genoa
  'hist-05-club-giulianova': { name: 'Francesco Giorgini', nationality: 'Unknown' }, // Giulianova
  'tm-club-4103': { name: 'Marco Rossi', nationality: 'Italy' }, // Lumezzane
  'real-club-111811': { name: 'Giuliano Sonzogni', nationality: 'Unknown' }, // Monza
  'tm-club-6692': { name: 'Antonio Cabrini', nationality: 'Unknown' }, // Novara
  'real-club-110912': { name: 'Maurizio Pellegrino', nationality: 'Unknown' }, // Padova
  'hist-05-club-pavia': { name: 'Marco Torresani', nationality: 'Unknown' }, // Pavia
  'hist-05-club-pizzighettone': { name: 'Roberto Venturato', nationality: 'Unknown' }, // Pizzighettone
  'tm-club-4146': { name: 'Gian Cesare Discepoli', nationality: 'Unknown' }, // Pro Patria
  'hist-05-club-pro-sesto': { name: "Giancarlo D'Astoli", nationality: 'Italy' }, // Pro Sesto
  'tm-club-1105': { name: 'Paolo Dal Fiume', nationality: 'Unknown' }, // Ravenna
  'tm-club-380': { name: 'Maurizio Costantini', nationality: 'Italy' }, // Salernitana
  'tm-club-4330': { name: 'Giuseppe Galderisi', nationality: 'Unknown' }, // Sambenedettese
  'hist-05-club-san-marino': { name: 'Francesco Buglio', nationality: 'Italy' }, // San Marino
  'hist-05-club-spezia': { name: 'Antonio Soda', nationality: 'Unknown' }, // Spezia
  'hist-05-club-teramo': { name: 'Marco Cari', nationality: 'Unknown' }, // Teramo

  // Serie C1/B (18/18 verified at 1 July 2005)
  'hist-05-club-acireale': { name: 'Guido Ugolotti', nationality: 'Unknown' }, // Acireale
  'hist-05-club-chieti': { name: 'Gabriele Morganti', nationality: 'Unknown' }, // Chieti
  'tm-club-704': { name: 'Massimo Morgia', nationality: 'Unknown' }, // Foggia
  'real-club-111657': { name: 'Ivo Iaconi', nationality: 'Unknown' }, // Frosinone
  'hist-05-club-gela': { name: 'Gianluigi Di Mauro', nationality: 'Unknown' }, // Gela J.T.
  'hist-05-club-grosseto': { name: 'Massimiliano Allegri', nationality: 'Unknown' }, // Grosseto
  'real-club-112124': { name: 'Salvatore Vullo', nationality: 'Unknown' }, // Juve Stabia
  'hist-05-club-lanciano': { name: 'Francesco Monaco', nationality: 'Unknown' }, // Lanciano
  'hist-05-club-lucchese': { name: 'Paolo Indiani', nationality: 'Unknown' }, // Lucchese (1-7, not Simoni)
  'hist-05-club-manfredonia': { name: 'Leonardo Bitetto', nationality: 'Unknown' }, // Manfredonia
  'hist-05-club-martina': { name: 'Sauro Trillini', nationality: 'Italy' }, // Martina
  'hist-05-club-massese': { name: "Francesco D'Arrigo", nationality: 'Unknown' }, // Massese
  'real-club-48': { name: 'Edoardo Reja', nationality: 'Unknown' }, // Napoli Soccer
  'tm-club-839': { name: 'Vincenzo Patania', nationality: 'Italy' }, // Perugia
  'real-club-110738': { name: 'Manuele Domenicali', nationality: 'Unknown' }, // Pisa
  'hist-05-club-pistoiese': { name: 'Bruno Tedino', nationality: 'Unknown' }, // Pistoiese
  'hist-05-club-sangiovannese': { name: 'Piero Braglia', nationality: 'Unknown' }, // Sangiovannese
  'tm-club-2253': { name: 'Antonello Cuccureddu', nationality: 'Unknown' }, // Sassari Torres

  // FA Premier League (20/20 verified at 1 July 2005)
  'real-club-1': { name: 'Arsène Wenger', nationality: 'France' },
  'real-club-2': { name: "David O'Leary", nationality: 'Republic of Ireland' },
  'real-club-88': { name: 'Steve Bruce', nationality: 'England' },
  'real-club-3': { name: 'Mark Hughes', nationality: 'Wales' },
  'real-club-4': { name: 'Sam Allardyce', nationality: 'England' },
  'real-club-89': { name: 'Alan Curbishley', nationality: 'England' },
  'real-club-5': { name: 'José Mourinho', nationality: 'Portugal' },
  'real-club-7': { name: 'David Moyes', nationality: 'Scotland' },
  'real-club-144': { name: 'Chris Coleman', nationality: 'Wales' },
  'real-club-9': { name: 'Rafael Benítez', nationality: 'Spain' },
  'real-club-10': { name: 'Stuart Pearce', nationality: 'England' },
  'real-club-11': { name: 'Alex Ferguson', nationality: 'Scotland' },
  'real-club-12': { name: 'Steve McClaren', nationality: 'England' },
  'real-club-13': { name: 'Graeme Souness', nationality: 'Scotland' },
  'real-club-1790': { name: 'Alain Perrin', nationality: 'France' },
  'real-club-106': { name: 'Mick McCarthy', nationality: 'Republic of Ireland' },
  'real-club-18': { name: 'Martin Jol', nationality: 'Netherlands' },
  'real-club-109': { name: 'Bryan Robson', nationality: 'England' },
  'real-club-19': { name: 'Alan Pardew', nationality: 'England' },
  'real-club-1917': { name: 'Paul Jewell', nationality: 'England' },

  // Bundesliga (18/18 verified at 1 July 2005)
  'real-club-159': { name: 'Thomas von Heesen', nationality: 'Germany' },
  'real-club-32': { name: 'Klaus Augenthaler', nationality: 'Germany' },
  'real-club-21': { name: 'Felix Magath', nationality: 'Germany' },
  'real-club-22': { name: 'Bert van Marwijk', nationality: 'Netherlands' },
  'real-club-23': { name: 'Horst Köppel', nationality: 'Germany' },
  'real-club-1825': { name: 'Norbert Meier', nationality: 'Germany' },
  'real-club-1824': { name: 'Friedhelm Funkel', nationality: 'Germany' },
  'real-club-28': { name: 'Thomas Doll', nationality: 'Germany' },
  'real-club-485': { name: 'Ewald Lienen', nationality: 'Germany' },
  'real-club-166': { name: 'Falko Götz', nationality: 'Germany' },
  'real-club-29': { name: 'Michael Henke', nationality: 'Germany' },
  'real-club-31': { name: 'Uwe Rapolder', nationality: 'Germany' },
  'real-club-169': { name: 'Jürgen Klopp', nationality: 'Germany' },
  'real-club-171': { name: 'Wolfgang Wolf', nationality: 'Germany' },
  'real-club-34': { name: 'Ralf Rangnick', nationality: 'Germany' },
  'real-club-36': { name: 'Giovanni Trapattoni', nationality: 'Italy' },
  'real-club-38': { name: 'Thomas Schaaf', nationality: 'Germany' },
  'real-club-175': { name: 'Holger Fach', nationality: 'Germany' },

  // La Liga (20/20 verified at 1 July 2005)
  'real-club-240': { name: 'Carlos Bianchi', nationality: 'Argentina' },
  'real-club-241': { name: 'Frank Rijkaard', nationality: 'Netherlands' },
  'real-club-242': { name: 'Joaquín Caparrós', nationality: 'Spain' },
  'real-club-243': { name: 'Vanderlei Luxemburgo', nationality: 'Brazil' },
  'real-club-452': { name: 'Miguel Ángel Lotina', nationality: 'Spain' },
  'real-club-1860': { name: 'Bernd Schuster', nationality: 'Germany' },
  'real-club-573': { name: 'Antonio Tapia', nationality: 'Spain' }, // MW 1-21
  'real-club-453': { name: 'Héctor Cúper', nationality: 'Argentina' }, // MW 1-23
  'real-club-449': { name: 'Lorenzo Serra Ferrer', nationality: 'Spain' },
  'hist-05-club-zaragoza': { name: 'Víctor Muñoz', nationality: 'Spain' },
  'real-club-483': { name: 'Manuel Pellegrini', nationality: 'Chile' },
  'real-club-461': { name: 'Quique Sánchez Flores', nationality: 'Spain' },
  'real-club-481': { name: 'Juande Ramos', nationality: 'Spain' },
  'real-club-479': { name: 'Javier Aguirre', nationality: 'Mexico' },
  'real-club-448': { name: 'Javier Clemente', nationality: 'Spain' },
  'real-club-1968': { name: 'Víctor Espárrago', nationality: 'Uruguay' },
  'real-club-450': { name: 'Fernando Vázquez', nationality: 'Spain' },
  'real-club-456': { name: 'Nando Yosu', nationality: 'Spain' },
  'real-club-463': { name: 'Chuchi Cos', nationality: 'Unknown' }, // Alavés (confirmed 27 Jun 2005; pre-season Monfort note)
  'real-club-457': { name: 'José María Amorrortu', nationality: 'Spain' }, // Real Sociedad

  // Ligue 1 (20/20 verified/partial at 1 July 2005)
  'hist-05-club-ajaccio': { name: 'Rolland Courbis', nationality: 'France' },
  'hist-05-club-bordeaux': { name: 'Ricardo', nationality: 'Brazil' },
  'real-club-1739': { name: 'Frédéric Hantz', nationality: 'France' }, // Le Mans (partial verified)
  'real-club-68': { name: 'Joël Muller', nationality: 'France' },
  'real-club-71': { name: 'Serge Le Dizet', nationality: 'France' },
  'real-club-66': { name: 'Gérard Houllier', nationality: 'France' },
  'real-club-219': { name: 'Jean Fernandez', nationality: 'France' },
  'real-club-73': { name: 'Laurent Fournier', nationality: 'France' }, // until 27 Dec 2005 (not Guy Lacombe)
  'real-club-74': { name: 'László Bölöni', nationality: 'Romania' },
  'real-club-1819': { name: 'Élie Baup', nationality: 'France' },
  'tm-club-750': { name: 'Dominique Bijotat', nationality: 'France' }, // arrived Summer 2005 (not Guy Lacombe)
  'real-club-1809': { name: 'Erick Mombaerts', nationality: 'France' },
  'real-club-57': { name: 'Jacques Santini', nationality: 'France' }, // Auxerre (replaced Guy Roux 7/8 Jun 2005)
  'real-club-64': { name: 'Francis Gillot', nationality: 'Unknown' }, // Lens
  'real-club-65': { name: 'Claude Puel', nationality: 'Unknown' }, // Lille
  'real-club-69': { name: 'Didier Deschamps', nationality: 'France' }, // Monaco (1 Jul - 18/19 Sep 2005; NOT Guidolin)
  'real-club-1823': { name: 'Pablo Correa', nationality: 'Unknown' }, // Nancy
  'real-club-72': { name: 'Frédéric Antonetti', nationality: 'Unknown' }, // Nice
  'real-club-76': { name: 'Jacky Duguépéroux', nationality: 'Unknown' }, // Strasbourg
  'real-club-294': { name: 'Jean-Marc Furlan', nationality: 'Unknown' }, // Troyes
};

const STADIUM_OVERRIDES_2005_06: Readonly<Record<string, string>> = {
  'real-club-45': 'Stadio delle Alpi',
  'real-club-1': 'Arsenal Stadium (Highbury)',
  'real-club-10': 'City of Manchester Stadium',
  'real-club-18': 'White Hart Lane',
  'real-club-19': 'Boleyn Ground',
  'real-club-1917': 'JJB Stadium',
  'real-club-21': 'Allianz Arena',
  'real-club-36': 'Gottlieb-Daimler-Stadion',
  'real-club-22': 'Westfalenstadion',
  'real-club-28': 'AOL Arena',
  'real-club-34': 'Arena AufSchalke',
  'real-club-479': 'Estadio El Sadar (Reyno de Navarra)',
};

interface Historical2005Spec {
  readonly slug: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly age: number;
  readonly dob?: string;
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
  readonly summer2005Signing?: boolean;
  readonly onLoanFromClubId?: string;
}

function pSpec(
  slug: string,
  firstName: string,
  lastName: string,
  age: number,
  nationality: string,
  clubId: string,
  primaryPosition: Position,
  secondaryPositions: readonly Position[],
  baselineOvr: number,
  potential: number,
  summer2005Signing = false,
  preferredFoot: 'Left' | 'Right' = 'Right',
  playStyles?: readonly { readonly id: PlayStyleId; readonly level: 'Base' | 'Plus' }[],
  onLoanFromClubId?: string
): Historical2005Spec {
  return {
    slug,
    firstName,
    lastName,
    age,
    nationality,
    clubId,
    primaryPosition,
    secondaryPositions,
    baselineOvr,
    potential,
    summer2005Signing,
    preferredFoot,
    playStyles,
    onLoanFromClubId,
  };
}

function csvRosterSpec(
  slug: string,
  firstName: string,
  lastName: string,
  dob: string,
  nationality: string,
  clubId: string,
  clubPrestige: number,
  primaryPosition: Position,
  secondaryPositions: readonly Position[] = [],
  summer2005Signing = false
): Historical2005Spec {
  const [yStr, mStr, dStr] = dob.split('-');
  const age = computeAgeOnJuly1_2005(Number(yStr), Number(mStr), Number(dStr));
  const h = hashStr(slug);
  const delta = (h % 5) - 2; // deterministic [-2..+2] around club prestige - 2
  const youthOffset = age <= 18 ? -6 : 0;
  const baselineOvr = Math.max(62, Math.min(85, clubPrestige - 2 + delta + youthOffset));
  const potential =
    age >= 30
      ? baselineOvr
      : age === 29
        ? baselineOvr + (h % 2)
        : Math.min(89, baselineOvr + (age <= 21 ? 8 : age <= 24 ? 3 : 1));
  return {
    slug,
    firstName,
    lastName,
    age,
    dob,
    nationality,
    clubId,
    primaryPosition,
    secondaryPositions,
    baselineOvr,
    potential,
    summer2005Signing,
    preferredFoot: 'Right',
  };
}

const VERIFIED_PLAYERS_2005_06: readonly Historical2005Spec[] = [
  // ================= PRESERVED CORE LEGENDS (existing hist-05-* IDs) =================
  {
    slug: 'ronaldinho',
    firstName: '',
    lastName: 'Ronaldinho',
    age: 25,
    dob: '1980-03-21',
    nationality: 'Brazil',
    clubId: 'real-club-241',
    primaryPosition: 'CAM',
    secondaryPositions: ['LW', 'LM'],
    baselineOvr: 94,
    potential: 95,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 5,
    heightCm: 181,
    weightKg: 80,
    attributes: { pace: 89, shooting: 88, passing: 91, dribbling: 96, defending: 34, physical: 76 },
    playStyles: [
      { id: 'flair', level: 'Plus' },
      { id: 'technical', level: 'Plus' },
      { id: 'dead-ball', level: 'Plus' },
    ],
    wageWeekly: 250_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'etoo',
    firstName: 'Samuel',
    lastName: "Eto'o",
    age: 24,
    dob: '1981-03-10',
    nationality: 'Cameroon',
    clubId: 'real-club-241',
    primaryPosition: 'ST',
    secondaryPositions: [],
    baselineOvr: 90,
    potential: 92,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    heightCm: 180,
    weightKg: 75,
    attributes: { pace: 93, shooting: 89, passing: 75, dribbling: 88, defending: 36, physical: 75 },
    playStyles: [
      { id: 'quick-step', level: 'Plus' },
      { id: 'finesse-shot', level: 'Base' },
    ],
    wageWeekly: 180_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'messi',
    firstName: 'Lionel',
    lastName: 'Messi',
    age: 18,
    dob: '1987-06-24',
    nationality: 'Argentina',
    clubId: 'real-club-241',
    primaryPosition: 'RW',
    secondaryPositions: ['CAM'],
    baselineOvr: 81,
    potential: 95,
    preferredFoot: 'Left',
    weakFoot: 3,
    skillMoves: 4,
    heightCm: 169,
    weightKg: 67,
    attributes: { pace: 88, shooting: 76, passing: 78, dribbling: 91, defending: 24, physical: 56 },
    playStyles: [
      { id: 'technical', level: 'Plus' },
      { id: 'quick-step', level: 'Base' },
    ],
    wageWeekly: 55_000,
    contractYearsLeft: 5,
  },
  {
    slug: 'kaka',
    firstName: '',
    lastName: 'Kaká',
    age: 23,
    nationality: 'Brazil',
    clubId: 'real-club-47',
    primaryPosition: 'CAM',
    secondaryPositions: ['CM'],
    baselineOvr: 90,
    potential: 93,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    heightCm: 186,
    weightKg: 78,
    attributes: { pace: 91, shooting: 86, passing: 87, dribbling: 91, defending: 36, physical: 74 },
    playStyles: [
      { id: 'rapid', level: 'Plus' },
      { id: 'incisive-pass', level: 'Base' },
    ],
    wageWeekly: 185_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'shevchenko',
    firstName: 'Andriy',
    lastName: 'Shevchenko',
    age: 28,
    nationality: 'Ukraine',
    clubId: 'real-club-47',
    primaryPosition: 'ST',
    secondaryPositions: [],
    baselineOvr: 91,
    potential: 91,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    heightCm: 183,
    weightKg: 72,
    attributes: { pace: 89, shooting: 92, passing: 77, dribbling: 86, defending: 36, physical: 78 },
    playStyles: [
      { id: 'power-shot', level: 'Plus' },
      { id: 'finesse-shot', level: 'Plus' },
    ],
    wageWeekly: 205_000,
    contractYearsLeft: 3,
  },
  {
    slug: 'maldini',
    firstName: 'Paolo',
    lastName: 'Maldini',
    age: 37,
    nationality: 'Italy',
    clubId: 'real-club-47',
    primaryPosition: 'CB',
    secondaryPositions: ['LB'],
    baselineOvr: 88,
    potential: 88,
    preferredFoot: 'Left',
    weakFoot: 5,
    skillMoves: 2,
    heightCm: 186,
    weightKg: 85,
    attributes: { pace: 72, shooting: 52, passing: 74, dribbling: 72, defending: 93, physical: 80 },
    playStyles: [
      { id: 'anticipate', level: 'Plus' },
      { id: 'intercept', level: 'Plus' },
    ],
    wageWeekly: 145_000,
    contractYearsLeft: 2,
  },
  {
    slug: 'buffon',
    firstName: 'Gianluigi',
    lastName: 'Buffon',
    age: 27,
    nationality: 'Italy',
    clubId: 'real-club-45',
    primaryPosition: 'GK',
    secondaryPositions: [],
    baselineOvr: 91,
    potential: 92,
    preferredFoot: 'Right',
    weakFoot: 2,
    skillMoves: 1,
    heightCm: 191,
    weightKg: 83,
    attributes: { pace: 52, shooting: 76, passing: 75, dribbling: 88, defending: 92, physical: 91 },
    playStyles: [{ id: 'far-reach', level: 'Plus' }],
    wageWeekly: 185_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'del-piero',
    firstName: 'Alessandro',
    lastName: 'Del Piero',
    age: 30,
    nationality: 'Italy',
    clubId: 'real-club-45',
    primaryPosition: 'CAM',
    secondaryPositions: ['ST'],
    baselineOvr: 88,
    potential: 88,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    heightCm: 174,
    weightKg: 74,
    attributes: { pace: 77, shooting: 89, passing: 86, dribbling: 89, defending: 30, physical: 66 },
    playStyles: [
      { id: 'finesse-shot', level: 'Plus' },
      { id: 'dead-ball', level: 'Plus' },
    ],
    wageWeekly: 165_000,
    contractYearsLeft: 3,
  },
  {
    slug: 'nedved',
    firstName: 'Pavel',
    lastName: 'Nedvěd',
    age: 32,
    nationality: 'Czechia',
    clubId: 'real-club-45',
    primaryPosition: 'LM',
    secondaryPositions: ['CAM', 'CM'],
    baselineOvr: 89,
    potential: 89,
    preferredFoot: 'Right',
    weakFoot: 5,
    skillMoves: 4,
    heightCm: 177,
    weightKg: 70,
    attributes: { pace: 82, shooting: 86, passing: 87, dribbling: 87, defending: 58, physical: 80 },
    playStyles: [
      { id: 'power-shot', level: 'Plus' },
      { id: 'relentless', level: 'Plus' },
    ],
    wageWeekly: 160_000,
    contractYearsLeft: 2,
  },
  {
    slug: 'zidane',
    firstName: 'Zinedine',
    lastName: 'Zidane',
    age: 33,
    nationality: 'France',
    clubId: 'real-club-243',
    primaryPosition: 'CAM',
    secondaryPositions: ['CM'],
    baselineOvr: 90,
    potential: 90,
    preferredFoot: 'Right',
    weakFoot: 5,
    skillMoves: 5,
    heightCm: 185,
    weightKg: 80,
    attributes: { pace: 72, shooting: 84, passing: 93, dribbling: 94, defending: 54, physical: 78 },
    playStyles: [
      { id: 'first-touch', level: 'Plus' },
      { id: 'technical', level: 'Plus' },
    ],
    wageWeekly: 220_000,
    contractYearsLeft: 1,
  },
  {
    slug: 'ronaldo-nazario',
    firstName: '',
    lastName: 'Ronaldo',
    age: 28,
    nationality: 'Brazil',
    clubId: 'real-club-243',
    primaryPosition: 'ST',
    secondaryPositions: [],
    baselineOvr: 90,
    potential: 90,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 5,
    heightCm: 183,
    weightKg: 82,
    attributes: { pace: 88, shooting: 92, passing: 77, dribbling: 91, defending: 28, physical: 76 },
    playStyles: [
      { id: 'quick-step', level: 'Plus' },
      { id: 'finesse-shot', level: 'Plus' },
    ],
    wageWeekly: 230_000,
    contractYearsLeft: 2,
  },
  {
    slug: 'henry',
    firstName: 'Thierry',
    lastName: 'Henry',
    age: 27,
    nationality: 'France',
    clubId: 'real-club-1',
    primaryPosition: 'ST',
    secondaryPositions: ['LW'],
    baselineOvr: 92,
    potential: 92,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    heightCm: 188,
    weightKg: 83,
    attributes: { pace: 94, shooting: 91, passing: 84, dribbling: 91, defending: 34, physical: 78 },
    playStyles: [
      { id: 'finesse-shot', level: 'Plus' },
      { id: 'rapid', level: 'Plus' },
    ],
    wageWeekly: 210_000,
    contractYearsLeft: 3,
  },
  {
    slug: 'lampard',
    firstName: 'Frank',
    lastName: 'Lampard',
    age: 27,
    nationality: 'England',
    clubId: 'real-club-5',
    primaryPosition: 'CM',
    secondaryPositions: ['CAM'],
    baselineOvr: 89,
    potential: 90,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 3,
    heightCm: 184,
    weightKg: 89,
    attributes: { pace: 74, shooting: 88, passing: 88, dribbling: 81, defending: 70, physical: 82 },
    playStyles: [
      { id: 'power-shot', level: 'Plus' },
      { id: 'relentless', level: 'Base' },
    ],
    wageWeekly: 185_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'cristiano-ronaldo',
    firstName: 'Cristiano',
    lastName: 'Ronaldo',
    age: 20,
    nationality: 'Portugal',
    clubId: 'real-club-11',
    primaryPosition: 'RM',
    secondaryPositions: ['LM', 'RW'],
    baselineOvr: 84,
    potential: 94,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 5,
    heightCm: 185,
    weightKg: 78,
    attributes: { pace: 91, shooting: 80, passing: 77, dribbling: 90, defending: 32, physical: 72 },
    playStyles: [
      { id: 'flair', level: 'Plus' },
      { id: 'rapid', level: 'Base' },
    ],
    wageWeekly: 95_000,
    contractYearsLeft: 5,
  },
  {
    slug: 'rooney',
    firstName: 'Wayne',
    lastName: 'Rooney',
    age: 19,
    nationality: 'England',
    clubId: 'real-club-11',
    primaryPosition: 'ST',
    secondaryPositions: ['CAM'],
    baselineOvr: 86,
    potential: 91,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 3,
    heightCm: 176,
    weightKg: 82,
    attributes: { pace: 86, shooting: 86, passing: 80, dribbling: 85, defending: 46, physical: 85 },
    playStyles: [{ id: 'power-shot', level: 'Plus' }],
    wageWeekly: 110_000,
    contractYearsLeft: 5,
  },
  {
    slug: 'gerrard',
    firstName: 'Steven',
    lastName: 'Gerrard',
    age: 25,
    nationality: 'England',
    clubId: 'real-club-9',
    primaryPosition: 'CM',
    secondaryPositions: ['CAM', 'CDM'],
    baselineOvr: 89,
    potential: 91,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 3,
    heightCm: 183,
    weightKg: 83,
    attributes: { pace: 81, shooting: 86, passing: 88, dribbling: 82, defending: 76, physical: 85 },
    playStyles: [{ id: 'long-ball-pass', level: 'Plus' }],
    wageWeekly: 165_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'totti',
    firstName: 'Francesco',
    lastName: 'Totti',
    age: 28,
    nationality: 'Italy',
    clubId: 'real-club-52',
    primaryPosition: 'CAM',
    secondaryPositions: ['ST'],
    baselineOvr: 89,
    potential: 90,
    preferredFoot: 'Right',
    weakFoot: 5,
    skillMoves: 4,
    heightCm: 180,
    weightKg: 82,
    attributes: { pace: 76, shooting: 89, passing: 90, dribbling: 89, defending: 34, physical: 76 },
    playStyles: [
      { id: 'incisive-pass', level: 'Plus' },
      { id: 'finesse-shot', level: 'Plus' },
    ],
    wageWeekly: 165_000,
    contractYearsLeft: 4,
  },
  {
    slug: 'adriano',
    firstName: '',
    lastName: 'Adriano',
    age: 23,
    nationality: 'Brazil',
    clubId: 'real-club-44',
    primaryPosition: 'ST',
    secondaryPositions: [],
    baselineOvr: 89,
    potential: 92,
    preferredFoot: 'Left',
    weakFoot: 2,
    skillMoves: 4,
    heightCm: 189,
    weightKg: 87,
    attributes: { pace: 87, shooting: 92, passing: 74, dribbling: 85, defending: 32, physical: 93 },
    playStyles: [{ id: 'power-shot', level: 'Plus' }],
    wageWeekly: 170_000,
    contractYearsLeft: 4,
  },

  // ================= SUMMER 2005 TRANSFERS & ANTI-ANACHRONISM GUARDS =================
  // Inter (Figo, Samuel, Solari IN from Real Madrid)
  pSpec('figo', 'Luís', 'Figo', 32, 'Portugal', 'real-club-44', 'RW', ['RM', 'CAM'], 87, 87, true, 'Right', [{ id: 'whipped-pass', level: 'Plus' }]),
  pSpec('samuel', 'Walter', 'Samuel', 27, 'Argentina', 'real-club-44', 'CB', [], 87, 88, true, 'Left', [{ id: 'anticipate', level: 'Plus' }]),
  pSpec('solari', 'Santiago', 'Solari', 28, 'Argentina', 'real-club-44', 'LM', ['LW', 'CM'], 81, 81, true, 'Left'),
  // Newcastle United (Michael Owen IN from Real Madrid)
  pSpec('owen', 'Michael', 'Owen', 25, 'England', 'real-club-13', 'ST', [], 86, 87, true, 'Right', [{ id: 'quick-step', level: 'Plus' }]),
  // Real Madrid (Casillas + Ramos, Robinho, Baptista, Carlos Diogo, Pablo García IN)
  pSpec('casillas', 'Iker', 'Casillas', 24, 'Spain', 'real-club-243', 'GK', [], 89, 92, false, 'Left', [{ id: 'far-reach', level: 'Plus' }]),
  pSpec('sergio-ramos', 'Sergio', 'Ramos', 19, 'Spain', 'real-club-243', 'CB', ['RB'], 81, 91, true, 'Right', [{ id: 'power-header', level: 'Plus' }]),
  pSpec('robinho', '', 'Robinho', 21, 'Brazil', 'real-club-243', 'LW', ['ST', 'CAM'], 84, 90, true, 'Right', [{ id: 'flair', level: 'Plus' }]),
  pSpec('julio-baptista', 'Júlio', 'Baptista', 23, 'Brazil', 'real-club-243', 'CAM', ['ST', 'CM'], 84, 87, true, 'Right', [{ id: 'power-shot', level: 'Plus' }]),
  pSpec('carlos-diogo', 'Carlos', 'Diogo', 21, 'Uruguay', 'real-club-243', 'RB', ['RM'], 77, 83, true),
  pSpec('pablo-garcia', 'Pablo', 'García', 28, 'Uruguay', 'real-club-243', 'CDM', ['CM'], 79, 80, true, 'Left'),
  // Juventus 2005/06 pre-Calciopoli core
  pSpec('ibrahimovic', 'Zlatan', 'Ibrahimović', 23, 'Sweden', 'real-club-45', 'ST', [], 88, 92, false, 'Right', [{ id: 'acrobatic', level: 'Plus' }]),
  pSpec('vieira', 'Patrick', 'Vieira', 29, 'France', 'real-club-45', 'CDM', ['CM'], 89, 90, true, 'Right', [{ id: 'intercept', level: 'Plus' }]),
  pSpec('cannavaro', 'Fabio', 'Cannavaro', 31, 'Italy', 'real-club-45', 'CB', [], 90, 90, false, 'Right', [{ id: 'anticipate', level: 'Plus' }]),
  { ...pSpec('thuram', 'Lilian', 'Thuram', 33, 'France', 'real-club-45', 'CB', ['RB'], 87, 87, false, 'Right'), dob: '1972-01-01' },
  pSpec('zambrotta', 'Gianluca', 'Zambrotta', 28, 'Italy', 'real-club-45', 'LB', ['RB', 'LM'], 87, 88, false, 'Right'),
  pSpec('emerson', '', 'Emerson', 29, 'Brazil', 'real-club-45', 'CDM', ['CM'], 86, 87),
  pSpec('mutu', 'Adrian', 'Mutu', 26, 'Romania', 'real-club-45', 'LW', ['ST'], 83, 85),
  pSpec('trezeguet', 'David', 'Trezeguet', 27, 'France', 'real-club-45', 'ST', [], 88, 89, false, 'Right', [{ id: 'power-header', level: 'Plus' }]),
  pSpec('chiellini', 'Giorgio', 'Chiellini', 20, 'Italy', 'real-club-45', 'LB', ['CB'], 76, 88, false, 'Left'),
  pSpec('camoranesi', 'Mauro', 'Camoranesi', 28, 'Italy', 'real-club-45', 'RM', ['RW'], 85, 85),
  // AC Milan
  pSpec('dida', '', 'Dida', 31, 'Brazil', 'real-club-47', 'GK', [], 87, 87, false, 'Left', [{ id: 'far-reach', level: 'Plus' }]),
  // Bayer Leverkusen (Berbatov stays until July 1, 2006)
  pSpec('berbatov', 'Dimitar', 'Berbatov', 24, 'Bulgaria', 'real-club-32', 'ST', [], 85, 88, false, 'Right', [{ id: 'first-touch', level: 'Plus' }]),
  // Bayern Munich (Lahm returns from Stuttgart loan)
  pSpec('lahm', 'Philipp', 'Lahm', 21, 'Germany', 'real-club-21', 'LB', ['RB'], 83, 89, true),
  // Arsenal (Hleb IN from Stuttgart)
  pSpec('hleb', 'Alexander', 'Hleb', 24, 'Belarus', 'real-club-1', 'CAM', ['RM', 'LM'], 82, 85, true),
  // Schalke 04 (Kurányi IN from Stuttgart)
  pSpec('kuranyi', 'Kevin', 'Kurányi', 23, 'Germany', 'real-club-34', 'ST', [], 82, 85, true),
  // VfB Stuttgart (Summer 2005 verified arrivals + Hildebrand)
  pSpec('hildebrand', 'Timo', 'Hildebrand', 26, 'Germany', 'real-club-36', 'GK', [], 83, 85),
  pSpec('tomasson', 'Jon Dahl', 'Tomasson', 28, 'Denmark', 'real-club-36', 'ST', ['CAM'], 82, 82, true),
  pSpec('hitzlsperger', 'Thomas', 'Hitzlsperger', 23, 'Germany', 'real-club-36', 'CM', ['CDM'], 78, 82, true, 'Left'),
  pSpec('bierofka', 'Daniel', 'Bierofka', 26, 'Germany', 'real-club-36', 'LM', ['RM'], 76, 78, true),
  pSpec('magnin', 'Ludovic', 'Magnin', 26, 'Switzerland', 'real-club-36', 'LB', [], 76, 78, true, 'Left'),
  pSpec('gronkjaer', 'Jesper', 'Grønkjær', 27, 'Denmark', 'real-club-36', 'RW', ['LW'], 79, 80, true),
  pSpec('ljuboja', 'Danijel', 'Ljuboja', 26, 'Serbia', 'real-club-36', 'ST', [], 78, 80, true),
  // Roma (Cassano still at Roma on 1 July 2005; winter 2006 Real Madrid transfer excluded)
  pSpec('cassano', 'Antonio', 'Cassano', 22, 'Italy', 'real-club-52', 'ST', ['CAM'], 85, 89),
  // Sevilla (Summer 2005 IN)
  pSpec('palop', 'Andrés', 'Palop', 31, 'Spain', 'real-club-481', 'GK', [], 81, 81, true),
  pSpec('maresca', 'Enzo', 'Maresca', 25, 'Italy', 'real-club-481', 'CM', ['CDM'], 79, 82, true),

  // ================= AS SAINT-ÉTIENNE (26 players, 3 GK — verified ISO DOBs) =================
  csvRosterSpec('asse-janot', 'Jérémie', 'Janot', '1977-10-11', 'Unknown', 'real-club-1819', 72, 'GK'),
  csvRosterSpec('asse-viviani', 'Jody', 'Viviani', '1982-01-25', 'Unknown', 'real-club-1819', 72, 'GK'),
  csvRosterSpec('asse-moulin', 'Jessy', 'Moulin', '1986-01-13', 'Unknown', 'real-club-1819', 72, 'GK'),
  csvRosterSpec('asse-diawara', 'Fousseni', 'Diawara', '1980-08-28', 'Mali', 'real-club-1819', 72, 'CB', ['RB']),
  csvRosterSpec('asse-hognon', 'Vincent', 'Hognon', '1974-08-16', 'Unknown', 'real-club-1819', 72, 'CB'),
  csvRosterSpec('asse-camara', 'Zoumana', 'Camara', '1979-04-03', 'Unknown', 'real-club-1819', 72, 'CB'),
  csvRosterSpec('asse-ilunga', 'Hérita', 'Ilunga', '1982-02-25', 'Unknown', 'real-club-1819', 72, 'LB'),
  csvRosterSpec('asse-perquis', 'Damien', 'Perquis', '1984-04-10', 'Unknown', 'real-club-1819', 72, 'CB'),
  csvRosterSpec('asse-dabo', 'Mouhamadou', 'Dabo', '1986-11-28', 'France', 'real-club-1819', 72, 'RB', ['LB']),
  csvRosterSpec('asse-basto', 'Bruno', 'Basto', '1978-05-21', 'Unknown', 'real-club-1819', 72, 'LB'),
  csvRosterSpec('asse-kamara', 'Abdelaziz', 'Kamara', '1984-04-10', 'Unknown', 'real-club-1819', 72, 'CB'),
  csvRosterSpec('asse-tiene', 'Siaka', 'Tiéné', '1982-02-22', 'Ivory Coast', 'real-club-1819', 72, 'LB', ['LM']),
  csvRosterSpec('asse-yahia', 'Alaeddine', 'Yahia', '1981-09-26', 'Unknown', 'real-club-1819', 72, 'CB'),
  csvRosterSpec('asse-sable', 'Julien', 'Sablé', '1980-09-11', 'France', 'real-club-1819', 72, 'CM', ['CDM']),
  csvRosterSpec('asse-perrin', 'Loïc', 'Perrin', '1985-08-07', 'France', 'real-club-1819', 72, 'CM', ['CB']),
  csvRosterSpec('asse-hellebuyck', 'David', 'Hellebuyck', '1979-05-12', 'Unknown', 'real-club-1819', 72, 'CM', ['LM']),
  csvRosterSpec('asse-houri', 'Samy', 'Houri', '1985-08-09', 'Unknown', 'real-club-1819', 72, 'CM'),
  csvRosterSpec('asse-zokora', 'Didier', 'Zokora', '1980-12-14', 'Ivory Coast', 'real-club-1819', 72, 'CDM', ['CM']),
  csvRosterSpec('asse-piatti', 'Ignacio', 'Piatti', '1985-02-04', 'Unknown', 'real-club-1819', 72, 'CAM', ['CM']),
  csvRosterSpec('asse-feindouno', 'Pascal', 'Feindouno', '1981-02-27', 'Unknown', 'real-club-1819', 72, 'RW', ['ST']),
  csvRosterSpec('asse-gomis', 'Bafétimbi', 'Gomis', '1988-08-06', 'France', 'real-club-1819', 72, 'ST'),
  csvRosterSpec('asse-mazure', 'Sébastien', 'Mazure', '1979-03-20', 'Unknown', 'real-club-1819', 72, 'ST'),
  csvRosterSpec('asse-mendy', 'Frédéric', 'Mendy', '1981-11-06', 'Unknown', 'real-club-1819', 72, 'ST', ['LW']),
  csvRosterSpec('asse-piquionne', 'Frédéric', 'Piquionne', '1978-12-08', 'Unknown', 'real-club-1819', 72, 'ST'),
  csvRosterSpec('asse-sakho', 'Lamine', 'Sakho', '1977-09-28', 'Unknown', 'real-club-1819', 72, 'ST'),
  csvRosterSpec('asse-postiga', 'Hélder', 'Postiga', '1980-08-02', 'Portugal', 'real-club-1819', 72, 'ST'),

  // ================= TOULOUSE FC (27 players, 3 GK — verified ISO DOBs) =================
  csvRosterSpec('toulouse-revault', 'Christophe', 'Revault', '1972-03-22', 'France', 'real-club-1809', 76, 'GK'),
  csvRosterSpec('toulouse-douchez', 'Nicolas', 'Douchez', '1980-04-24', 'France', 'real-club-1809', 76, 'GK'),
  csvRosterSpec('toulouse-benvegnu', 'Benoît', 'Benvegnu', '1985-01-18', 'France', 'real-club-1809', 76, 'GK'),
  csvRosterSpec('toulouse-congre', 'Daniel', 'Congré', '1985-04-05', 'France', 'real-club-1809', 76, 'CB'),
  csvRosterSpec('toulouse-arribage', 'Dominique', 'Arribagé', '1971-04-11', 'France', 'real-club-1809', 76, 'CB'),
  csvRosterSpec('toulouse-mathieu', 'Jérémy', 'Mathieu', '1983-10-29', 'France', 'real-club-1809', 76, 'LB', ['LM'], true),
  csvRosterSpec('toulouse-lievre', 'Stéphane', 'Lièvre', '1972-10-03', 'France', 'real-club-1809', 76, 'LB', ['CB']),
  csvRosterSpec('toulouse-dao', 'Issoumaïla', 'Dao', '1983-10-27', 'Ivory Coast', 'real-club-1809', 76, 'RB', ['CB']),
  csvRosterSpec('toulouse-aubey', 'Lucien', 'Aubey', '1984-05-24', 'France', 'real-club-1809', 76, 'LB'),
  csvRosterSpec('toulouse-ebondo', 'Albin', 'Ebondo', '1984-02-23', 'France', 'real-club-1809', 76, 'RB'),
  csvRosterSpec('toulouse-bedimo', 'Henri', 'Bedimo', '1984-06-04', 'Cameroon', 'real-club-1809', 76, 'LB'),
  csvRosterSpec('toulouse-fofana', 'Mohamed', 'Fofana', '1985-03-07', 'France', 'real-club-1809', 76, 'RB', ['CB']),
  csvRosterSpec('toulouse-cardy', 'Julien', 'Cardy', '1981-09-29', 'France', 'real-club-1809', 76, 'CDM'),
  csvRosterSpec('toulouse-giresse', 'Thibault', 'Giresse', '1981-05-25', 'France', 'real-club-1809', 76, 'CAM'),
  csvRosterSpec('toulouse-sirieix', 'Pantxi', 'Sirieix', '1980-10-07', 'France', 'real-club-1809', 76, 'CDM'),
  csvRosterSpec('toulouse-abdessadki', 'Yacine', 'Abdessadki', '1981-01-01', 'France', 'real-club-1809', 76, 'CAM', [], true),
  csvRosterSpec('toulouse-taider', 'Nabil', 'Taïder', '1983-04-26', 'France', 'real-club-1809', 76, 'CDM'),
  csvRosterSpec('toulouse-emana', 'Achille', 'Emana', '1982-06-05', 'Cameroon', 'real-club-1809', 76, 'CAM'),
  csvRosterSpec('toulouse-bonnet', 'Alexandre', 'Bonnet', '1986-10-17', 'France', 'real-club-1809', 76, 'CAM'),
  csvRosterSpec('toulouse-dieuze', 'Nicolas', 'Dieuze', '1979-05-07', 'France', 'real-club-1809', 76, 'CDM'),
  csvRosterSpec('toulouse-batlles', 'Laurent', 'Batlles', '1975-09-23', 'France', 'real-club-1809', 76, 'CAM', [], true),
  csvRosterSpec('toulouse-moreira', 'Daniel', 'Moreira', '1977-08-08', 'France', 'real-club-1809', 76, 'ST'),
  csvRosterSpec('toulouse-santos', 'Francileudo', 'Santos', '1979-03-20', 'Tunisia', 'real-club-1809', 76, 'ST', [], true),
  csvRosterSpec('toulouse-bergougnoux', 'Bryan', 'Bergougnoux', '1983-01-12', 'France', 'real-club-1809', 76, 'CAM', ['ST'], true),
  csvRosterSpec('toulouse-mansare', 'Fodé', 'Mansaré', '1981-09-03', 'Guinea', 'real-club-1809', 76, 'LW', [], true),
  csvRosterSpec('toulouse-psaume', 'Benjamin', 'Psaume', '1985-01-12', 'France', 'real-club-1809', 76, 'ST'),
  csvRosterSpec('toulouse-akpa-akpro', 'Jean-Louis', 'Akpa Akpro', '1985-01-04', 'Ivory Coast', 'real-club-1809', 76, 'ST'),

  // ================= OLYMPIQUE LYONNAIS (27 players, 4 GK — verified ISO DOBs) =================
  csvRosterSpec('ol-coupet', 'Grégory', 'Coupet', '1972-12-31', 'France', 'real-club-66', 80, 'GK'),
  csvRosterSpec('ol-hartock', 'Joan', 'Hartock', '1987-02-17', 'Unknown', 'real-club-66', 80, 'GK'),
  csvRosterSpec('ol-vercoutre', 'Rémy', 'Vercoutre', '1980-06-26', 'Unknown', 'real-club-66', 80, 'GK'),
  csvRosterSpec('ol-riou', 'Rémy', 'Riou', '1987-08-06', 'Unknown', 'real-club-66', 80, 'GK'),
  csvRosterSpec('ol-clerc', 'François', 'Clerc', '1983-04-18', 'France', 'real-club-66', 80, 'RB'),
  csvRosterSpec('ol-cris', '', 'Cris', '1977-06-03', 'Brazil', 'real-club-66', 80, 'CB'),
  csvRosterSpec('ol-muller', 'Patrick', 'Müller', '1976-12-17', 'Switzerland', 'real-club-66', 80, 'CB'),
  csvRosterSpec('ol-cacapa', 'Cláudio', 'Caçapa', '1976-05-29', 'Brazil', 'real-club-66', 80, 'CB'),
  csvRosterSpec('ol-reveillere', 'Anthony', 'Réveillère', '1979-11-10', 'France', 'real-club-66', 80, 'RB', ['LB']),
  csvRosterSpec('ol-diatta', 'Lamine', 'Diatta', '1975-07-02', 'Unknown', 'real-club-66', 80, 'CB', ['RB']),
  csvRosterSpec('ol-abidal', 'Éric', 'Abidal', '1979-09-11', 'France', 'real-club-66', 80, 'LB', ['CB']),
  csvRosterSpec('ol-berthod', 'Jérémy', 'Berthod', '1984-04-24', 'Unknown', 'real-club-66', 80, 'LB'),
  csvRosterSpec('ol-diarra', 'Mahamadou', 'Diarra', '1981-05-18', 'Unknown', 'real-club-66', 80, 'CDM', ['CM']),
  csvRosterSpec('ol-juninho', '', 'Juninho', '1975-01-30', 'Brazil', 'real-club-66', 80, 'CM', ['CAM']),
  csvRosterSpec('ol-malouda', 'Florent', 'Malouda', '1980-06-13', 'France', 'real-club-66', 80, 'LM', ['LW']),
  csvRosterSpec('ol-govou', 'Sidney', 'Govou', '1979-07-27', 'France', 'real-club-66', 80, 'RW', ['RM']),
  csvRosterSpec('ol-ben-arfa', 'Hatem', 'Ben Arfa', '1988-03-07', 'Unknown', 'real-club-66', 80, 'CAM', ['LW']),
  csvRosterSpec('ol-tiago', 'Tiago', 'Mendes', '1981-05-02', 'Portugal', 'real-club-66', 80, 'CM', ['CDM'], true),
  csvRosterSpec('ol-beynie', 'Romain', 'Beynié', '1987-05-06', 'Unknown', 'real-club-66', 80, 'CM'),
  csvRosterSpec('ol-clement', 'Jérémy', 'Clément', '1984-08-26', 'Unknown', 'real-club-66', 80, 'CDM', ['CM']),
  csvRosterSpec('ol-monsoreau', 'Sylvain', 'Monsoreau', '1981-03-20', 'Unknown', 'real-club-66', 80, 'CB', ['LB'], true),
  csvRosterSpec('ol-pedretti', 'Benoît', 'Pedretti', '1980-11-12', 'Unknown', 'real-club-66', 80, 'CM', ['CDM']),
  csvRosterSpec('ol-carew', 'John', 'Carew', '1979-09-05', 'Norway', 'real-club-66', 80, 'ST'),
  csvRosterSpec('ol-fred', '', 'Fred', '1983-10-03', 'Brazil', 'real-club-66', 80, 'ST'),
  csvRosterSpec('ol-frau', 'Pierre-Alain', 'Frau', '1980-04-15', 'Unknown', 'real-club-66', 80, 'ST'),
  csvRosterSpec('ol-benzema', 'Karim', 'Benzema', '1987-12-19', 'Unknown', 'real-club-66', 80, 'ST'),
  csvRosterSpec('ol-wiltord', 'Sylvain', 'Wiltord', '1974-05-10', 'France', 'real-club-66', 80, 'ST', ['RW']),

  // ================= FC BARCELONA (19 remaining + 3 legends = 22 players, 2 GK — verified ISO DOBs) =================
  csvRosterSpec('barca-valdes', 'Víctor', 'Valdés', '1982-01-14', 'Spain', 'real-club-241', 89, 'GK'),
  csvRosterSpec('barca-jorquera', 'Albert', 'Jorquera', '1979-03-03', 'Unknown', 'real-club-241', 89, 'GK'),
  csvRosterSpec('barca-belletti', 'Juliano', 'Belletti', '1976-06-20', 'Brazil', 'real-club-241', 89, 'RB'),
  csvRosterSpec('barca-marquez', 'Rafael', 'Márquez', '1979-02-13', 'Mexico', 'real-club-241', 89, 'CB', ['CDM']),
  csvRosterSpec('barca-puyol', 'Carles', 'Puyol', '1978-04-13', 'Spain', 'real-club-241', 89, 'CB', ['RB']),
  csvRosterSpec('barca-van-bronckhorst', 'Giovanni', 'van Bronckhorst', '1975-02-05', 'Netherlands', 'real-club-241', 89, 'LB'),
  csvRosterSpec('barca-sylvinho', '', 'Sylvinho', '1974-04-12', 'Brazil', 'real-club-241', 89, 'LB'),
  csvRosterSpec('barca-oleguer', 'Oleguer', 'Presas', '1980-02-02', 'Spain', 'real-club-241', 89, 'CB', ['RB']),
  csvRosterSpec('barca-thiago-motta', 'Thiago', 'Motta', '1982-08-28', 'Brazil', 'real-club-241', 89, 'CDM', ['CM']),
  csvRosterSpec('barca-xavi', 'Xavi', 'Hernández', '1980-01-25', 'Spain', 'real-club-241', 89, 'CM'),
  csvRosterSpec('barca-giuly', 'Ludovic', 'Giuly', '1976-07-10', 'France', 'real-club-241', 89, 'RW', ['RM']),
  csvRosterSpec('barca-edmilson', '', 'Edmílson', '1976-07-10', 'Brazil', 'real-club-241', 89, 'CDM', ['CB']),
  csvRosterSpec('barca-van-bommel', 'Mark', 'van Bommel', '1977-04-22', 'Netherlands', 'real-club-241', 89, 'CM', ['CDM'], true),
  csvRosterSpec('barca-gabri', '', 'Gabri', '1979-02-10', 'Spain', 'real-club-241', 89, 'CM', ['RB']),
  csvRosterSpec('barca-deco', '', 'Deco', '1977-08-27', 'Portugal', 'real-club-241', 89, 'CM', ['CAM']),
  csvRosterSpec('barca-iniesta', 'Andrés', 'Iniesta', '1984-05-11', 'Spain', 'real-club-241', 89, 'CM', ['CAM']),
  csvRosterSpec('barca-larsson', 'Henrik', 'Larsson', '1971-09-20', 'Sweden', 'real-club-241', 89, 'ST'),
  csvRosterSpec('barca-maxi-lopez', 'Maxi', 'López', '1984-04-03', 'Argentina', 'real-club-241', 89, 'ST'),
  csvRosterSpec('barca-ezquerro', 'Santiago', 'Ezquerro', '1976-06-14', 'Spain', 'real-club-241', 89, 'LW', ['ST'], true),

  // ================= TARGETED FLAGSHIP INTEGRATIONS (verified individual DOBs + non-DOB specs) =================
  csvRosterSpec('cech', 'Petr', 'Čech', '1982-05-20', 'Czechia', 'real-club-5', 86, 'GK'),
  csvRosterSpec('rensing', 'Michael', 'Rensing', '1984-05-14', 'Germany', 'real-club-21', 80, 'GK'),
  pSpec('cudicini', 'Carlo', 'Cudicini', 31, 'Italy', 'real-club-5', 'GK', [], 81, 81),
  // Bayern Munich
  pSpec('kahn', 'Oliver', 'Kahn', 36, 'Germany', 'real-club-21', 'GK', [], 89, 89),
  pSpec('dreher', 'Bernd', 'Dreher', 38, 'Germany', 'real-club-21', 'GK', [], 74, 74),
  pSpec('sagnol', 'Willy', 'Sagnol', 28, 'France', 'real-club-21', 'RB', [], 85, 86),
  pSpec('lucio', '', 'Lúcio', 27, 'Brazil', 'real-club-21', 'CB', [], 87, 88),
  pSpec('lizarazu', 'Bixente', 'Lizarazu', 35, 'France', 'real-club-21', 'LB', [], 82, 82, false, 'Left'),
  pSpec('scholl', 'Mehmet', 'Scholl', 34, 'Germany', 'real-club-21', 'CAM', [], 81, 81),
  pSpec('pizarro', 'Claudio', 'Pizarro', 26, 'Peru', 'real-club-21', 'ST', [], 83, 85),
  // Manchester United (strictly excluding Jan 2006 Évra & Vidić)
  pSpec('van-der-sar', 'Edwin', 'van der Sar', 34, 'Netherlands', 'real-club-11', 'GK', [], 86, 86, true),
  pSpec('howard', 'Tim', 'Howard', 26, 'United States', 'real-club-11', 'GK', [], 80, 82),
  pSpec('steele', 'Luke', 'Steele', 20, 'England', 'real-club-11', 'GK', [], 70, 77),
  pSpec('ferdinand', 'Rio', 'Ferdinand', 26, 'England', 'real-club-11', 'CB', [], 87, 89),
  pSpec('wes-brown', 'Wes', 'Brown', 25, 'England', 'real-club-11', 'CB', ['RB'], 80, 82),
  pSpec('heinze', 'Gabriel', 'Heinze', 27, 'Argentina', 'real-club-11', 'LB', [], 83, 84, false, 'Left'),
  pSpec('oshea', 'John', "O'Shea", 24, 'Republic of Ireland', 'real-club-11', 'LB', ['CB'], 79, 82),
  pSpec('park-ji-sung', 'Park', 'Ji-sung', 24, 'South Korea', 'real-club-11', 'RM', ['LM'], 80, 83, true),
  // Juventus / Inter / AC Milan / AS Roma
  pSpec('abbiati', 'Christian', 'Abbiati', 27, 'Italy', 'real-club-45', 'GK', [], 82, 83, false, 'Right', undefined, 'real-club-47'),
  { ...pSpec('toldo', 'Francesco', 'Toldo', 33, 'Italy', 'real-club-44', 'GK', [], 85, 85), dob: '1971-12-02' },
  pSpec('pirlo', 'Andrea', 'Pirlo', 26, 'Italy', 'real-club-47', 'CDM', ['CM'], 88, 90),
  pSpec('doni', '', 'Doni', 25, 'Brazil', 'real-club-52', 'GK', [], 79, 82),
  pSpec('eleftheropoulos', 'Dimitrios', 'Eleftheropoulos', 28, 'Greece', 'real-club-52', 'GK', [], 77, 78),

  // ================= PART 4 EXPANSION — 12 FLAGSHIP CLUBS (non-DOB verified specs) =================
  // Bayern Munich (+11 -> 20 verified, 3 GK)
  pSpec('demichelis', 'Martín', 'Demichelis', 24, 'Argentina', 'real-club-21', 'CB', ['CDM'], 82, 85),
  pSpec('ismael', 'Valérien', 'Ismaël', 29, 'France', 'real-club-21', 'CB', [], 82, 82, true),
  pSpec('gorlitz', 'Andreas', 'Görlitz', 23, 'Germany', 'real-club-21', 'RB', [], 75, 80),
  pSpec('ballack', 'Michael', 'Ballack', 28, 'Germany', 'real-club-21', 'CM', ['CAM'], 89, 90),
  pSpec('schweinsteiger', 'Bastian', 'Schweinsteiger', 20, 'Germany', 'real-club-21', 'LM', ['RM'], 81, 88),
  pSpec('hargreaves', 'Owen', 'Hargreaves', 24, 'England', 'real-club-21', 'CDM', ['CM'], 82, 85),
  pSpec('karimi', 'Ali', 'Karimi', 26, 'Iran', 'real-club-21', 'CAM', [], 79, 81, true),
  pSpec('salihamidzic', 'Hasan', 'Salihamidžić', 28, 'Bosnia and Herzegovina', 'real-club-21', 'RM', ['RB'], 81, 81),
  pSpec('makaay', 'Roy', 'Makaay', 30, 'Netherlands', 'real-club-21', 'ST', [], 87, 87),
  pSpec('santa-cruz', 'Roque', 'Santa Cruz', 23, 'Paraguay', 'real-club-21', 'ST', [], 80, 84),
  pSpec('guerrero', 'Paolo', 'Guerrero', 21, 'Peru', 'real-club-21', 'ST', [], 76, 82),

  // Arsenal (+16 -> 18 verified, 3 GK; strictly excluding Jan 2006 Diaby/Adebayor/Walcott & Vieira)
  pSpec('lehmann', 'Jens', 'Lehmann', 35, 'Germany', 'real-club-1', 'GK', [], 85, 85),
  pSpec('mannone', 'Vito', 'Mannone', 17, 'Italy', 'real-club-1', 'GK', [], 66, 78, true),
  pSpec('poom', 'Mart', 'Poom', 33, 'Estonia', 'real-club-1', 'GK', [], 76, 76, true, 'Right', undefined, 'real-club-106'),
  pSpec('ashley-cole', 'Ashley', 'Cole', 24, 'England', 'real-club-1', 'LB', [], 86, 88, false, 'Left'),
  pSpec('campbell', 'Sol', 'Campbell', 30, 'England', 'real-club-1', 'CB', [], 85, 85),
  pSpec('kolo-toure', 'Kolo', 'Touré', 24, 'Ivory Coast', 'real-club-1', 'CB', [], 84, 87),
  pSpec('eboue', 'Emmanuel', 'Eboué', 22, 'Ivory Coast', 'real-club-1', 'RB', [], 78, 84),
  pSpec('armand-traore', 'Armand', 'Traoré', 16, 'France', 'real-club-1', 'LB', [], 66, 80, true, 'Left'),
  pSpec('alex-song', 'Alex', 'Song', 17, 'Cameroon', 'real-club-1', 'CDM', ['CB'], 68, 82, true),
  pSpec('fabregas', 'Cesc', 'Fàbregas', 18, 'Spain', 'real-club-1', 'CM', [], 80, 91),
  pSpec('flamini', 'Mathieu', 'Flamini', 21, 'France', 'real-club-1', 'CM', ['CDM'], 77, 84),
  pSpec('gilberto-silva', 'Gilberto', 'Silva', 28, 'Brazil', 'real-club-1', 'CDM', [], 84, 85),
  pSpec('ljungberg', 'Freddie', 'Ljungberg', 28, 'Sweden', 'real-club-1', 'RM', ['LM'], 84, 84),
  pSpec('bergkamp', 'Dennis', 'Bergkamp', 36, 'Netherlands', 'real-club-1', 'CAM', ['ST'], 83, 83),
  pSpec('van-persie', 'Robin', 'van Persie', 21, 'Netherlands', 'real-club-1', 'ST', ['LW'], 82, 89, false, 'Left'),
  pSpec('bendtner', 'Nicklas', 'Bendtner', 17, 'Denmark', 'real-club-1', 'ST', [], 68, 82, true),

  // Chelsea (+8 -> 11 verified, 2 GK)
  pSpec('terry', 'John', 'Terry', 24, 'England', 'real-club-5', 'CB', [], 89, 91),
  pSpec('gallas', 'William', 'Gallas', 27, 'France', 'real-club-5', 'CB', ['LB'], 85, 86),
  pSpec('del-horno', 'Asier', 'Del Horno', 24, 'Spain', 'real-club-5', 'LB', [], 80, 83, true, 'Left'),
  pSpec('essien', 'Michael', 'Essien', 22, 'Ghana', 'real-club-5', 'CDM', ['CM'], 85, 90, true),
  pSpec('duff', 'Damien', 'Duff', 26, 'Republic of Ireland', 'real-club-5', 'LW', [], 83, 85, false, 'Left'),
  pSpec('robben', 'Arjen', 'Robben', 21, 'Netherlands', 'real-club-5', 'RW', ['LW'], 86, 91, false, 'Left'),
  pSpec('wright-phillips', 'Shaun', 'Wright-Phillips', 23, 'England', 'real-club-5', 'RW', [], 81, 85, true),
  pSpec('drogba', 'Didier', 'Drogba', 27, 'Ivory Coast', 'real-club-5', 'ST', [], 86, 88),

  // Manchester United (+2 -> 12 verified, 3 GK; strictly excluding Jan 2006 Évra & Vidić)
  pSpec('gary-neville', 'Gary', 'Neville', 30, 'England', 'real-club-11', 'RB', [], 84, 84),
  pSpec('van-nistelrooy', 'Ruud', 'van Nistelrooy', 29, 'Netherlands', 'real-club-11', 'ST', [], 89, 89),

  // Liverpool (+6 -> 7 verified)
  pSpec('xabi-alonso', 'Xabi', 'Alonso', 23, 'Spain', 'real-club-9', 'CDM', ['CM'], 85, 89),
  pSpec('hamann', 'Dietmar', 'Hamann', 31, 'Germany', 'real-club-9', 'CDM', [], 80, 80),
  pSpec('kewell', 'Harry', 'Kewell', 26, 'Australia', 'real-club-9', 'LW', [], 81, 83, false, 'Left'),
  pSpec('kromkamp', 'Jan', 'Kromkamp', 24, 'Netherlands', 'real-club-9', 'RB', [], 76, 80),
  pSpec('morientes', 'Fernando', 'Morientes', 29, 'Spain', 'real-club-9', 'ST', [], 82, 82),
  pSpec('crouch', 'Peter', 'Crouch', 24, 'England', 'real-club-9', 'ST', [], 79, 82, true),

  // Inter (+2 -> 7 verified, 1 GK)
  pSpec('cordoba', 'Iván', 'Córdoba', 28, 'Colombia', 'real-club-44', 'CB', [], 85, 85),
  pSpec('julio-cruz', 'Julio Ricardo', 'Cruz', 30, 'Argentina', 'real-club-44', 'ST', [], 81, 81),

  // AC Milan (+1 -> 6 verified, 1 GK)
  pSpec('seedorf', 'Clarence', 'Seedorf', 29, 'Netherlands', 'real-club-47', 'CM', [], 86, 86),

  // AS Roma (+1 -> 5 verified, 2 GK)
  pSpec('taddei', 'Rodrigo', 'Taddei', 25, 'Brazil', 'real-club-52', 'RM', ['RW'], 80, 82),

  // Real Madrid (+4 -> 12 verified, 1 GK; excluding Jan 2006 Cicinho & Cassano)
  pSpec('salgado', 'Míchel', 'Salgado', 29, 'Spain', 'real-club-243', 'RB', [], 83, 83),
  pSpec('roberto-carlos', 'Roberto', 'Carlos', 32, 'Brazil', 'real-club-243', 'LB', [], 87, 87, false, 'Left'),
  pSpec('helguera', 'Iván', 'Helguera', 30, 'Spain', 'real-club-243', 'CB', ['CDM'], 83, 83),
  pSpec('raul', '', 'Raúl', 28, 'Spain', 'real-club-243', 'ST', [], 87, 88, false, 'Left'),

  // CA Osasuna (+13 -> 13 verified, 2 GK)
  pSpec('osasuna-ricardo', '', 'Ricardo', 33, 'Spain', 'real-club-479', 'GK', [], 77, 77),
  pSpec('osasuna-santamaria', 'Roberto', 'Santamaría', 20, 'Spain', 'real-club-479', 'GK', [], 69, 77),
  pSpec('osasuna-josetxo', '', 'Josetxo', 28, 'Spain', 'real-club-479', 'CB', [], 75, 76),
  pSpec('osasuna-flano', 'Javier', 'Flaño', 20, 'Spain', 'real-club-479', 'RB', [], 73, 79),
  pSpec('osasuna-corrales', 'Enrique', 'Corrales', 23, 'Spain', 'real-club-479', 'LB', [], 74, 78, false, 'Left'),
  pSpec('osasuna-sosa', 'Marcelo', 'Sosa', 27, 'Uruguay', 'real-club-479', 'CM', [], 75, 76, false, 'Right', undefined, 'real-club-240'),
  pSpec('osasuna-munoz', 'Iñaki', 'Muñoz', 27, 'Spain', 'real-club-479', 'CM', [], 75, 76),
  pSpec('osasuna-david-lopez', 'David', 'López', 22, 'Spain', 'real-club-479', 'RM', [], 75, 80),
  pSpec('osasuna-delporte', 'Ludovic', 'Delporte', 25, 'France', 'real-club-479', 'LM', [], 76, 78, false, 'Left'),
  pSpec('osasuna-valdo', '', 'Valdo', 24, 'Spain', 'real-club-479', 'RM', ['RW'], 77, 81),
  pSpec('osasuna-webo', 'Pierre', 'Webó', 23, 'Cameroon', 'real-club-479', 'ST', [], 77, 82),
  pSpec('osasuna-romeo', 'Bernardo', 'Romeo', 27, 'Argentina', 'real-club-479', 'ST', [], 76, 77),
  pSpec('osasuna-milosevic', 'Savo', 'Milošević', 31, 'Unknown', 'real-club-479', 'ST', [], 79, 79, false, 'Left'),

  // VfB Stuttgart (+8 -> 15 verified, 1 GK)
  pSpec('hinkel', 'Andreas', 'Hinkel', 23, 'Germany', 'real-club-36', 'RB', [], 79, 82),
  pSpec('stranzl', 'Martin', 'Stranzl', 25, 'Austria', 'real-club-36', 'CB', [], 77, 79),
  pSpec('babbel', 'Markus', 'Babbel', 32, 'Germany', 'real-club-36', 'CB', [], 78, 78),
  pSpec('meira', 'Fernando', 'Meira', 27, 'Portugal', 'real-club-36', 'CB', [], 80, 82),
  pSpec('gerber', 'Heiko', 'Gerber', 32, 'Germany', 'real-club-36', 'LB', [], 75, 75, false, 'Left'),
  pSpec('meissner', 'Silvio', 'Meißner', 32, 'Germany', 'real-club-36', 'CM', [], 77, 77),
  pSpec('tiffert', 'Christian', 'Tiffert', 23, 'Germany', 'real-club-36', 'CM', [], 77, 81),
  pSpec('carevic', 'Mario', 'Carević', 23, 'Croatia', 'real-club-36', 'CAM', [], 74, 79, true, 'Left'),

  // ================= PART 5 EXPANSION — BIG STARTERS, 2ND/3RD GKs & VERIFIED DOBs =================
  // Inter (+9 -> 16 verified, 3 GK; adriano already present)
  { ...pSpec('julio-cesar', '', 'Júlio César', 25, 'Brazil', 'real-club-44', 'GK', [], 84, 88, true), dob: '1979-09-03' },
  { ...pSpec('orlandoni', 'Paolo', 'Orlandoni', 32, 'Italy', 'real-club-44', 'GK', [], 73, 73), dob: '1972-08-12' },
  { ...pSpec('materazzi', 'Marco', 'Materazzi', 31, 'Italy', 'real-club-44', 'CB', [], 84, 84), dob: '1973-08-19' },
  pSpec('zanetti', 'Javier', 'Zanetti', 31, 'Argentina', 'real-club-44', 'RB', ['RM', 'CM'], 87, 87),
  pSpec('cambiasso', 'Esteban', 'Cambiasso', 24, 'Argentina', 'real-club-44', 'CDM', ['CM'], 85, 88, false, 'Left'),
  pSpec('veron', 'Juan Sebastián', 'Verón', 30, 'Argentina', 'real-club-44', 'CM', ['CAM'], 85, 85),
  { ...pSpec('stankovic', 'Dejan', 'Stanković', 26, 'Serbia', 'real-club-44', 'CM', ['CAM'], 84, 86), dob: '1978-09-11' },
  pSpec('martins', 'Obafemi', 'Martins', 20, 'Nigeria', 'real-club-44', 'ST', [], 82, 88, false, 'Left'),
  pSpec('david-pizarro', 'David', 'Pizarro', 25, 'Chile', 'real-club-44', 'CM', ['CDM'], 82, 84),

  // AC Milan (+8 -> 14 verified, 3 GK)
  { ...pSpec('kalac', 'Željko', 'Kalac', 32, 'Australia', 'real-club-47', 'GK', [], 76, 76), dob: '1972-12-16' },
  pSpec('fiori', 'Valerio', 'Fiori', 36, 'Italy', 'real-club-47', 'GK', [], 71, 71),
  pSpec('nesta', 'Alessandro', 'Nesta', 29, 'Italy', 'real-club-47', 'CB', [], 90, 90),
  pSpec('stam', 'Jaap', 'Stam', 32, 'Netherlands', 'real-club-47', 'CB', ['RB'], 87, 87),
  pSpec('gattuso', 'Gennaro', 'Gattuso', 27, 'Italy', 'real-club-47', 'CDM', ['CM'], 86, 87),
  pSpec('ambrosini', 'Massimo', 'Ambrosini', 28, 'Italy', 'real-club-47', 'CM', ['CDM'], 82, 83),
  pSpec('inzaghi', 'Filippo', 'Inzaghi', 31, 'Italy', 'real-club-47', 'ST', [], 85, 85),
  pSpec('gilardino', 'Alberto', 'Gilardino', 22, 'Italy', 'real-club-47', 'ST', [], 84, 88, true),

  // Real Madrid (+3 -> 15 verified, 2 GK; excluding Jan 2006 Cicinho & Cassano)
  pSpec('diego-lopez', 'Diego', 'López', 23, 'Spain', 'real-club-243', 'GK', [], 77, 83),
  pSpec('beckham', 'David', 'Beckham', 30, 'England', 'real-club-243', 'RM', ['CM'], 86, 86),
  pSpec('guti', '', 'Guti', 28, 'Spain', 'real-club-243', 'CM', ['CAM'], 83, 84, false, 'Left'),

  // Liverpool (+12 -> 19 verified, 3 GK; strictly excluding Jan 2006 Daniel Agger)
  pSpec('pepe-reina', 'Pepe', 'Reina', 22, 'Spain', 'real-club-9', 'GK', [], 83, 88, true),
  pSpec('dudek', 'Jerzy', 'Dudek', 32, 'Poland', 'real-club-9', 'GK', [], 82, 82),
  { ...pSpec('scott-carson', 'Scott', 'Carson', 19, 'England', 'real-club-9', 'GK', [], 74, 82), dob: '1985-09-03' },
  pSpec('carragher', 'Jamie', 'Carragher', 27, 'England', 'real-club-9', 'CB', ['RB'], 85, 86),
  pSpec('hyypia', 'Sami', 'Hyypiä', 31, 'Finland', 'real-club-9', 'CB', [], 84, 84),
  pSpec('finnan', 'Steve', 'Finnan', 29, 'Republic of Ireland', 'real-club-9', 'RB', [], 80, 80),
  pSpec('riise', 'John Arne', 'Riise', 24, 'Norway', 'real-club-9', 'LB', ['LM'], 82, 85, false, 'Left'),
  pSpec('luis-garcia', 'Luis', 'García', 27, 'Spain', 'real-club-9', 'CAM', ['RW', 'LW'], 82, 83, false, 'Left'),
  pSpec('cisse', 'Djibril', 'Cissé', 23, 'France', 'real-club-9', 'ST', [], 82, 86),
  pSpec('fowler', 'Robbie', 'Fowler', 30, 'England', 'real-club-9', 'ST', [], 80, 80, false, 'Left'),
  pSpec('zenden', 'Boudewijn', 'Zenden', 28, 'Netherlands', 'real-club-9', 'LM', ['CM'], 79, 79, false, 'Left'),
  pSpec('sissoko', 'Mohamed', 'Sissoko', 20, 'Mali', 'real-club-9', 'CDM', ['CM'], 78, 85),

  // Juventus (+3 -> 17 verified, 2 GK)
  pSpec('robert-kovac', 'Robert', 'Kovač', 31, 'Croatia', 'real-club-45', 'CB', [], 81, 81),
  pSpec('pessotto', 'Gianluca', 'Pessotto', 34, 'Italy', 'real-club-45', 'LB', ['RB'], 77, 77),
  pSpec('balzaretti', 'Federico', 'Balzaretti', 23, 'Italy', 'real-club-45', 'LB', ['RB'], 76, 82, false, 'Left'),

  // VfB Stuttgart (+2 GK -> 17 verified, 3 GK)
  { ...pSpec('heinen', 'Dirk', 'Heinen', 34, 'Germany', 'real-club-36', 'GK', [], 74, 74), dob: '1970-12-03' },
  { ...pSpec('langer', 'Michael', 'Langer', 20, 'Austria', 'real-club-36', 'GK', [], 68, 76), dob: '1985-01-06' },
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
    return { pace: clamp(ovr - 28), shooting: clamp(ovr - 12), passing: clamp(ovr - 10), dribbling: clamp(ovr - 2), defending: clamp(ovr), physical: clamp(ovr) };
  }
  if (pos === 'CB') {
    return { pace: clamp(ovr - 8), shooting: clamp(ovr - 26), passing: clamp(ovr - 10), dribbling: clamp(ovr - 12), defending: clamp(ovr + 3), physical: clamp(ovr + 2) };
  }
  if (pos === 'LB' || pos === 'RB') {
    return { pace: clamp(ovr + 1), shooting: clamp(ovr - 18), passing: clamp(ovr - 4), dribbling: clamp(ovr - 4), defending: clamp(ovr - 1), physical: clamp(ovr - 4) };
  }
  if (pos === 'CDM') {
    return { pace: clamp(ovr - 7), shooting: clamp(ovr - 12), passing: clamp(ovr - 1), dribbling: clamp(ovr - 4), defending: clamp(ovr + 1), physical: clamp(ovr + 1) };
  }
  if (pos === 'CM') {
    return { pace: clamp(ovr - 5), shooting: clamp(ovr - 6), passing: clamp(ovr + 2), dribbling: clamp(ovr), defending: clamp(ovr - 10), physical: clamp(ovr - 6) };
  }
  if (pos === 'CAM') {
    return { pace: clamp(ovr - 4), shooting: clamp(ovr - 2), passing: clamp(ovr + 3), dribbling: clamp(ovr + 3), defending: clamp(ovr - 34), physical: clamp(ovr - 14) };
  }
  if (pos === 'LM' || pos === 'RM' || pos === 'LW' || pos === 'RW') {
    return { pace: clamp(ovr + 4), shooting: clamp(ovr - 5), passing: clamp(ovr - 2), dribbling: clamp(ovr + 3), defending: clamp(ovr - 32), physical: clamp(ovr - 14) };
  }
  return { pace: clamp(ovr + 1), shooting: clamp(ovr + 3), passing: clamp(ovr - 10), dribbling: clamp(ovr - 2), defending: clamp(ovr - 42), physical: clamp(ovr - 4) };
}

function buildHistorical2005Player(
  spec: Historical2005Spec,
  leaguePrestige: number
): Player {
  const id = `hist-05-${spec.slug}`;
  let resolvedAge = spec.age;
  let birthDayOverride: number | undefined;
  let birthMonthOverride: number | undefined;
  if (spec.dob) {
    const [yStr, mStr, dStr] = spec.dob.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    const d = Number(dStr);
    resolvedAge = computeAgeOnJuly1_2005(y, m, d);
    birthMonthOverride = m;
    birthDayOverride = d;
  }
  const clampedPot =
    resolvedAge >= 30
      ? spec.baselineOvr
      : resolvedAge === 29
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
  const contractYearsLeft = spec.contractYearsLeft ?? (spec.summer2005Signing ? 4 : 3);
  const wageWeekly =
    spec.wageWeekly ??
    Math.max(10_000, Math.round(Math.pow(Math.max(1, spec.baselineOvr - 58), 2.1) * 165));

  const player: Player = {
    id,
    firstName: spec.firstName,
    lastName: spec.lastName,
    age: resolvedAge,
    ...(spec.dob ? { dob: spec.dob } : {}),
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
    growthProfile: resolvedAge <= 22 ? 'Explosive Start' : 'Consistent Performer',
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
    ...(spec.onLoanFromClubId ? { onLoanFromClubId: spec.onLoanFromClubId } : {}),
    wageWeekly,
    contractYearsLeft,
    releaseClause: null,
    squadRolePromised: spec.baselineOvr >= 85 ? 'Crucial' : spec.baselineOvr >= 80 ? 'Important' : 'Rotation',
    xtv: 0,
    birthDay: birthDayOverride ?? (h % 28) + 1,
    birthMonth: birthMonthOverride ?? ((h >>> 4) % 12) + 1,
    spawnType: 'REAL',
    originPlayerId: null,
    formEma: 7.0,
    bookValue: 0,
    annualAmortization: 0,
    joinedDate: spec.summer2005Signing ? '2005-07-01' : `${2004 - (h % 2)}-07-01`,
    isHomegrown: resolvedAge <= 21 && !spec.summer2005Signing,
    loyaltyToClub: spec.summer2005Signing ? 62 : 78,
    isMinimumFallback: false,
    historicalCertifiedSeason: '05',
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
  if (!player.isHomegrown && player.contractYearsLeft >= 3) {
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

const HISTORICAL_EXTRA_CLUBS_2005_06: readonly HistoricalClubSeed[] = [
  // Serie A 2005/06
  { id: 'hist-05-club-chievo', name: 'ChievoVerona', shortName: 'CHV', leagueId: 'league-serie-a', primaryColor: '#facc15', secondaryColor: '#1d4ed8', stadiumName: "Stadio Marcantonio Bentegodi", prestige: 74, managerName: 'Giuseppe Pillon', managerNationality: 'Italy' },
  { id: 'hist-05-club-messina', name: 'Messina', shortName: 'MES', leagueId: 'league-serie-a', primaryColor: '#facc15', secondaryColor: '#dc2626', stadiumName: 'Stadio San Filippo', prestige: 71, managerName: 'Bortolo Mutti', managerNationality: 'Italy' },
  { id: 'hist-05-club-reggina', name: 'Reggina', shortName: 'REG', leagueId: 'league-serie-a', primaryColor: '#7f1d1d', secondaryColor: '#ffffff', stadiumName: 'Stadio Oreste Granillo', prestige: 72, managerName: 'Walter Mazzarri', managerNationality: 'Italy' },
  { id: 'hist-05-club-siena', name: 'Siena', shortName: 'SIE', leagueId: 'league-serie-a', primaryColor: '#0f172a', secondaryColor: '#ffffff', stadiumName: 'Stadio Artemio Franchi - Montepaschi Arena', prestige: 72, managerName: 'Luigi De Canio', managerNationality: 'Italy' },
  { id: 'hist-05-club-treviso', name: 'Treviso', shortName: 'TRE', leagueId: 'league-serie-a', primaryColor: '#0284c7', secondaryColor: '#ffffff', stadiumName: 'Stadio Omobono Tenni', prestige: 69, managerName: 'Ezio Rossi', managerNationality: 'Italy' },
  // Serie B 2005/06
  { id: 'hist-05-club-bari', name: 'AS Bari', shortName: 'BAR', leagueId: 'league-serie-b', primaryColor: '#e11d48', secondaryColor: '#ffffff', stadiumName: 'Stadio San Nicola', prestige: 69, managerName: 'Guido Carboni', managerNationality: 'Italy' },
  { id: 'hist-05-club-pescara', name: 'Pescara', shortName: 'PES', leagueId: 'league-serie-b', primaryColor: '#0284c7', secondaryColor: '#ffffff', stadiumName: 'Stadio Adriatico', prestige: 67, managerName: 'Maurizio Sarri', managerNationality: 'Italy' },
  { id: 'hist-05-club-piacenza', name: 'Piacenza', shortName: 'PIA', leagueId: 'league-serie-b', primaryColor: '#dc2626', secondaryColor: '#ffffff', stadiumName: 'Stadio Leonardo Garilli', prestige: 68, managerName: 'Giuseppe Iachini', managerNationality: 'Italy' },
  // Serie C1/A 2005/06
  { id: 'hist-05-club-fermana', name: 'Fermana', shortName: 'FER', leagueId: 'league-serie-c-a', primaryColor: '#facc15', secondaryColor: '#1d4ed8', stadiumName: 'Stadio Bruno Recchioni', prestige: 60, managerName: 'Vincenzo Mora & Gianluca De Angelis', managerNationality: 'Italy' },
  { id: 'hist-05-club-giulianova', name: 'Giulianova', shortName: 'GIU', leagueId: 'league-serie-c-a', primaryColor: '#facc15', secondaryColor: '#dc2626', stadiumName: 'Stadio Rubens Fadini', prestige: 61, managerName: 'Francesco Giorgini', managerNationality: 'Unknown' },
  { id: 'hist-05-club-pavia', name: 'Pavia', shortName: 'PAV', leagueId: 'league-serie-c-a', primaryColor: '#1d4ed8', secondaryColor: '#ffffff', stadiumName: 'Stadio Pietro Fortunati', prestige: 62, managerName: 'Marco Torresani', managerNationality: 'Unknown' },
  { id: 'hist-05-club-pizzighettone', name: 'Pizzighettone', shortName: 'PIZ', leagueId: 'league-serie-c-a', primaryColor: '#1d4ed8', secondaryColor: '#ffffff', stadiumName: 'Stadio Comunale', prestige: 60, managerName: 'Roberto Venturato', managerNationality: 'Unknown' },
  { id: 'hist-05-club-pro-sesto', name: 'Pro Sesto', shortName: 'PRS', leagueId: 'league-serie-c-a', primaryColor: '#0284c7', secondaryColor: '#ffffff', stadiumName: 'Stadio Breda', prestige: 60, managerName: "Giancarlo D'Astoli", managerNationality: 'Italy' },
  { id: 'hist-05-club-san-marino', name: 'San Marino', shortName: 'SMA', leagueId: 'league-serie-c-a', primaryColor: '#0284c7', secondaryColor: '#ffffff', stadiumName: 'Stadio Olimpico di Serravalle', prestige: 60, managerName: 'Francesco Buglio', managerNationality: 'Italy' },
  { id: 'hist-05-club-spezia', name: 'Spezia', shortName: 'SPE', leagueId: 'league-serie-c-a', primaryColor: '#f8fafc', secondaryColor: '#0f172a', stadiumName: 'Stadio Alberto Picco', prestige: 64, managerName: 'Antonio Soda', managerNationality: 'Unknown' },
  { id: 'hist-05-club-teramo', name: 'Teramo', shortName: 'TER', leagueId: 'league-serie-c-a', primaryColor: '#dc2626', secondaryColor: '#ffffff', stadiumName: 'Stadio Comunale', prestige: 61, managerName: 'Marco Cari', managerNationality: 'Unknown' },
  // Serie C1/B 2005/06
  { id: 'hist-05-club-acireale', name: 'Acireale', shortName: 'ACI', leagueId: 'league-serie-c-b', primaryColor: '#7f1d1d', secondaryColor: '#ffffff', stadiumName: 'Stadio Tupparello', prestige: 60, managerName: 'Guido Ugolotti', managerNationality: 'Unknown' },
  { id: 'hist-05-club-chieti', name: 'Chieti', shortName: 'CHT', leagueId: 'league-serie-c-b', primaryColor: '#16a34a', secondaryColor: '#0f172a', stadiumName: 'Stadio Guido Angelini', prestige: 60, managerName: 'Gabriele Morganti', managerNationality: 'Unknown' },
  { id: 'hist-05-club-gela', name: 'Gela J.T.', shortName: 'GEL', leagueId: 'league-serie-c-b', primaryColor: '#1d4ed8', secondaryColor: '#ffffff', stadiumName: 'Stadio Vincenzo Presti', prestige: 60, managerName: 'Gianluigi Di Mauro', managerNationality: 'Unknown' },
  { id: 'hist-05-club-grosseto', name: 'Grosseto', shortName: 'GRO', leagueId: 'league-serie-c-b', primaryColor: '#dc2626', secondaryColor: '#ffffff', stadiumName: 'Stadio Carlo Zecchini', prestige: 62, managerName: 'Massimiliano Allegri', managerNationality: 'Unknown' },
  { id: 'hist-05-club-lanciano', name: 'Lanciano', shortName: 'LAN', leagueId: 'league-serie-c-b', primaryColor: '#dc2626', secondaryColor: '#0f172a', stadiumName: 'Stadio Guido Biondi', prestige: 61, managerName: 'Francesco Monaco', managerNationality: 'Unknown' },
  { id: 'hist-05-club-lucchese', name: 'Lucchese', shortName: 'LUC', leagueId: 'league-serie-c-b', primaryColor: '#dc2626', secondaryColor: '#0f172a', stadiumName: 'Stadio Porta Elisa', prestige: 62, managerName: 'Paolo Indiani', managerNationality: 'Unknown' },
  { id: 'hist-05-club-manfredonia', name: 'Manfredonia', shortName: 'MAN', leagueId: 'league-serie-c-b', primaryColor: '#0284c7', secondaryColor: '#ffffff', stadiumName: 'Stadio Miramare', prestige: 60, managerName: 'Leonardo Bitetto', managerNationality: 'Unknown' },
  { id: 'hist-05-club-martina', name: 'Martina', shortName: 'MAR', leagueId: 'league-serie-c-b', primaryColor: '#0284c7', secondaryColor: '#ffffff', stadiumName: 'Stadio Giuseppe Domenico Tursi', prestige: 60, managerName: 'Sauro Trillini', managerNationality: 'Italy' },
  { id: 'hist-05-club-massese', name: 'Massese', shortName: 'MAS', leagueId: 'league-serie-c-b', primaryColor: '#0f172a', secondaryColor: '#ffffff', stadiumName: 'Stadio degli Oliveti', prestige: 60, managerName: "Francesco D'Arrigo", managerNationality: 'Unknown' },
  { id: 'hist-05-club-pistoiese', name: 'Pistoiese', shortName: 'PIS', leagueId: 'league-serie-c-b', primaryColor: '#ea580c', secondaryColor: '#1e293b', stadiumName: 'Stadio Marcello Melani', prestige: 61, managerName: 'Bruno Tedino', managerNationality: 'Unknown' },
  { id: 'hist-05-club-sangiovannese', name: 'Sangiovannese', shortName: 'SNG', leagueId: 'league-serie-c-b', primaryColor: '#0284c7', secondaryColor: '#ffffff', stadiumName: 'Stadio Virgilio Fedini', prestige: 61, managerName: 'Piero Braglia', managerNationality: 'Unknown' },
  // La Liga / Ligue 1 / UEFA Super Cup 2005
  { id: 'hist-05-club-zaragoza', name: 'Real Zaragoza', shortName: 'ZAR', leagueId: 'league-la-liga', primaryColor: '#ffffff', secondaryColor: '#1d4ed8', stadiumName: 'La Romareda', prestige: 77, managerName: 'Víctor Muñoz', managerNationality: 'Spain' },
  { id: 'hist-05-club-ajaccio', name: 'AC Ajaccio', shortName: 'AJA', leagueId: 'league-ligue-1', primaryColor: '#dc2626', secondaryColor: '#ffffff', stadiumName: 'Stade François Coty', prestige: 69, managerName: 'Rolland Courbis', managerNationality: 'France' },
  { id: 'hist-05-club-bordeaux', name: 'Girondins de Bordeaux', shortName: 'BOR', leagueId: 'league-ligue-1', primaryColor: '#1e3a8a', secondaryColor: '#ffffff', stadiumName: 'Stade Chaban-Delmas', prestige: 78, managerName: 'Ricardo', managerNationality: 'Brazil' },
  { id: 'hist-05-club-cska-moscow', name: 'CSKA Moscow', shortName: 'CSK', leagueId: 'league-rus-1', primaryColor: '#dc2626', secondaryColor: '#1d4ed8', stadiumName: 'Luzhniki Stadium', prestige: 81, managerName: 'Valery Gazzaev', managerNationality: 'Russia' },
];

const CLUB_NAME_OVERRIDES_2005_06: Readonly<Record<string, { name: string; shortName: string }>> = {
  'tm-club-132806': { name: 'Brescia', shortName: 'BRE' },
  'tm-club-2655': { name: 'Vicenza', shortName: 'VIC' },
  'real-club-48': { name: 'Napoli Soccer', shortName: 'NAP' },
  'tm-club-839': { name: 'Perugia', shortName: 'PER' },
  'tm-club-2253': { name: 'Sassari Torres', shortName: 'TOR' },
};

const PRESEASON_POINTS_DEDUCTIONS_2005_06: Readonly<Record<string, number>> = {
  'real-club-110556': -3, // Genoa (Serie C1/A)
  'hist-05-club-teramo': -4, // Teramo (Serie C1/A)
  'tm-club-4330': -6, // Sambenedettese (Serie C1/A)
};

function reassignLeagueClubs(
  league: League,
  clubIds: readonly string[],
  clubs: Record<string, Club>,
  pointsDeductions?: Readonly<Record<string, number>>
): void {
  const validIds: string[] = [];
  for (const cid of clubIds) {
    const club = clubs[cid];
    if (!club) continue;
    club.leagueId = league.id;
    validIds.push(cid);
  }
  league.standings = validIds
    .map((clubId) => {
      const ded = pointsDeductions?.[clubId] ?? 0;
      return {
        clubId,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        points: ded,
        ...(ded < 0 ? { pointsDeduction: ded } : {}),
        form: [] as ('W' | 'D' | 'L')[],
      };
    })
    .sort((a, b) => b.points - a.points);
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

function realignHistorical2005Pyramid(
  clubs: Record<string, Club>,
  leagues: League[]
): void {
  const rusLeague = leagues.find((l) => l.country === 'Russia' && l.tier === 1);
  for (const seed of HISTORICAL_EXTRA_CLUBS_2005_06) {
    const targetLeagueId =
      seed.id === 'hist-05-club-cska-moscow' && rusLeague ? rusLeague.id : seed.leagueId;
    if (!clubs[seed.id]) {
      clubs[seed.id] = createHistoricalClub({ ...seed, leagueId: targetLeagueId });
    }
  }
  if (rusLeague && !rusLeague.standings.some((r) => r.clubId === 'hist-05-club-cska-moscow')) {
    rusLeague.standings.unshift({
      clubId: 'hist-05-club-cska-moscow',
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
  for (const [cid, ov] of Object.entries(CLUB_NAME_OVERRIDES_2005_06)) {
    if (clubs[cid]) {
      clubs[cid].name = ov.name;
      clubs[cid].shortName = ov.shortName;
    }
  }

  const findLeague = (id: string) => leagues.find((l) => l.id === id);

  // --- ITALY (20 Serie A, 22 Serie B, 18 C1/A, 18 C1/B; remove C1/C) ---
  const serieA = findLeague('league-serie-a');
  const serieB = findLeague('league-serie-b');
  const serieC1A = findLeague('league-serie-c-a');
  const serieC1B = findLeague('league-serie-c-b');
  if (serieA) {
    serieA.relegationSpots = 3;
    serieA.continentalSpots = 6;
    serieA.dataStatus = 'VERIFIED';
    serieA.historicalNote = '20/20 verified 2005/06 Serie A clubs & July 1, 2005 managers';
    reassignLeagueClubs(
      serieA,
      [
        'tm-club-408', 'real-club-1842', 'hist-05-club-chievo', 'real-club-1746',
        'real-club-110374', 'real-club-44', 'real-club-45', 'real-club-115841',
        'real-club-347', 'tm-club-1210', 'hist-05-club-messina', 'real-club-47',
        'real-club-1843', 'real-club-50', 'hist-05-club-reggina', 'real-club-52',
        'real-club-1837', 'hist-05-club-siena', 'hist-05-club-treviso', 'real-club-55',
      ],
      clubs
    );
  }
  if (serieB) {
    serieB.promotionSpots = 3;
    serieB.relegationSpots = 4;
    serieB.dataStatus = 'VERIFIED';
    serieB.historicalNote = '22/22 verified 2005/06 Serie B clubs & July 1, 2005 managers';
    reassignLeagueClubs(
      serieB,
      [
        'tm-club-4541', 'tm-club-4255', 'real-club-115845', 'real-club-2038',
        'hist-05-club-bari', 'real-club-189', 'tm-club-132806', 'tm-club-1627',
        'real-club-110908', 'real-club-110915', 'real-club-111434', 'tm-club-4083',
        'real-club-111433', 'real-club-1744', 'hist-05-club-pescara', 'hist-05-club-piacenza',
        'tm-club-4111', 'tm-club-1103', 'real-club-54', 'tm-club-4271',
        'real-club-206', 'tm-club-2655',
      ],
      clubs
    );
  }
  if (serieC1A) {
    serieC1A.name = 'Serie C1 - Girone A';
    serieC1A.shortName = 'C1A';
    serieC1A.dataStatus = 'VERIFIED';
    serieC1A.historicalNote = '18/18 verified clubs & July-2005 managers (Genoa -3, Teramo -4, Sambenedettese -6)';
    reassignLeagueClubs(
      serieC1A,
      [
        'tm-club-4084', 'hist-05-club-fermana', 'real-club-110556', 'hist-05-club-giulianova',
        'tm-club-4103', 'real-club-111811', 'tm-club-6692', 'real-club-110912',
        'hist-05-club-pavia', 'hist-05-club-pizzighettone', 'tm-club-4146', 'hist-05-club-pro-sesto',
        'tm-club-1105', 'tm-club-380', 'tm-club-4330', 'hist-05-club-san-marino',
        'hist-05-club-spezia', 'hist-05-club-teramo',
      ],
      clubs,
      PRESEASON_POINTS_DEDUCTIONS_2005_06
    );
  }
  if (serieC1B) {
    serieC1B.name = 'Serie C1 - Girone B';
    serieC1B.shortName = 'C1B';
    serieC1B.dataStatus = 'VERIFIED';
    serieC1B.historicalNote = '18/18 verified clubs & July-2005 managers (Napoli Soccer, Perugia, Frosinone, Sassari Torres)';
    reassignLeagueClubs(
      serieC1B,
      [
        'hist-05-club-acireale', 'hist-05-club-chieti', 'tm-club-704', 'real-club-111657',
        'hist-05-club-gela', 'hist-05-club-grosseto', 'real-club-112124', 'hist-05-club-lanciano',
        'hist-05-club-lucchese', 'hist-05-club-manfredonia', 'hist-05-club-martina', 'hist-05-club-massese',
        'real-club-48', 'tm-club-839', 'real-club-110738', 'hist-05-club-pistoiese',
        'hist-05-club-sangiovannese', 'tm-club-2253',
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

  // --- ENGLAND (20/20 FA Premier League verified) ---
  const pl = findLeague('league-premier-league');
  const ch = findLeague('league-championship');
  const l1 = findLeague('league-league-one');
  if (pl) {
    pl.name = 'FA Premier League';
    pl.dataStatus = 'VERIFIED';
    pl.historicalNote = '20/20 verified 2005/06 FA Premier League clubs & July 1, 2005 managers';
  }
  if (ch) ch.dataStatus = 'PENDING_VERIFICATION';
  if (l1) l1.dataStatus = 'PENDING_VERIFICATION';
  swapClubTiers(
    clubs,
    pl,
    ch,
    [
      'real-club-88', 'real-club-3', 'real-club-4', 'real-club-89',
      'real-club-1790', 'real-club-109', 'real-club-19', 'real-club-12',
    ],
    [
      'real-club-14', 'real-club-1799', 'real-club-1808', 'real-club-1925',
      'real-club-1943', 'real-club-8', 'real-club-1800', 'real-club-1952',
    ]
  );
  swapClubTiers(clubs, pl, l1, ['real-club-1917'], ['real-club-94']);

  // --- GERMANY (18/18 Bundesliga verified; purge RB Leipzig founded 2009) ---
  delete clubs['real-club-112172'];
  const buli = findLeague('league-bundesliga');
  const buli2 = findLeague('league-2-bundesliga');
  const liga3 = findLeague('league-3-liga');
  if (buli) {
    buli.dataStatus = 'VERIFIED';
    buli.historicalNote = '18/18 verified 2005/06 Bundesliga clubs & July 1, 2005 managers';
    reassignLeagueClubs(
      buli,
      [
        'real-club-159', 'real-club-32', 'real-club-21', 'real-club-22',
        'real-club-23', 'real-club-1825', 'real-club-1824', 'real-club-28',
        'real-club-485', 'real-club-166', 'real-club-29', 'real-club-31',
        'real-club-169', 'real-club-171', 'real-club-34', 'real-club-36',
        'real-club-38', 'real-club-175',
      ],
      clubs
    );
  }
  if (buli2) {
    buli2.dataStatus = 'PENDING_VERIFICATION';
    const displaced = ['real-club-1831', 'real-club-10029', 'real-club-100409', 'real-club-580', 'real-club-10030', 'real-club-25'];
    const buli2Ids = buli2.standings
      .map((r) => r.clubId)
      .filter((id) => clubs[id] && !buli?.standings.some((b) => b.clubId === id));
    for (const cid of displaced) {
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

  // --- SPAIN (20/20 La Liga clubs & managers verified) ---
  const laLiga = findLeague('league-la-liga');
  const segunda = findLeague('league-la-liga-2');
  if (laLiga && segunda) {
    laLiga.name = 'Primera División (La Liga)';
    laLiga.dataStatus = 'VERIFIED';
    laLiga.historicalNote = '20/20 verified clubs & July-2005 managers (Alavés Chuchi Cos confirmed 27 Jun 2005; pre-season Monfort note)';
    segunda.dataStatus = 'PENDING_VERIFICATION';
    swapClubTiers(
      clubs,
      laLiga,
      segunda,
      ['real-club-1968', 'real-club-453'],
      ['real-club-468', 'real-club-1853', 'real-club-480']
    );
    reassignLeagueClubs(
      laLiga,
      [...laLiga.standings.map((r) => r.clubId), 'hist-05-club-zaragoza'],
      clubs
    );
  }

  // --- FRANCE (20/20 Ligue 1 clubs & managers verified) ---
  const ligue1 = findLeague('league-ligue-1');
  const ligue2 = findLeague('league-ligue-2');
  const natFr = findLeague('league-national');
  if (ligue1 && ligue2) {
    ligue1.dataStatus = 'VERIFIED';
    ligue1.historicalNote = '20/20 verified clubs & July-2005 managers (ASSE 26 & Toulouse 27 full rosters certified)';
    ligue2.dataStatus = 'PENDING_VERIFICATION';
    swapClubTiers(
      clubs,
      ligue1,
      ligue2,
      ['real-club-1823', 'real-club-71', 'real-club-68', 'real-club-1819'],
      ['real-club-378', 'real-club-1530', 'real-club-1738', 'real-club-111817']
    );
    if (natFr) {
      swapClubTiers(clubs, ligue1, natFr, ['tm-club-750'], ['real-club-217']);
    }
    const l1Ids = ligue1.standings.map((r) => r.clubId);
    reassignLeagueClubs(
      ligue1,
      [...l1Ids, 'hist-05-club-ajaccio', 'hist-05-club-bordeaux'],
      clubs
    );
  }

  for (const l of leagues) {
    if (!l.dataStatus) {
      l.dataStatus = 'PENDING_VERIFICATION';
      l.historicalNote = l.historicalNote ?? '2005/06 full league roster pending historical verification';
    }
  }
  for (const c of Object.values(clubs)) {
    if (c.reserveClubId && !clubs[c.reserveClubId]) c.reserveClubId = undefined;
    if (c.parentClubId && !clubs[c.parentClubId]) c.parentClubId = undefined;
  }
}

function applySeason2005Overlay(
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  leagues: League[],
  _rng: SeededRng
): void {
  realignHistorical2005Pyramid(clubs, leagues);
  const leagueById = new Map(leagues.map((l) => [l.id, l]));

  for (const [clubId, mgr] of Object.entries(MANAGER_OVERRIDES_2005_06)) {
    const club = clubs[clubId];
    if (!club) continue;
    club.manager = {
      ...club.manager,
      name: mgr.name,
      nationality: mgr.nationality,
    };
  }
  // Scrub unverified Serie C1 managers so zero 2026 managers leak into 2005/06
  for (const club of Object.values(clubs)) {
    if (
      (club.leagueId === 'league-serie-c-a' || club.leagueId === 'league-serie-c-b') &&
      !MANAGER_OVERRIDES_2005_06[club.id]
    ) {
      club.manager = {
        ...club.manager,
        name: 'Pending Verification',
        nationality: 'Italy',
      };
    }
  }
  for (const [clubId, stadium] of Object.entries(STADIUM_OVERRIDES_2005_06)) {
    if (clubs[clubId]) {
      clubs[clubId].stadiumName = stadium;
    }
  }

  // Apply imported 2005-07-01 ClubElo prestige calibration when populated via CLI
  const eloRatings = clubElo2005.ratings as Record<string, number>;
  for (const [clubId, elo] of Object.entries(eloRatings)) {
    const club = clubs[clubId];
    if (!club || !Number.isFinite(elo)) continue;
    const mappedPrestige = Math.max(55, Math.min(92, Math.round(52 + (elo - 1350) / 17.5)));
    club.prestige = mappedPrestige;
  }

  // Strict anti-invention filter: purge all unverified 2026 base players
  for (const [pid, p] of Object.entries(players)) {
    const ageInJuly2005 = p.age - 21;
    if (ageInJuly2005 < 18 || !VERIFIED_2005_BASE_CARRYOVER_IDS.has(pid)) {
      delete players[pid];
    }
  }

  for (const spec of VERIFIED_PLAYERS_2005_06) {
    const club = clubs[spec.clubId];
    if (!club) continue;
    const leaguePrestige = leagueById.get(club.leagueId)?.prestige ?? club.prestige ?? 80;
    const player = buildHistorical2005Player(spec, leaguePrestige);
    players[player.id] = player;
  }
}

export const SEASON_05_OVERLAY: SeasonOverlayAdapter = {
  id: '05',
  reconciledPlayerIds: new Set<string>(VERIFIED_PLAYERS_2005_06.map((s) => `hist-05-${s.slug}`)),
  apply(clubs, players, leagues, rng) {
    applySeason2005Overlay(clubs, players, leagues, rng);
  },
};
