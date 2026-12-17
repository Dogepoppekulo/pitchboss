import { getDatapackPlaystyleRequirement } from '../core-domain/datapack-runtime';
import { UEFA_COUNTRY_QUOTAS } from '../core-domain/european-cups';
import { PLAYSTYLES_CATALOG } from '../core-domain/playstyles';
import { createDefaultSavedSchemes } from '../core-domain/schemes';
import {
  computeWeeklySponsorIncomeFromContracts,
  generateInitialSponsors,
} from '../core-domain/sponsors';
import { ROLE_OPTIONS_BY_GROUP, autoPickBestLineup, findFormationPreset } from '../core-domain/tactics';
import {
  AcceleRATE,
  Club,
  ClubManager,
  GrowthProfile,
  League,
  Personality,
  Player,
  PlayerPlayStyle,
  PlayStyleId,
  Position,
  SquadRolePromised,
  Temper,
  getPositionGroup,
} from '../core-domain/types';
import { calculateXTV } from '../core-domain/xtv';
import { createRng } from '../match-engine/prng';
import legacyUefaHydration from './legacy-uefa-hydration.json';

interface HydratedLegacyPlayer {
  legacyPlayerId: number;
  firstName: string;
  lastName: string;
  age: number;
  nationality: string;
  heightCm: number;
  weightKg: number;
  preferredFoot: 'Left' | 'Right';
  weakFoot: number;
  skillMoves: number;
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
  contractYearsLeft: number;
  loanParentClubKey: string | null;
}

interface HydratedLegacyClub {
  legacyTeamId: number;
  legacyLeagueId: number;
  clubKey: string;
  name: string;
  overallRating: number;
  primaryColor: string;
  secondaryColor: string;
  stadiumName: string;
  stadiumCapacity: number;
  manager: { name: string; nationality: string };
  players: HydratedLegacyPlayer[];
}

function normExpansionClubKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const LEGACY_LEAGUE_IDS_BY_COUNTRY: Readonly<Record<string, readonly number[]>> = {
  Poland: [66],
  Norway: [41],
  Denmark: [1],
  Austria: [80],
  Ireland: [65],
  Romania: [330],
  Czechia: [76],
  Croatia: [76],
  Ukraine: [76],
  Cyprus: [76],
  Hungary: [76],
  Azerbaijan: [76],
  Finland: [76],
};

function hashClubSeed(baseSeed: number, leagueId: string, clubId: string): number {
  let h = baseSeed ^ 0x9e3779b9;
  const s = `${leagueId}::${clubId}`;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 0x85ebca6b);
    h = (h ^ (h >>> 13)) >>> 0;
  }
  return h || 1;
}

const HYDRATION_CLUB_ALIASES: Record<string, string> = {
  skslaviaprague: 'slaviapraha',
  acspartaprague: 'spartapraha',
  fcviktoriaplzen: 'viktoriaplzen',
  gnkdinamozagreb: 'dinamozagreb',
  hnkhajduksplit: 'hajduksplit',
  fcshakhtardonetsk: 'shakhtardonetsk',
  fcdynamokyiv: 'dynamokyiv',
  apoelfc: 'apoelnicosiafc',
  ferencvaros: 'ferencvarositc',
  qarabag: 'qarabagfk',
  legiawarsaw: 'legiawarszawa',
  agfaarhus: 'agf',
  obodense: 'odenseboldklub',
  kfumoslo: 'kfumkamerateneoslo',
  fcredbullsalzburg: 'rbsalzburg',
  fcrapidbucuresti: 'fcrapid',
};

const HYDRATED_CLUB_BY_KEY: Map<string, HydratedLegacyClub> = (() => {
  const m = new Map<string, HydratedLegacyClub>();
  for (const c of legacyUefaHydration.clubs as HydratedLegacyClub[]) {
    m.set(c.clubKey, c);
  }
  return m;
})();

function findHydratedLegacyClub(
  clubName: string,
  country: string,
  isReserve = false
): HydratedLegacyClub | undefined {
  if (isReserve || /\s(II|B)$/i.test(clubName.trim())) return undefined;
  const allowedLeagues = LEGACY_LEAGUE_IDS_BY_COUNTRY[country];
  if (!allowedLeagues || allowedLeagues.length === 0) return undefined;

  const isAllowed = (hc: HydratedLegacyClub) => allowedLeagues.includes(hc.legacyLeagueId);
  const k = normExpansionClubKey(clubName);
  const direct = HYDRATED_CLUB_BY_KEY.get(k);
  if (direct && isAllowed(direct)) return direct;
  const alias = HYDRATION_CLUB_ALIASES[k];
  if (alias) {
    const aliased = HYDRATED_CLUB_BY_KEY.get(alias);
    if (aliased && isAllowed(aliased)) return aliased;
  }
  if (k.length >= 6) {
    for (const [hk, hc] of HYDRATED_CLUB_BY_KEY.entries()) {
      if (isAllowed(hc) && hk.length >= 6 && (hk.includes(k) || k.includes(hk))) {
        return hc;
      }
    }
  }
  return undefined;
}

interface ExpansionClubSeed {
  name: string;
  id?: string;
  nonPromotable?: boolean;
  ovrBoost?: number;
}

interface ExpansionLeagueSpec {
  id: string;
  name: string;
  shortName: string;
  country: string;
  tier: 1 | 2;
  simulationTier: 'PLAYABLE' | 'CPU_BACKGROUND';
  calendarType: 'AUTUMN_SPRING' | 'SOLAR';
  uefaBlock: 'BLOCK_1_A' | 'BLOCK_2_B' | 'BLOCK_3_C';
  promotionSpots: number;
  relegationSpots: number;
  continentalSpots: number;
  promotesToLeagueId?: string;
  relegatesToLeagueId?: string;
  formatSummary: string;
  clubs: ExpansionClubSeed[];
}

const EXPANSION_LEAGUES: ExpansionLeagueSpec[] = [
  // =========================================================================
  // BLOCK 1 (FASCIA A): 5 Playable Nations (10 Divisions) + Cyprus + 9 CPU
  // =========================================================================
  {
    id: 'league-czech-chance-liga',
    name: 'Chance Liga',
    shortName: 'CZ1',
    country: 'Czechia',
    tier: 1,
    simulationTier: 'PLAYABLE',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 4,
    relegatesToLeagueId: 'league-czech-cnfl',
    formatSummary: '16 clubs • 30 MW + 3 Post-Season Pools',
    clubs: [
      { name: 'SK Slavia Prague', ovrBoost: 6 },
      { name: 'AC Sparta Prague', ovrBoost: 5 },
      { name: 'FC Viktoria Plzeň', ovrBoost: 4 },
      { name: 'FC Baník Ostrava', ovrBoost: 2 },
      { name: 'FC Slovan Liberec', ovrBoost: 2 },
      { name: 'SK Sigma Olomouc', ovrBoost: 1 },
      { name: 'FK Mladá Boleslav', ovrBoost: 1 },
      { name: 'FK Jablonec' },
      { name: 'Bohemians 1905' },
      { name: 'FC Hradec Králové' },
      { name: 'FK Pardubice', ovrBoost: -1 },
      { name: '1. FC Slovácko', ovrBoost: -1 },
      { name: 'FK Teplice', ovrBoost: -1 },
      { name: 'FC Zlín', ovrBoost: -2 },
      { name: 'FC Zbrojovka Brno', ovrBoost: -2 },
      { name: 'SK Artis Brno', ovrBoost: -3 },
    ],
  },
  {
    id: 'league-czech-cnfl',
    name: 'Chance Národní Liga',
    shortName: 'CZ2',
    country: 'Czechia',
    tier: 2,
    simulationTier: 'PLAYABLE',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 2,
    relegationSpots: 2,
    continentalSpots: 0,
    promotesToLeagueId: 'league-czech-chance-liga',
    formatSummary: '16 clubs • 30 MW • 1st Direct + 2nd–3rd PO',
    clubs: [
      { name: 'MFK Karviná', ovrBoost: 3 },
      { name: 'FK Dukla Prague', ovrBoost: 3 },
      { name: 'FC Silon Táborsko', ovrBoost: 1 },
      { name: 'FK Viagem Ústí nad Labem', ovrBoost: 1 },
      { name: 'FC Baník Ostrava B', nonPromotable: true },
      { name: 'FK Příbram' },
      { name: 'SFC Opava' },
      { name: 'FK Viktoria Žižkov' },
      { name: 'FC Sellier & Bellot Vlašim' },
      { name: 'SK Slavia Prague B', nonPromotable: true },
      { name: 'SK Hanácká Slavia Kroměříž', ovrBoost: -1 },
      { name: '1. SK Prostějov', ovrBoost: -1 },
      { name: 'FC Vysočina Jihlava', ovrBoost: -1 },
      { name: 'SK Kladno', ovrBoost: -2 },
      { name: 'FK Arsenal Česká Lípa', ovrBoost: -2 },
      { name: 'FK Třinec', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-poland-ekstraklasa',
    name: 'PKO BP Ekstraklasa',
    shortName: 'PL1',
    country: 'Poland',
    tier: 1,
    simulationTier: 'PLAYABLE',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 3,
    continentalSpots: 4,
    relegatesToLeagueId: 'league-poland-1-liga',
    formatSummary: '18 clubs • 34 MW Double Round-Robin',
    clubs: [
      { name: 'Lech Poznań', ovrBoost: 5 },
      { name: 'Raków Częstochowa', ovrBoost: 5 },
      { name: 'Jagiellonia Białystok', ovrBoost: 4 },
      { name: 'Legia Warsaw', ovrBoost: 4 },
      { name: 'Pogoń Szczecin', ovrBoost: 2 },
      { name: 'Górnik Zabrze', ovrBoost: 1 },
      { name: 'Cracovia', ovrBoost: 1 },
      { name: 'Widzew Łódź', ovrBoost: 1 },
      { name: 'Motor Lublin' },
      { name: 'Piast Gliwice' },
      { name: 'Radomiak Radom' },
      { name: 'Zagłębie Lubin' },
      { name: 'GKS Katowice', ovrBoost: -1 },
      { name: 'Korona Kielce', ovrBoost: -1 },
      { name: 'Śląsk Wrocław', ovrBoost: -1 },
      { name: 'Wisła Kraków', ovrBoost: -2 },
      { name: 'Wisła Płock', ovrBoost: -2 },
      { name: 'Wieczysta Kraków', ovrBoost: -3 },
    ],
  },
  {
    id: 'league-poland-1-liga',
    name: 'Betclic I liga',
    shortName: 'PL2',
    country: 'Poland',
    tier: 2,
    simulationTier: 'PLAYABLE',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 3,
    relegationSpots: 3,
    continentalSpots: 0,
    promotesToLeagueId: 'league-poland-ekstraklasa',
    formatSummary: '18 clubs • 34 MW • Top 2 + 3rd–6th Play-Offs',
    clubs: [
      { name: 'Polonia Warsaw', ovrBoost: 3 },
      { name: 'ŁKS Łódź', ovrBoost: 3 },
      { name: 'Arka Gdynia', ovrBoost: 2 },
      { name: 'Lechia Gdańsk', ovrBoost: 2 },
      { name: 'Miedź Legnica', ovrBoost: 1 },
      { name: 'Warta Poznań', ovrBoost: 1 },
      { name: 'Bruk-Bet Termalica Nieciecza', ovrBoost: 1 },
      { name: 'Ruch Chorzów' },
      { name: 'Stal Mielec' },
      { name: 'Stal Rzeszów' },
      { name: 'Puszcza Niepołomice' },
      { name: 'Polonia Bytom', ovrBoost: -1 },
      { name: 'Pogoń Grodzisk Mazowiecki', ovrBoost: -1 },
      { name: 'Podbeskidzie Bielsko-Biała', ovrBoost: -1 },
      { name: 'Pogoń Siedlce', ovrBoost: -2 },
      { name: 'Chrobry Głogów', ovrBoost: -2 },
      { name: 'Odra Opole', ovrBoost: -2 },
      { name: 'Unia Skierniewice', ovrBoost: -3 },
    ],
  },
  {
    id: 'league-denmark-superliga',
    name: '3F Superliga',
    shortName: 'DK1',
    country: 'Denmark',
    tier: 1,
    simulationTier: 'PLAYABLE',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 4,
    relegatesToLeagueId: 'league-denmark-1-div',
    formatSummary: '12 clubs • AGF Champ • 22 MW + Split (10 MW)',
    clubs: [
      { name: 'Aarhus GF', ovrBoost: 5 },
      { name: 'FC København', ovrBoost: 5 },
      { name: 'FC Midtjylland', ovrBoost: 5 },
      { name: 'Brøndby IF', ovrBoost: 3 },
      { name: 'FC Nordsjælland', ovrBoost: 2 },
      { name: 'Randers FC', ovrBoost: 1 },
      { name: 'Silkeborg IF' },
      { name: 'Viborg FF' },
      { name: 'Odense BK', ovrBoost: -1 },
      { name: 'Sønderjyske Fodbold', ovrBoost: -1 },
      { name: 'Lyngby Boldklub', ovrBoost: -2 },
      { name: 'AC Horsens', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-denmark-1-div',
    name: '1. Division',
    shortName: 'DK2',
    country: 'Denmark',
    tier: 2,
    simulationTier: 'PLAYABLE',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 2,
    relegationSpots: 2,
    continentalSpots: 0,
    promotesToLeagueId: 'league-denmark-superliga',
    formatSummary: '12 clubs • 22 MW + Promotion / Relegation Split (10 MW)',
    clubs: [
      { name: 'Vejle BK', ovrBoost: 3 },
      { name: 'FC Fredericia', ovrBoost: 2 },
      { name: 'AaB', ovrBoost: 2 },
      { name: 'Esbjerg fB', ovrBoost: 1 },
      { name: 'Hvidovre IF' },
      { name: 'Kolding IF' },
      { name: 'Hobro IK' },
      { name: 'HB Køge', ovrBoost: -1 },
      { name: 'Hillerød Fodbold', ovrBoost: -1 },
      { name: 'Aarhus Fremad', ovrBoost: -2 },
      { name: 'AB Gladsaxe', ovrBoost: -2 },
      { name: 'Vendsyssel FF', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-norway-eliteserien',
    name: 'Eliteserien',
    shortName: 'NO1',
    country: 'Norway',
    tier: 1,
    simulationTier: 'PLAYABLE',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 4,
    relegatesToLeagueId: 'league-norway-obos',
    formatSummary: '16 clubs • Solar 2026/27 • Bodø/Glimt Champ • 30 MW + HamKam–Kongsvinger PO',
    clubs: [
      { name: 'FK Bodø/Glimt', ovrBoost: 6 },
      { name: 'Viking FK', ovrBoost: 4 },
      { name: 'Molde FK', ovrBoost: 3 },
      { name: 'SK Brann', ovrBoost: 3 },
      { name: 'Rosenborg BK', ovrBoost: 2 },
      { name: 'Lillestrøm SK', ovrBoost: 1 },
      { name: 'Tromsø IL' },
      { name: 'Sarpsborg 08' },
      { name: 'Fredrikstad FK' },
      { name: 'Vålerenga Fotball' },
      { name: 'Strømsgodset Toppfotball', ovrBoost: -1 },
      { name: 'Sandefjord Fotball', ovrBoost: -1 },
      { name: 'KFUM Oslo', ovrBoost: -1 },
      { name: 'Kristiansund BK', ovrBoost: -2 },
      { name: 'HamKam Fotball', ovrBoost: -2 },
      { name: 'FK Haugesund', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-norway-obos',
    name: 'OBOS-ligaen',
    shortName: 'NO2',
    country: 'Norway',
    tier: 2,
    simulationTier: 'PLAYABLE',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 2,
    relegationSpots: 2,
    continentalSpots: 0,
    promotesToLeagueId: 'league-norway-eliteserien',
    formatSummary: '16 clubs • Solar Calendar • 30 MW + Promotion Play-Offs',
    clubs: [
      { name: 'Aalesunds FK', ovrBoost: 3 },
      { name: 'IK Start', ovrBoost: 3 },
      { name: 'Kongsvinger IL', ovrBoost: 2 },
      { name: 'Stabæk Fotball', ovrBoost: 2 },
      { name: 'Odds BK', ovrBoost: 1 },
      { name: 'Bryne FK', ovrBoost: 1 },
      { name: 'Ranheim Fotball' },
      { name: 'Egersunds IK' },
      { name: 'Strømmen IF', ovrBoost: -1 },
      { name: 'IL Hødd', ovrBoost: -1 },
      { name: 'Lyn 1896 FK', ovrBoost: -1 },
      { name: 'Sandnes Ulf', ovrBoost: -1 },
      { name: 'Moss FK', ovrBoost: -2 },
      { name: 'Sogndal Fotball', ovrBoost: -2 },
      { name: 'Åsane Fotball', ovrBoost: -2 },
      { name: 'Raufoss IL', ovrBoost: -3 },
    ],
  },
  {
    id: 'league-austria-bundesliga',
    name: 'Austrian Bundesliga',
    shortName: 'AT1',
    country: 'Austria',
    tier: 1,
    simulationTier: 'PLAYABLE',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 3,
    relegatesToLeagueId: 'league-austria-2-liga',
    formatSummary: '12 clubs • 22 MW + Championship / Relegation Split',
    clubs: [
      { name: 'LASK', ovrBoost: 5 },
      { name: 'FC Red Bull Salzburg', ovrBoost: 6 },
      { name: 'SK Sturm Graz', ovrBoost: 5 },
      { name: 'SK Rapid', ovrBoost: 3 },
      { name: 'FK Austria Wien', ovrBoost: 3 },
      { name: 'Wolfsberger AC', ovrBoost: 1 },
      { name: 'TSV Hartberg' },
      { name: 'SCR Altach' },
      { name: 'SV Ried', ovrBoost: -1 },
      { name: 'WSG Tirol', ovrBoost: -1 },
      { name: 'Grazer AK', ovrBoost: -2 },
      { name: 'SC Austria Lustenau', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-austria-2-liga',
    name: '2. Liga',
    shortName: 'AT2',
    country: 'Austria',
    tier: 2,
    simulationTier: 'PLAYABLE',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 1,
    relegationSpots: 3,
    continentalSpots: 0,
    promotesToLeagueId: 'league-austria-bundesliga',
    formatSummary: '16 clubs • 30 MW Double Round-Robin (II Teams Non-Promotable)',
    clubs: [
      { name: 'FC Blau-Weiß Linz', ovrBoost: 3 },
      { name: 'FC Admira Wacker Mödling', ovrBoost: 3 },
      { name: 'SKN St. Pölten', ovrBoost: 2 },
      { name: 'First Vienna FC 1894', ovrBoost: 1 },
      { name: 'SKU Amstetten', ovrBoost: 1 },
      { name: 'FC Wacker Innsbruck', ovrBoost: 1 },
      { name: 'SV Austria Salzburg' },
      { name: 'Kapfenberger SV' },
      { name: 'SC Bregenz' },
      { name: 'FAC Team für Wien', ovrBoost: -1 },
      { name: 'FC Hertha Wels', ovrBoost: -1 },
      { name: 'ASK Voitsberg', ovrBoost: -2 },
      { name: 'FC Liefering', nonPromotable: true },
      { name: 'Young Violets Wien', nonPromotable: true, ovrBoost: -1 },
      { name: 'SK Sturm Graz II', nonPromotable: true, ovrBoost: -1 },
      { name: 'SK Rapid Wien II', nonPromotable: true, ovrBoost: -1 },
    ],
  },
  {
    id: 'league-cyprus-first',
    name: 'Cyprus First Division',
    shortName: 'CY1',
    country: 'Cyprus',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 3,
    continentalSpots: 4,
    formatSummary: '14 verified clubs • 28 Aug 2026 – 23 May 2027 • Omonia Nicosia UCL Q2',
    clubs: [
      { name: 'APOEL FC', ovrBoost: 4 },
      { name: 'AEK Larnaca', ovrBoost: 3 },
      { name: 'Aris Limassol', ovrBoost: 3 },
      { name: 'Omonia Nicosia', ovrBoost: 3 },
      { name: 'Pafos FC', ovrBoost: 3 },
      { name: 'AEL Limassol', ovrBoost: 1 },
      { name: 'Apollon Limassol', ovrBoost: 1 },
      { name: 'Anorthosis Famagusta' },
      { name: 'Nea Salamis' },
      { name: 'PAC Omonia 29M', ovrBoost: -1 },
      { name: 'Olympiakos Nicosia', ovrBoost: -1 },
      { name: 'Omonia Aradippou', ovrBoost: -2 },
      { name: 'Krasava ENY Ypsonas', ovrBoost: -2 },
      { name: 'Karmiotissa', ovrBoost: -3 },
    ],
  },
  {
    id: 'league-ukraine-premier',
    name: 'Ukrainian Premier League',
    shortName: 'UA1',
    country: 'Ukraine',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: '16 clubs • 30 MW Double Round-Robin (FC 26 Shakhtar & Dynamo)',
    clubs: [
      { name: 'Shakhtar Donetsk', ovrBoost: 6 },
      { name: 'Dynamo Kyiv', ovrBoost: 5 },
      { name: 'FC Oleksandriya', ovrBoost: 2 },
      { name: 'Polissya Zhytomyr', ovrBoost: 2 },
      { name: 'Kryvbas Kryvyi Rih', ovrBoost: 1 },
      { name: 'Karpaty Lviv', ovrBoost: 1 },
      { name: 'LNZ Cherkasy' },
      { name: 'Rukh Lviv' },
      { name: 'Zorya Luhansk' },
      { name: 'Kolos Kovalivka' },
      { name: 'Veres Rivne', ovrBoost: -1 },
      { name: 'Obolon Kyiv', ovrBoost: -1 },
      { name: 'Metalist 1925 Kharkiv', ovrBoost: -1 },
      { name: 'Epitsentr Kamianets-Podilskyi', ovrBoost: -2 },
      { name: 'SC Poltava', ovrBoost: -2 },
      { name: 'FC Kudrivka', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-croatia-hnl',
    name: 'SuperSport HNL',
    shortName: 'HR1',
    country: 'Croatia',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: '10 clubs • SuperSport HNL (FC 26 Dinamo & Hajduk)',
    clubs: [
      { name: 'Dinamo Zagreb', ovrBoost: 5 },
      { name: 'Hajduk Split', id: 'real-club-hajduk-split', ovrBoost: 4 },
      { name: 'HNK Rijeka', ovrBoost: 3 },
      { name: 'NK Varaždin', ovrBoost: 1 },
      { name: 'NK Slaven Belupo', ovrBoost: 1 },
      { name: 'NK Istra 1961' },
      { name: 'NK Osijek' },
      { name: 'NK Lokomotiva Zagreb', ovrBoost: -1 },
      { name: 'HNK Gorica', ovrBoost: -1 },
      { name: 'HNK Vukovar 1991', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-serbia-superliga',
    name: 'Serbian SuperLiga',
    shortName: 'RS1',
    country: 'Serbia',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: '16 clubs • 30 MW + Play-Off / Play-Out (Red Star & Partizan)',
    clubs: [
      { name: 'Red Star Belgrade', ovrBoost: 6 },
      { name: 'FK Partizan', id: 'real-club-partizan', ovrBoost: 4 },
      { name: 'FK Vojvodina', ovrBoost: 2 },
      { name: 'TSC Bačka Topola', ovrBoost: 2 },
      { name: 'Radnički Kragujevac', ovrBoost: 1 },
      { name: 'OFK Beograd', ovrBoost: 1 },
      { name: 'FK Čukarički' },
      { name: 'FK Novi Pazar' },
      { name: 'Mladost Lučani' },
      { name: 'FK Spartak Subotica' },
      { name: 'FK IMT', ovrBoost: -1 },
      { name: 'FK Železničar Pančevo', ovrBoost: -1 },
      { name: 'FK Napredak Kruševac', ovrBoost: -1 },
      { name: 'FK Radnički Niš', ovrBoost: -2 },
      { name: 'FK Radnik Surdulica', ovrBoost: -2 },
      { name: 'FK Javor Ivanjica', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-hungary-nb1',
    name: 'Nemzeti Bajnokság I',
    shortName: 'HU1',
    country: 'Hungary',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: '12 clubs • Nemzeti Bajnokság I (ETO Győr & FC 26 Ferencváros)',
    clubs: [
      { name: 'ETO Győr', ovrBoost: 4 },
      { name: 'Ferencvárosi TC', ovrBoost: 5 },
      { name: 'Puskás Akadémia', ovrBoost: 2 },
      { name: 'Paksi FC', ovrBoost: 2 },
      { name: 'MTK Budapest', ovrBoost: 1 },
      { name: 'Újpest FC', ovrBoost: 1 },
      { name: 'Diósgyőri VTK' },
      { name: 'Nyíregyháza Spartacus' },
      { name: 'Zalaegerszegi TE', ovrBoost: -1 },
      { name: 'Debreceni VSC', ovrBoost: -1 },
      { name: 'Kisvárda FC', ovrBoost: -2 },
      { name: 'Kazincbarcikai SC', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-romania-superliga',
    name: 'SuperLiga Romania',
    shortName: 'RO1',
    country: 'Romania',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: '16 clubs • 30 MW + Play-Off / Play-Out (FC 26 Real Rosters)',
    clubs: [
      { name: 'Universitatea Craiova', ovrBoost: 4 },
      { name: 'FCSB', ovrBoost: 4 },
      { name: 'CFR Cluj', ovrBoost: 3 },
      { name: 'FC Rapid București', ovrBoost: 2 },
      { name: 'Dinamo București', ovrBoost: 1 },
      { name: 'Universitatea Cluj' },
      { name: 'Farul Constanța' },
      { name: 'Petrolul Ploiești' },
      { name: 'UTA Arad' },
      { name: 'FC Botoșani' },
      { name: 'FC Hermannstadt' },
      { name: 'ASC Oțelul Galați' },
      { name: 'FC Argeș', ovrBoost: -1 },
      { name: 'Unirea Slobozia', ovrBoost: -1 },
      { name: 'Metaloglobus București', ovrBoost: -2 },
      { name: 'FK Csíkszereda Miercurea Ciuc', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-slovakia-nike-liga',
    name: 'Niké liga',
    shortName: 'SK1',
    country: 'Slovakia',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: '12 clubs • 22 MW + Championship / Relegation Split (Slovan Bratislava)',
    clubs: [
      { name: 'Slovan Bratislava', ovrBoost: 5 },
      { name: 'MŠK Žilina', ovrBoost: 3 },
      { name: 'FC Spartak Trnava', ovrBoost: 2 },
      { name: 'DAC Dunajská Streda', ovrBoost: 2 },
      { name: 'FC Košice', ovrBoost: 1 },
      { name: 'FK Železiarne Podbrezová' },
      { name: 'MFK Zemplín Michalovce' },
      { name: 'KFC Komárno' },
      { name: 'MFK Skalica', ovrBoost: -1 },
      { name: 'MFK Ružomberok', ovrBoost: -1 },
      { name: 'AS Trenčín', ovrBoost: -2 },
      { name: 'FC Tatran Prešov', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-slovenia-prvaliga',
    name: 'PrvaLiga',
    shortName: 'SI1',
    country: 'Slovenia',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: '10 clubs • PrvaLiga (NK Celje, Olimpija & Maribor)',
    clubs: [
      { name: 'NK Celje', ovrBoost: 4 },
      { name: 'NK Olimpija Ljubljana', ovrBoost: 3 },
      { name: 'NK Maribor', ovrBoost: 3 },
      { name: 'FC Koper', ovrBoost: 2 },
      { name: 'NK Bravo', ovrBoost: 1 },
      { name: 'ND Primorje' },
      { name: 'NŠ Mura' },
      { name: 'NK Radomlje', ovrBoost: -1 },
      { name: 'NK Domžale', ovrBoost: -1 },
      { name: 'NK Aluminij', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-bulgaria-first',
    name: 'First Professional League',
    shortName: 'BG1',
    country: 'Bulgaria',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: '16 clubs • 30 MW + Championship / Relegation Split (Levski & Ludogorets)',
    clubs: [
      { name: 'Levski Sofia', ovrBoost: 4 },
      { name: 'Ludogorets Razgrad', ovrBoost: 4 },
      { name: 'Cherno More Varna', ovrBoost: 2 },
      { name: 'Arda Kardzhali', ovrBoost: 2 },
      { name: 'CSKA Sofia', ovrBoost: 2 },
      { name: 'Botev Plovdiv', ovrBoost: 1 },
      { name: 'Spartak Varna' },
      { name: 'Beroe Stara Zagora' },
      { name: 'Slavia Sofia' },
      { name: 'CSKA 1948 Sofia' },
      { name: 'Septemvri Sofia', ovrBoost: -1 },
      { name: 'Lokomotiv Sofia', ovrBoost: -1 },
      { name: 'Lokomotiv Plovdiv', ovrBoost: -1 },
      { name: 'Botev Vratsa', ovrBoost: -2 },
      { name: 'Dobrudzha Dobrich', ovrBoost: -2 },
      { name: 'PFC Montana', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-israel-ligat-haal',
    name: "Ligat Ha'Al",
    shortName: 'IL1',
    country: 'Israel',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_1_A',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: "14 clubs • 26 MW + Championship / Relegation Split (Hapoel Be'er Sheva)",
    clubs: [
      { name: "Hapoel Be'er Sheva", ovrBoost: 4 },
      { name: 'Maccabi Tel Aviv', ovrBoost: 4 },
      { name: 'Maccabi Haifa', ovrBoost: 3 },
      { name: 'Beitar Jerusalem', ovrBoost: 2 },
      { name: 'Hapoel Haifa', ovrBoost: 1 },
      { name: 'Maccabi Netanya', ovrBoost: 1 },
      { name: 'Hapoel Jerusalem' },
      { name: 'Maccabi Bnei Reineh' },
      { name: 'Ironi Kiryat Shmona' },
      { name: 'Bnei Sakhnin', ovrBoost: -1 },
      { name: 'FC Ashdod', ovrBoost: -1 },
      { name: 'Ironi Tiberias', ovrBoost: -2 },
      { name: 'Hapoel Tel Aviv', ovrBoost: -1 },
      { name: 'Hapoel Petah Tikva', ovrBoost: -2 },
    ],
  },

  // =========================================================================
  // BLOCK 2 (FASCIA B): 11 CPU-Automated Background Leagues
  // =========================================================================
  {
    id: 'league-azerbaijan-premier',
    name: 'Premyer Liqası',
    shortName: 'AZ1',
    country: 'Azerbaijan',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_2_B',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • Sabah FK & Qarabağ',
    clubs: [
      { name: 'Sabah FK', ovrBoost: 4 },
      { name: 'Qarabağ FK', ovrBoost: 5 },
      { name: 'Zira FK', ovrBoost: 2 },
      { name: 'Neftçi PFK', ovrBoost: 1 },
      { name: 'Araz-Naxçıvan' },
      { name: 'Turan Tovuz' },
      { name: 'Sumgayit FK', ovrBoost: -1 },
      { name: 'Sabail FK', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-kazakhstan-premier',
    name: 'Kazakhstan Premier League',
    shortName: 'KZ1',
    country: 'Kazakhstan',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_2_B',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Solar League • Kairat, Ordabasy & FC Astana',
    clubs: [
      { name: 'FC Kairat', ovrBoost: 4 },
      { name: 'FC Ordabasy', ovrBoost: 4 },
      { name: 'FC Astana', id: 'real-club-astana', ovrBoost: 4 },
      { name: 'FC Aktobe', ovrBoost: 2 },
      { name: 'FC Tobol', ovrBoost: 1 },
      { name: 'FC Elimai' },
      { name: 'FC Zhenis', ovrBoost: -1 },
      { name: 'FC Kyzylzhar', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-armenia-premier',
    name: 'Armenian Premier League',
    shortName: 'AM1',
    country: 'Armenia',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_2_B',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • Ararat-Armenia & Noah',
    clubs: [
      { name: 'FC Ararat-Armenia', ovrBoost: 4 },
      { name: 'FC Noah', ovrBoost: 3 },
      { name: 'FC Pyunik', ovrBoost: 2 },
      { name: 'FC Urartu', ovrBoost: 1 },
      { name: 'Alashkert FC' },
      { name: 'FC Shirak' },
      { name: 'FC Van', ovrBoost: -1 },
      { name: 'BKMA Yerevan', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-georgia-erovnuli',
    name: 'Erovnuli Liga',
    shortName: 'GE1',
    country: 'Georgia',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_2_B',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Solar League • Iberia 1999 & Dinamo Tbilisi',
    clubs: [
      { name: 'FC Iberia 1999', ovrBoost: 4 },
      { name: 'FC Dinamo Tbilisi', ovrBoost: 4 },
      { name: 'FC Torpedo Kutaisi', ovrBoost: 2 },
      { name: 'FC Dila Gori', ovrBoost: 1 },
      { name: 'FC Dinamo Batumi', ovrBoost: 1 },
      { name: 'FC Samgurali' },
      { name: 'FC Kolkheti 1913', ovrBoost: -1 },
      { name: 'FC Telavi', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-bosnia-wwin',
    name: 'WWin Liga BiH',
    shortName: 'BA1',
    country: 'Bosnia-Herzegovina',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_2_B',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • Borac Banja Luka & Zrinjski',
    clubs: [
      { name: 'FK Borac Banja Luka', ovrBoost: 4 },
      { name: 'HŠK Zrinjski Mostar', ovrBoost: 3 },
      { name: 'FK Sarajevo', ovrBoost: 2 },
      { name: 'FK Željezničar', ovrBoost: 1 },
      { name: 'FK Velež Mostar' },
      { name: 'NK Široki Brijeg' },
      { name: 'FK Sloga Meridian', ovrBoost: -1 },
      { name: 'FK Sloboda Tuzla', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-albania-superiore',
    name: 'Kategoria Superiore',
    shortName: 'AL1',
    country: 'Albania',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_2_B',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • KF Egnatia',
    clubs: [
      { name: 'KF Egnatia', ovrBoost: 4 },
      { name: 'FK Partizani Tirana', ovrBoost: 3 },
      { name: 'KF Vllaznia', ovrBoost: 2 },
      { name: 'KF Tirana', ovrBoost: 1 },
      { name: 'FC Dinamo City' },
      { name: 'KF Skënderbeu' },
      { name: 'KF Teuta', ovrBoost: -1 },
      { name: 'KF Laçi', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-latvia-virsliga',
    name: 'Virslīga',
    shortName: 'LV1',
    country: 'Latvia',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_2_B',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: 'CPU Solar League • Riga FC & RFS',
    clubs: [
      { name: 'Riga FC', ovrBoost: 4 },
      { name: 'FC RFS', ovrBoost: 4 },
      { name: 'FK Auda', ovrBoost: 2 },
      { name: 'Valmiera FC', ovrBoost: 1 },
      { name: 'FK Liepāja' },
      { name: 'BFC Daugavpils' },
      { name: 'FK Metta', ovrBoost: -1 },
      { name: 'FS Jelgava', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-lithuania-a-lyga',
    name: 'A Lyga',
    shortName: 'LT1',
    country: 'Lithuania',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_2_B',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: 'CPU Solar League • Kauno Žalgiris',
    clubs: [
      { name: 'FK Kauno Žalgiris', ovrBoost: 4 },
      { name: 'FK Žalgiris Vilnius', ovrBoost: 3 },
      { name: 'FC Hegelmann', ovrBoost: 2 },
      { name: 'FK Panevėžys', ovrBoost: 1 },
      { name: 'FK Banga' },
      { name: 'FA Šiauliai' },
      { name: 'FK Sūduva', ovrBoost: -1 },
      { name: 'DFK Dainava', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-finland-veikkausliiga',
    name: 'Veikkausliiga',
    shortName: 'FI1',
    country: 'Finland',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_2_B',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: 'CPU Solar League • KuPS & Inter Turku',
    clubs: [
      { name: 'KuPS', ovrBoost: 4 },
      { name: 'FC Inter Turku', ovrBoost: 4 },
      { name: 'HJK Helsinki', ovrBoost: 3 },
      { name: 'Ilves Tampere', ovrBoost: 2 },
      { name: 'SJK Seinäjoki', ovrBoost: 1 },
      { name: 'VPS Vaasa' },
      { name: 'FC Haka', ovrBoost: -1 },
      { name: 'AC Oulu', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-andorra-primera',
    name: 'Primera Divisió',
    shortName: 'AD1',
    country: 'Andorra',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_2_B',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: "CPU Background League • Inter Club d'Escaldes",
    clubs: [
      { name: "Inter Club d'Escaldes", ovrBoost: 4 },
      { name: 'UE Santa Coloma', ovrBoost: 3 },
      { name: 'FC Santa Coloma', ovrBoost: 2 },
      { name: 'Atlètic Club dEscaldes', ovrBoost: 1 },
      { name: 'Penya Encarnada' },
      { name: 'FC Ordino' },
      { name: 'CF Esperança', ovrBoost: -1 },
      { name: 'FS La Massana', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-gibraltar-football',
    name: 'Gibraltar Football League',
    shortName: 'GI1',
    country: 'Gibraltar',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_2_B',
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • Lincoln Red Imps',
    clubs: [
      { name: 'Lincoln Red Imps', ovrBoost: 4 },
      { name: 'St Josephs FC', ovrBoost: 3 },
      { name: 'FCB Magpies', ovrBoost: 2 },
      { name: 'Europa FC', ovrBoost: 1 },
      { name: 'Lions Gibraltar' },
      { name: 'Mons Calpe SC' },
      { name: 'Lynx FC', ovrBoost: -1 },
      { name: 'Glacis United', ovrBoost: -2 },
    ],
  },

  // =========================================================================
  // BLOCK 3 (FASCIA C): 3 Playable Nations (5 Divisions) + 11 CPU
  // =========================================================================
  {
    id: 'league-ireland-premier',
    name: 'LOI Premier Division',
    shortName: 'IE1',
    country: 'Ireland',
    tier: 1,
    simulationTier: 'PLAYABLE',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 3,
    relegatesToLeagueId: 'league-ireland-first',
    formatSummary: '10 clubs • Solar 2027 • Cork City & UCD Up • 36 MW (4x RR)',
    clubs: [
      { name: 'Shamrock Rovers', ovrBoost: 5 },
      { name: 'Bohemians', ovrBoost: 3 },
      { name: "St Patrick's Athletic", ovrBoost: 3 },
      { name: 'Shelbourne', ovrBoost: 2 },
      { name: 'Derry City', ovrBoost: 2 },
      { name: 'Dundalk' },
      { name: 'Waterford' },
      { name: 'Galway United', ovrBoost: -1 },
      { name: 'Cork City', ovrBoost: -1 },
      { name: 'UCD', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-ireland-first',
    name: 'LOI First Division',
    shortName: 'IE2',
    country: 'Ireland',
    tier: 2,
    simulationTier: 'PLAYABLE',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 1,
    relegationSpots: 0,
    continentalSpots: 0,
    promotesToLeagueId: 'league-ireland-premier',
    formatSummary: '10 clubs • Solar 2027 • 36 MW + 2nd–5th Play-Offs',
    clubs: [
      { name: 'Drogheda United', ovrBoost: 3 },
      { name: 'Sligo Rovers', ovrBoost: 3 },
      { name: 'Bray Wanderers', ovrBoost: 1 },
      { name: 'Wexford FC', ovrBoost: 1 },
      { name: 'Finn Harps' },
      { name: 'Cobh Ramblers' },
      { name: 'Limerick FC' },
      { name: 'Kerry FC', ovrBoost: -1 },
      { name: 'Longford Town', ovrBoost: -1 },
      { name: 'Athlone Town', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-nireland-premiership',
    name: 'NIFL Premiership',
    shortName: 'NIR1',
    country: 'Northern Ireland',
    tier: 1,
    simulationTier: 'PLAYABLE',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    relegatesToLeagueId: 'league-nireland-championship',
    formatSummary: '12 clubs • 33 MW + Top/Bottom 6 Split (38 MW)',
    clubs: [
      { name: 'Linfield', ovrBoost: 5 },
      { name: 'Coleraine', ovrBoost: 4 },
      { name: 'Larne', ovrBoost: 4 },
      { name: 'Glentoran', ovrBoost: 2 },
      { name: 'Cliftonville', ovrBoost: 2 },
      { name: 'Dungannon Swifts', ovrBoost: 1 },
      { name: 'Carrick Rangers' },
      { name: 'Ballymena United' },
      { name: 'Limavady United', ovrBoost: -1 },
      { name: 'Crusaders', ovrBoost: -1 },
      { name: 'Bangor', ovrBoost: -2 },
      { name: 'Portadown', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-nireland-championship',
    name: 'NIFL Championship',
    shortName: 'NIR2',
    country: 'Northern Ireland',
    tier: 2,
    simulationTier: 'PLAYABLE',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 1,
    relegationSpots: 1,
    continentalSpots: 0,
    promotesToLeagueId: 'league-nireland-premiership',
    formatSummary: '16 clubs • 30 MW + Promotion/Relegation Split',
    clubs: [
      { name: 'Glenavon', ovrBoost: 3 },
      { name: 'Annagh United', ovrBoost: 2 },
      { name: 'Newry City AFC', ovrBoost: 2 },
      { name: 'Institute FC', ovrBoost: 1 },
      { name: 'Loughgall FC', ovrBoost: 1 },
      { name: 'Ballinamallard United' },
      { name: 'Ards FC' },
      { name: 'Newington FC' },
      { name: "Queen's University Belfast AFC" },
      { name: 'Harland & Wolff Welders FC', ovrBoost: -1 },
      { name: 'Warrenpoint Town FC', ovrBoost: -1 },
      { name: 'Dundela FC', ovrBoost: -1 },
      { name: 'Rathfriland Rangers FC', ovrBoost: -2 },
      { name: 'Moyola Park AFC', ovrBoost: -2 },
      { name: 'Strabane Athletic FC', ovrBoost: -2 },
      { name: 'Armagh City FC', ovrBoost: -3 },
    ],
  },
  {
    id: 'league-san-marino',
    name: 'Campionato Sammarinese',
    shortName: 'SM1',
    country: 'San Marino',
    tier: 1,
    simulationTier: 'PLAYABLE',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 2,
    formatSummary: '16 clubs • Single National Division + Final Play-Offs',
    clubs: [
      { name: 'Tre Fiori FC', ovrBoost: 4 },
      { name: 'AC Virtus', ovrBoost: 4 },
      { name: 'La Fiorita 1967', ovrBoost: 3 },
      { name: 'SP Tre Penne', ovrBoost: 3 },
      { name: 'SS Folgore/Falciano', ovrBoost: 2 },
      { name: 'SS Cosmos', ovrBoost: 1 },
      { name: 'FC Domagnano', ovrBoost: 1 },
      { name: 'AC Juvenes/Dogana' },
      { name: 'SS Murata' },
      { name: 'SC Faetano' },
      { name: 'FC Fiorentino', ovrBoost: -1 },
      { name: 'SS San Giovanni', ovrBoost: -1 },
      { name: 'SP Cailungo', ovrBoost: -1 },
      { name: 'SS Pennarossa', ovrBoost: -2 },
      { name: 'AC Libertas', ovrBoost: -2 },
      { name: 'San Marino Academy U22', ovrBoost: -3 },
    ],
  },
  {
    id: 'league-iceland-besta',
    name: 'Besta deild karla',
    shortName: 'IS1',
    country: 'Iceland',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Solar League • Víkingur Reykjavík',
    clubs: [
      { name: 'Víkingur Reykjavík', ovrBoost: 5 },
      { name: 'Breiðablik', ovrBoost: 3 },
      { name: 'Valur', ovrBoost: 2 },
      { name: 'KR Reykjavík', ovrBoost: 1 },
      { name: 'Stjarnan' },
      { name: 'FH Hafnarfjörður' },
      { name: 'KA Akureyri', ovrBoost: -1 },
      { name: 'ÍA Akranes', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-moldova-super',
    name: 'Moldovan Super Liga',
    shortName: 'MD1',
    country: 'Moldova',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • Petrocub Hîncești',
    clubs: [
      { name: 'FC Petrocub Hîncești', ovrBoost: 4 },
      { name: 'FC Sheriff Tiraspol', ovrBoost: 4 },
      { name: 'FC Zimbru Chișinău', ovrBoost: 2 },
      { name: 'FC Milsami Orhei', ovrBoost: 1 },
      { name: 'CSF Bălți' },
      { name: 'Dacia Buiucani' },
      { name: 'FC Florești', ovrBoost: -1 },
      { name: 'Spartanii Sportul', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-kosovo-superliga',
    name: 'Superliga e Kosovës',
    shortName: 'XK1',
    country: 'Kosovo',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • FC Drita & Ballkani',
    clubs: [
      { name: 'FC Drita', ovrBoost: 4 },
      { name: 'FC Ballkani', ovrBoost: 3 },
      { name: 'KF Llapi', ovrBoost: 2 },
      { name: 'FC Prishtina', ovrBoost: 1 },
      { name: 'SC Gjilani' },
      { name: 'KF Malisheva' },
      { name: 'KF Dukagjini', ovrBoost: -1 },
      { name: 'KF Ferizaj', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-nmacedonia-1mfl',
    name: '1. MFL',
    shortName: 'MK1',
    country: 'North Macedonia',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • FK Vardar',
    clubs: [
      { name: 'FK Vardar', id: 'real-club-fk-vardar', ovrBoost: 4 },
      { name: 'KF Shkëndija', ovrBoost: 3 },
      { name: 'FC Struga', ovrBoost: 2 },
      { name: 'FK Sileks', ovrBoost: 1 },
      { name: 'KF Shkupi' },
      { name: 'FK Rabotnički' },
      { name: 'FK Pelister', ovrBoost: -1 },
      { name: 'GFK Tikveš', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-montenegro-1cfl',
    name: '1. CFL',
    shortName: 'ME1',
    country: 'Montenegro',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • FK Sutjeska & Budućnost',
    clubs: [
      { name: 'FK Sutjeska Nikšić', ovrBoost: 4 },
      { name: 'FK Budućnost Podgorica', ovrBoost: 4 },
      { name: 'FK Dečić', ovrBoost: 2 },
      { name: 'FK Mornar', ovrBoost: 1 },
      { name: 'OFK Petrovac' },
      { name: 'FK Arsenal Tivat' },
      { name: 'FK Bokelj', ovrBoost: -1 },
      { name: 'FK Jedinstvo', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-luxembourg-bgl',
    name: 'BGL Ligue',
    shortName: 'LU1',
    country: 'Luxembourg',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • FC Atert Bissen & Differdange',
    clubs: [
      { name: 'FC Atert Bissen', ovrBoost: 4 },
      { name: 'FC Differdange 03', ovrBoost: 3 },
      { name: 'F91 Dudelange', ovrBoost: 2 },
      { name: 'Swift Hesperange', ovrBoost: 1 },
      { name: 'Progrès Niederkorn' },
      { name: 'Racing FC Union' },
      { name: 'Jeunesse Esch', ovrBoost: -1 },
      { name: 'UNA Strassen', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-estonia-meistriliiga',
    name: 'Meistriliiga',
    shortName: 'EE1',
    country: 'Estonia',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 1,
    continentalSpots: 2,
    formatSummary: 'CPU Solar League • FC Flora & FCI Levadia',
    clubs: [
      { name: 'FC Flora Tallinn', ovrBoost: 4 },
      { name: 'FCI Levadia Tallinn', ovrBoost: 4 },
      { name: 'Paide Linnameeskond', ovrBoost: 2 },
      { name: 'Nõmme Kalju', ovrBoost: 1 },
      { name: 'JK Narva Trans' },
      { name: 'JK Tammeka' },
      { name: 'FC Kuressaare', ovrBoost: -1 },
      { name: 'Pärnu JK Vaprus', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-belarus-premier',
    name: 'Vysheyshaya Liga',
    shortName: 'BY1',
    country: 'Belarus',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Solar League • ML Vitebsk & Dinamo Minsk',
    clubs: [
      { name: 'ML Vitebsk', ovrBoost: 4 },
      { name: 'FC Dinamo Minsk', ovrBoost: 4 },
      { name: 'FC Torpedo-BelAZ', ovrBoost: 2 },
      { name: 'FC Neman Grodno', ovrBoost: 2 },
      { name: 'FC Dinamo Brest', ovrBoost: 1 },
      { name: 'BATE Borisov' },
      { name: 'FC Gomel', ovrBoost: -1 },
      { name: 'FC Slavia Mozyr', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-wales-cymru-premier',
    name: 'Cymru Premier',
    shortName: 'WA1',
    country: 'Wales',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • The New Saints',
    clubs: [
      { name: 'The New Saints', ovrBoost: 5 },
      { name: 'Connahs Quay Nomads', ovrBoost: 2 },
      { name: 'Penybont FC', ovrBoost: 2 },
      { name: 'Bala Town', ovrBoost: 1 },
      { name: 'Cardiff Met University' },
      { name: 'Caernarfon Town' },
      { name: 'Newtown AFC', ovrBoost: -1 },
      { name: 'Haverfordwest County', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-faroe-betri',
    name: 'Betri deildin',
    shortName: 'FO1',
    country: 'Faroe Islands',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'SOLAR',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Solar League • KÍ Klaksvík & NSÍ Runavík',
    clubs: [
      { name: 'KÍ Klaksvík', ovrBoost: 5 },
      { name: 'NSÍ Runavík', ovrBoost: 4 },
      { name: 'Víkingur Gøta', ovrBoost: 3 },
      { name: 'HB Tórshavn', ovrBoost: 2 },
      { name: 'B36 Tórshavn', ovrBoost: 1 },
      { name: 'EB/Streymur' },
      { name: '07 Vestur', ovrBoost: -1 },
      { name: 'TB Tvøroyri', ovrBoost: -2 },
    ],
  },
  {
    id: 'league-malta-premier',
    name: 'Maltese Premier League',
    shortName: 'MT1',
    country: 'Malta',
    tier: 1,
    simulationTier: 'CPU_BACKGROUND',
    calendarType: 'AUTUMN_SPRING',
    uefaBlock: 'BLOCK_3_C',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 2,
    formatSummary: 'CPU Background League • Floriana FC & Hamrun Spartans',
    clubs: [
      { name: 'Floriana FC', ovrBoost: 4 },
      { name: 'Hamrun Spartans', ovrBoost: 4 },
      { name: 'Sliema Wanderers', ovrBoost: 2 },
      { name: 'Birkirkara FC', ovrBoost: 1 },
      { name: 'Hibernians FC' },
      { name: 'Marsaxlokk FC' },
      { name: 'Valletta FC', ovrBoost: -1 },
      { name: 'Mosta FC', ovrBoost: -2 },
    ],
  },
];

const FIRST_NAMES_BY_POOL: string[][] = [
  ['Lukas', 'Jakub', 'Tomas', 'Martin', 'Ondrej', 'Jan', 'Petr', 'Filip', 'Marek', 'David'],
  ['Mikkel', 'Kasper', 'Anders', 'Jonas', 'Sander', 'Henrik', 'Tobias', 'Mads', 'Emil', 'Nikolaj'],
  ['Kacper', 'Piotr', 'Mateusz', 'Bartosz', 'Szymon', 'Michal', 'Jakub', 'Dawid', 'Kamil', 'Patryk'],
  ['Liam', 'Sean', 'Conor', 'Cian', 'Ronan', 'Callum', 'Eoin', 'Darragh', 'Oisin', 'Ryan'],
  ['Marco', 'Lorenzo', 'Matteo', 'Luca', 'Federico', 'Andrea', 'Simone', 'Davide', 'Nicola', 'Gabriele'],
  ['Nikola', 'Marko', 'Stefan', 'Ivan', 'Luka', 'Aleksandar', 'Filip', 'Milos', 'Petar', 'Dusan'],
];

const LAST_NAMES_BY_POOL: string[][] = [
  ['Novak', 'Svoboda', 'Dvorak', 'Prochazka', 'Kral', 'Kucera', 'Vesely', 'Horak', 'Benes', 'Mares'],
  ['Jensen', 'Nielsen', 'Hansen', 'Pedersen', 'Andersen', 'Larsen', 'Sorensen', 'Madsen', 'Bakke', 'Solberg'],
  ['Kowalski', 'Nowak', 'Wisniewski', 'Wojcik', 'Kaminski', 'Zielinski', 'Szymanski', 'Lewandowski', 'Kozlowski', 'Mazur'],
  ['Murphy', 'Kelly', 'Byrne', 'Ryan', 'OBrien', 'Walsh', 'Doyle', 'McCarthy', 'Gallagher', 'Kennedy'],
  ['Conti', 'Mancini', 'Moretti', 'Barbieri', 'Rinaldi', 'Galli', 'Serra', 'Lombardi', 'De Luca', 'Ferretti'],
  ['Petrovic', 'Jovanovic', 'Markovic', 'Kovacevic', 'Horvat', 'Babic', 'Nikolic', 'Stojanovic', 'Popovic', 'Novakovic'],
];

const COLOR_PALETTES: [string, string][] = [
  ['#b91c1c', '#ffffff'],
  ['#1d4ed8', '#ffffff'],
  ['#15803d', '#ffffff'],
  ['#facc15', '#111827'],
  ['#0f172a', '#e2e8f0'],
  ['#7c2d12', '#fef3c7'],
  ['#0369a1', '#f8fafc'],
  ['#6d28d9', '#f5f3ff'],
];

const SQUAD_POSITIONS_20: Position[] = [
  'GK', 'GK',
  'CB', 'CB', 'CB', 'LB', 'RB', 'LB', 'CB',
  'CDM', 'CM', 'CM', 'CAM', 'LM', 'RM',
  'LW', 'RW', 'ST', 'ST', 'ST',
];

const SQUAD_POSITIONS_16: Position[] = [
  'GK', 'GK',
  'CB', 'CB', 'CB', 'LB', 'RB',
  'CDM', 'CM', 'CM', 'CAM', 'RM',
  'LW', 'RW', 'ST', 'ST',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const SECONDARY_POSITION_POOLS: Record<Position, Position[]> = {
  GK: [],
  CB: ['CDM', 'RB', 'LB'],
  LB: ['LWB', 'LM', 'CB', 'RB'],
  RB: ['RWB', 'RM', 'CB', 'LB'],
  LWB: ['LB', 'LM', 'LW'],
  RWB: ['RB', 'RM', 'RW'],
  CDM: ['CM', 'CB'],
  CM: ['CDM', 'CAM', 'RM', 'LM'],
  CAM: ['CM', 'LW', 'RW', 'ST'],
  LM: ['LW', 'CM', 'LB'],
  RM: ['RW', 'CM', 'RB'],
  LW: ['RW', 'LM', 'CAM', 'ST'],
  RW: ['LW', 'RM', 'CAM', 'ST'],
  ST: ['LW', 'RW', 'CAM'],
};

type AttrKey = keyof Player['attributes'] | 'ovr';

const PLAYSTYLE_CANDIDATES_BY_GROUP: Record<
  'GK' | 'CB' | 'FB' | 'CDM' | 'CM_CAM' | 'WIDE' | 'ST',
  Array<{ id: PlayStyleId; attr: AttrKey }>
> = {
  GK: [
    { id: 'deflector', attr: 'ovr' },
    { id: 'far-reach', attr: 'ovr' },
    { id: 'footwork', attr: 'ovr' },
    { id: 'cross-claimer', attr: 'ovr' },
    { id: 'rush-out', attr: 'ovr' },
    { id: 'far-throw', attr: 'ovr' },
  ],
  CB: [
    { id: 'intercept', attr: 'defending' },
    { id: 'anticipate', attr: 'defending' },
    { id: 'bruiser', attr: 'physical' },
    { id: 'aerial-fortress', attr: 'physical' },
    { id: 'block', attr: 'defending' },
    { id: 'slide-tackle', attr: 'defending' },
    { id: 'long-ball-pass', attr: 'passing' },
  ],
  FB: [
    { id: 'jockey', attr: 'defending' },
    { id: 'rapid', attr: 'pace' },
    { id: 'whipped-pass', attr: 'passing' },
    { id: 'relentless', attr: 'physical' },
    { id: 'quick-step', attr: 'pace' },
    { id: 'intercept', attr: 'defending' },
  ],
  CDM: [
    { id: 'intercept', attr: 'defending' },
    { id: 'anticipate', attr: 'defending' },
    { id: 'pinged-pass', attr: 'passing' },
    { id: 'press-proven', attr: 'dribbling' },
    { id: 'relentless', attr: 'physical' },
    { id: 'tiki-taka', attr: 'passing' },
  ],
  CM_CAM: [
    { id: 'incisive-pass', attr: 'passing' },
    { id: 'tiki-taka', attr: 'passing' },
    { id: 'technical', attr: 'dribbling' },
    { id: 'first-touch', attr: 'dribbling' },
    { id: 'finesse-shot', attr: 'shooting' },
    { id: 'dead-ball', attr: 'passing' },
    { id: 'inventive-pass', attr: 'passing' },
  ],
  WIDE: [
    { id: 'rapid', attr: 'pace' },
    { id: 'quick-step', attr: 'pace' },
    { id: 'flair', attr: 'dribbling' },
    { id: 'technical', attr: 'dribbling' },
    { id: 'whipped-pass', attr: 'passing' },
    { id: 'finesse-shot', attr: 'shooting' },
    { id: 'trivela', attr: 'shooting' },
  ],
  ST: [
    { id: 'low-driven', attr: 'shooting' },
    { id: 'finesse-shot', attr: 'shooting' },
    { id: 'power-shot', attr: 'shooting' },
    { id: 'power-header', attr: 'physical' },
    { id: 'quick-step', attr: 'pace' },
    { id: 'acrobatic', attr: 'shooting' },
    { id: 'chip-shot', attr: 'shooting' },
  ],
};

function deriveSecondaryPositions(
  primaryPosition: Position,
  rng: ReturnType<typeof createRng>
): Position[] {
  const pool = SECONDARY_POSITION_POOLS[primaryPosition] ?? [];
  if (pool.length === 0) return [];
  const count = Math.min(pool.length, rng.nextFloat() < 0.45 ? 1 : 2);
  const picked: Position[] = [];
  const startIdx = rng.nextInt(0, pool.length - 1);
  for (let i = 0; i < count; i++) {
    const candidate = pool[(startIdx + i) % pool.length];
    if (candidate !== primaryPosition && !picked.includes(candidate)) {
      picked.push(candidate);
    }
  }
  return picked.slice(0, 6);
}

function getPlayStylePoolKey(pos: Position): keyof typeof PLAYSTYLE_CANDIDATES_BY_GROUP {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB') return 'CB';
  if (pos === 'LB' || pos === 'RB' || pos === 'LWB' || pos === 'RWB') return 'FB';
  if (pos === 'CDM') return 'CDM';
  if (pos === 'CM' || pos === 'CAM') return 'CM_CAM';
  if (pos === 'LM' || pos === 'RM' || pos === 'LW' || pos === 'RW') return 'WIDE';
  return 'ST';
}

function deriveDatapackPlayStyles(
  pos: Position,
  baselineOvr: number,
  attrs: Player['attributes'],
  rng: ReturnType<typeof createRng>
): PlayerPlayStyle[] {
  if (baselineOvr < 58) return [];

  const maxCount =
    baselineOvr >= 75 ? 3 : baselineOvr >= 67 ? 2 : 1;
  const pool = PLAYSTYLE_CANDIDATES_BY_GROUP[getPlayStylePoolKey(pos)];
  const offset = rng.nextInt(0, pool.length - 1);
  const result: PlayerPlayStyle[] = [];
  let hasPlus = false;

  for (let i = 0; i < pool.length && result.length < maxCount; i++) {
    const cand = pool[(offset + i) % pool.length];
    if (!(cand.id in PLAYSTYLES_CATALOG)) continue;
    const req = getDatapackPlaystyleRequirement(cand.id);
    const stat = cand.attr === 'ovr' ? baselineOvr : attrs[cand.attr];
    const baseThreshold = Math.max(58, req - 10);
    if (stat < baseThreshold) continue;

    let level: 'Base' | 'Plus' = 'Base';
    if (!hasPlus && baselineOvr >= 76 && stat >= req) {
      level = 'Plus';
      hasPlus = true;
    }
    result.push({ id: cand.id, level });
  }

  return result;
}

function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function computeBaseLeaguePrestige(country: string, tier: 1 | 2): number {
  const coeff = UEFA_COUNTRY_QUOTAS[country]?.coefficient2027 ?? 12;
  // Parametric calibration from UEFA 2026/27–2027/28 coefficient (48.5 -> 74, 34 -> 69, 10 -> 58, 2 -> 50)
  const tier1 = Math.round(clamp(50 + Math.sqrt(coeff) * 3.35, 50, 76));
  return tier === 1 ? tier1 : Math.max(46, tier1 - 9);
}

function getNamePoolIndex(country: string): number {
  switch (country) {
    case 'Czechia':
    case 'Slovakia':
      return 0;
    case 'Denmark':
    case 'Norway':
    case 'Iceland':
    case 'Finland':
    case 'Faroe Islands':
    case 'Austria':
      return 1;
    case 'Poland':
    case 'Ukraine':
    case 'Latvia':
    case 'Lithuania':
    case 'Estonia':
    case 'Belarus':
      return 2;
    case 'Ireland':
    case 'Northern Ireland':
    case 'Wales':
      return 3;
    case 'San Marino':
    case 'Malta':
    case 'Andorra':
    case 'Cyprus':
      return 4;
    default:
      return 5;
  }
}

export function buildUefaExpansionEntities(
  seed: number,
  excludedLegacyPlayerIds?: ReadonlySet<number>,
  excludedCorePlayerKeys?: ReadonlySet<string>
): {
  leagues: League[];
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  clubsByLeague: Map<string, string[]>;
} {
  const rng = createRng(seed + 88101);
  const leagues: League[] = [];
  const clubs: Record<string, Club> = {};
  const players: Record<string, Player> = {};
  const clubsByLeague = new Map<string, string[]>();
  const usedLegacyIds = new Set<number>(excludedLegacyPlayerIds ?? []);
  const usedProceduralMgrs = new Set<string>();

  for (const spec of EXPANSION_LEAGUES) {
    const leaguePrestige = computeBaseLeaguePrestige(spec.country, spec.tier);
    const leagueClubIds: string[] = [];
    const poolIdx = getNamePoolIndex(spec.country);
    const firstPool = FIRST_NAMES_BY_POOL[poolIdx];
    const lastPool = LAST_NAMES_BY_POOL[poolIdx];

    spec.clubs.forEach((cSeed, cIdx) => {
      const clubId = cSeed.id ?? `exp-club-${spec.shortName.toLowerCase()}-${slugify(cSeed.name)}`;
      const clubRng = createRng(hashClubSeed(seed, spec.id, clubId));
      const hydrated = findHydratedLegacyClub(cSeed.name, spec.country, Boolean(cSeed.nonPromotable));
      const clubPrestige = hydrated
        ? clamp(hydrated.overallRating + (cSeed.ovrBoost ?? 0), 46, 84)
        : clamp(leaguePrestige + (cSeed.ovrBoost ?? 0) - Math.floor(cIdx * 0.25), 44, 82);
      const [fallbackPrimary, fallbackSecondary] = COLOR_PALETTES[(cIdx + spec.name.length) % COLOR_PALETTES.length];
      const primaryColor = hydrated?.primaryColor ?? fallbackPrimary;
      const secondaryColor = hydrated?.secondaryColor ?? fallbackSecondary;
      const shortName = cSeed.name
        .replace(/[^A-Za-z0-9\s]/g, '')
        .split(/\s+/)
        .filter((w) => w.length > 1)
        .slice(0, 2)
        .map((w) => w.slice(0, 2).toUpperCase())
        .join('')
        .slice(0, 3) || spec.shortName;

      const squadTemplate =
        spec.simulationTier === 'PLAYABLE' ? SQUAD_POSITIONS_20 : SQUAD_POSITIONS_16;

      const filteredHydrated = hydrated
        ? hydrated.players.filter((hp) => {
            if (usedLegacyIds.has(hp.legacyPlayerId)) return false;
            const key = `${normExpansionClubKey(hp.firstName)}::${normExpansionClubKey(hp.lastName)}::${hp.primaryPosition}`;
            if (excludedCorePlayerKeys?.has(key)) return false;
            return true;
          })
        : [];

      const cappedHydrated = (() => {
        if (filteredHydrated.length <= 30) return filteredHydrated;
        const gks = filteredHydrated
          .filter((hp) => hp.primaryPosition === 'GK')
          .sort((a, b) => b.baselineOvr - a.baselineOvr);
        const out = filteredHydrated
          .filter((hp) => hp.primaryPosition !== 'GK')
          .sort((a, b) => b.baselineOvr - a.baselineOvr);
        return [...gks.slice(0, 3), ...out].slice(0, 30);
      })();

      const makeProceduralPlayer = (pos: Position, pIdx: number, isStarter: boolean): Player => {
        let fn = firstPool[clubRng.nextInt(0, firstPool.length - 1)];
        let ln = lastPool[clubRng.nextInt(0, lastPool.length - 1)];
        for (let attempt = 0; attempt < 12; attempt++) {
          const sameMono = normExpansionClubKey(fn) === normExpansionClubKey(ln);
          const collidesCore = excludedCorePlayerKeys?.has(
            `${normExpansionClubKey(fn)}::${normExpansionClubKey(ln)}::${pos}`
          );
          if (!sameMono && !collidesCore) break;
          fn = firstPool[clubRng.nextInt(0, firstPool.length - 1)];
          ln = lastPool[clubRng.nextInt(0, lastPool.length - 1)];
        }
        const age = clubRng.nextInt(18, 34);
        const baseOvr = clamp(
          Math.round(clubPrestige - (isStarter ? 0 : 4) + clubRng.nextInt(-2, 3)),
          44,
          82
        );
        const rawPot = clamp(
          baseOvr + (age <= 22 ? clubRng.nextInt(4, 11) : clubRng.nextInt(0, 3)),
          baseOvr,
          88
        );
        const potential =
          age >= 30 ? baseOvr : age === 29 ? Math.min(rawPot, baseOvr + 1) : age >= 26 ? Math.min(rawPot, baseOvr + 2) : rawPot;
        const posGroup = getPositionGroup(pos);
        const groupRoles = ROLE_OPTIONS_BY_GROUP[posGroup];
        const preferredRoles = groupRoles.slice(0, Math.min(3, groupRoles.length)).map((role, rIdx) => ({
          role,
          affinity: (rIdx === 0 && baseOvr >= 72 ? 'Role++' : rIdx <= 1 ? 'Role+' : 'Familiar') as
            | 'Familiar'
            | 'Role+'
            | 'Role++',
        }));

        const statBase = (delta: number) => clamp(baseOvr + delta + clubRng.nextInt(-3, 4), 35, 92);
        const attributes = {
          pace: statBase(pos === 'LW' || pos === 'RW' ? 6 : pos === 'GK' ? -22 : 1),
          shooting: statBase(pos === 'ST' ? 5 : pos === 'CB' || pos === 'GK' ? -20 : -2),
          passing: statBase(pos === 'CM' || pos === 'CAM' ? 5 : pos === 'GK' ? -15 : 0),
          dribbling: statBase(pos === 'CAM' || pos === 'LW' || pos === 'RW' ? 5 : pos === 'GK' ? -22 : 0),
          defending: statBase(pos === 'CB' || pos === 'CDM' || pos === 'LB' || pos === 'RB' ? 6 : pos === 'ST' ? -28 : -8),
          physical: statBase(pos === 'CB' || pos === 'ST' ? 4 : -1),
        };

        const pid = `exp-pl-${clubId}-${pIdx + 1}`;
        const wageWeekly = Math.max(900, Math.round(Math.pow(Math.max(40, baseOvr - 35), 2.1) * 18));
        const p: Player = {
          id: pid,
          firstName: fn,
          lastName: ln,
          age,
          nationality: pIdx % 5 === 4 ? 'Croatia' : spec.country,
          heightCm: pos === 'GK' ? 189 : pos === 'CB' ? 186 : 178,
          weightKg: pos === 'GK' ? 84 : 75,
          preferredFoot: pIdx % 4 === 1 ? 'Left' : 'Right',
          weakFoot: (pIdx % 3 === 0 ? 4 : 3) as 1 | 2 | 3 | 4 | 5,
          skillMoves: (pos === 'GK' ? 1 : pos === 'ST' || pos === 'CAM' ? 3 : 2) as 1 | 2 | 3 | 4 | 5,
          bodyType: 'Average',
          accelerate: clubRng.pick<AcceleRATE>(['Controlled', 'Explosive', 'Lengthy']),
          baselineOvr: baseOvr,
          dynamicOvrMod: 0,
          potential,
          growthProfile: clubRng.pick<GrowthProfile>([
            'Default',
            'Consistent Performer',
            'Explosive Start',
            'Late Bloomer',
          ]),
          growthProgress: 0,
          recentRatings: [],
          recentMinutes: [],
          primaryPosition: pos,
          secondaryPositions: deriveSecondaryPositions(pos, clubRng),
          preferredRoles,
          attributes,
          igs:
            attributes.pace +
            attributes.shooting +
            attributes.passing +
            attributes.dribbling +
            attributes.defending +
            attributes.physical,
          playStyles: deriveDatapackPlayStyles(pos, baseOvr, attributes, clubRng),
          personality: clubRng.pick<Personality>([
            'Team Player',
            'Individual',
            'Ultimate Professional',
            'Normal',
          ]),
          temper: clubRng.pick<Temper>(['Calm', 'Normal', 'Hot Temper']),
          morale: 72,
          fitness: 96,
          sharpness: 80,
          injuredWeeks: 0,
          yellowCardsSeason: 0,
          suspendedMatches: 0,
          clubId,
          wageWeekly,
          contractYearsLeft: clubRng.nextInt(1, 4),
          releaseClause: null,
          squadRolePromised: (isStarter ? 'Important' : 'Rotation') as SquadRolePromised,
          xtv: 0,
          birthDay: clubRng.nextInt(1, 28),
          birthMonth: clubRng.nextInt(1, 12),
          spawnType: 'REAL',
          originPlayerId: null,
          formEma: 6.7,
          isHomegrown: pIdx < 4 || pIdx % 3 === 0,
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
        p.xtv = calculateXTV(p, clubPrestige);
        players[pid] = p;
        return p;
      };

      const clubPlayers: Player[] =
        cappedHydrated.length >= 15
          ? cappedHydrated.map((hp, pIdx) => {
              usedLegacyIds.add(hp.legacyPlayerId);
              const pos = hp.primaryPosition;
              const baseOvr = hp.baselineOvr;
              const rawPot = Math.max(baseOvr, hp.potential);
              const potential =
                hp.age >= 30
                  ? baseOvr
                  : hp.age === 29
                    ? Math.min(rawPot, baseOvr + 1)
                    : hp.age >= 26
                      ? Math.min(rawPot, baseOvr + 2)
                      : rawPot;
              const cleanFirst =
                hp.firstName &&
                hp.lastName &&
                normExpansionClubKey(hp.firstName) === normExpansionClubKey(hp.lastName)
                  ? ''
                  : hp.firstName;
              const posGroup = getPositionGroup(pos);
              const groupRoles = ROLE_OPTIONS_BY_GROUP[posGroup];
              const preferredRoles = groupRoles
                .slice(0, Math.min(3, groupRoles.length))
                .map((role, rIdx) => ({
                  role,
                  affinity: (rIdx === 0 && baseOvr >= 70 ? 'Role++' : rIdx <= 1 ? 'Role+' : 'Familiar') as
                    | 'Familiar'
                    | 'Role+'
                    | 'Role++',
                }));
              const pid = `exp-pl-${clubId}-${hp.legacyPlayerId}`;
              const wageWeekly = Math.max(900, Math.round(Math.pow(Math.max(40, baseOvr - 35), 2.1) * 18));
              const p: Player = {
                id: pid,
                firstName: cleanFirst,
                lastName: hp.lastName,
                age: hp.age,
                nationality: hp.nationality || spec.country,
                heightCm: hp.heightCm,
                weightKg: hp.weightKg,
                preferredFoot: hp.preferredFoot,
                weakFoot: clamp(hp.weakFoot, 1, 5) as 1 | 2 | 3 | 4 | 5,
                skillMoves: clamp(hp.skillMoves, 1, 5) as 1 | 2 | 3 | 4 | 5,
                bodyType: 'Average',
                accelerate: clubRng.pick<AcceleRATE>(['Controlled', 'Explosive', 'Lengthy']),
                baselineOvr: baseOvr,
                dynamicOvrMod: 0,
                potential,
                growthProfile: clubRng.pick<GrowthProfile>([
                  'Default',
                  'Consistent Performer',
                  'Explosive Start',
                  'Late Bloomer',
                ]),
                growthProgress: 0,
                recentRatings: [],
                recentMinutes: [],
                primaryPosition: pos,
                secondaryPositions:
                  hp.secondaryPositions.length > 0
                    ? hp.secondaryPositions.filter((sp) => sp !== pos).slice(0, 6)
                    : deriveSecondaryPositions(pos, clubRng),
                preferredRoles,
                attributes: hp.attributes,
                igs:
                  hp.attributes.pace +
                  hp.attributes.shooting +
                  hp.attributes.passing +
                  hp.attributes.dribbling +
                  hp.attributes.defending +
                  hp.attributes.physical,
                playStyles: deriveDatapackPlayStyles(pos, baseOvr, hp.attributes, clubRng),
                personality: clubRng.pick<Personality>([
                  'Team Player',
                  'Individual',
                  'Ultimate Professional',
                  'Normal',
                ]),
                temper: clubRng.pick<Temper>(['Calm', 'Normal', 'Hot Temper']),
                morale: 74,
                fitness: 96,
                sharpness: 82,
                injuredWeeks: 0,
                yellowCardsSeason: 0,
                suspendedMatches: 0,
                clubId,
                wageWeekly,
                contractYearsLeft: hp.contractYearsLeft,
                releaseClause: null,
                squadRolePromised: (pIdx < 11 ? 'Important' : 'Rotation') as SquadRolePromised,
                xtv: 0,
                birthDay: clubRng.nextInt(1, 28),
                birthMonth: clubRng.nextInt(1, 12),
                spawnType: 'REAL',
                originPlayerId: null,
                formEma: 6.7,
                isHomegrown: pIdx < 4 || pIdx % 3 === 0,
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
              p.xtv = calculateXTV(p, clubPrestige);
              players[pid] = p;
              return p;
            })
          : squadTemplate.map((pos, pIdx) => makeProceduralPlayer(pos, pIdx, pIdx < 11));

      if (cappedHydrated.length >= 15) {
        let gkCount = clubPlayers.filter((p) => p.primaryPosition === 'GK').length;
        let fillIdx = clubPlayers.length;
        while (gkCount < 2) {
          clubPlayers.push(makeProceduralPlayer('GK', fillIdx++, false));
          gkCount += 1;
        }
        while (clubPlayers.length < 16) {
          const pos = squadTemplate[fillIdx % squadTemplate.length];
          clubPlayers.push(makeProceduralPlayer(pos === 'GK' ? 'CM' : pos, fillIdx++, false));
        }
      }

      const preset = findFormationPreset('4-3-3 Holding');
      const tactics = autoPickBestLineup(clubPlayers, {
        formationName: preset.name,
        mentality: 'Balanced',
        defensiveLine: 'Balanced',
        pressing: 'Balanced',
        tempo: 'Balanced',
        width: 'Balanced',
        competitionPriority: 'Balanced',
        buildUpStyle: 'BALANCED',
        defensiveApproach: 'BALANCED',
        slots: preset.slots.map((s) => ({ ...s, playerId: null })),
        benchPlayerIds: [],
      });

      let proceduralMgrName = `${firstPool[clubRng.nextInt(0, firstPool.length - 1)]} ${lastPool[clubRng.nextInt(0, lastPool.length - 1)]}`;
      for (let attempt = 0; attempt < 8 && usedProceduralMgrs.has(proceduralMgrName); attempt++) {
        proceduralMgrName = `${firstPool[clubRng.nextInt(0, firstPool.length - 1)]} ${lastPool[clubRng.nextInt(0, lastPool.length - 1)]}`;
      }
      usedProceduralMgrs.add(proceduralMgrName);
      const manager: ClubManager = {
        name: hydrated?.manager?.name ?? proceduralMgrName,
        nationality: hydrated?.manager?.nationality && hydrated.manager.nationality !== 'Unknown'
          ? hydrated.manager.nationality
          : spec.country,
        tacticalStyle: rng.pick(['Balanced', 'Possession', 'Counter-Attack', 'Gegenpress']),
        preferredFormation: '4-3-3 Holding',
        age: rng.nextInt(38, 60),
      };

      const weeklyTv = Math.round(Math.pow(clubPrestige / 25, 2.2) * 18_000);
      const balance = Math.round(clubPrestige * 95_000);
      const transferBudget = Math.round(balance * 0.45);
      const club: Club = {
        id: clubId,
        name: cSeed.name,
        shortName,
        leagueId: spec.id,
        primaryColor,
        secondaryColor,
        stadiumName:
          hydrated?.stadiumName?.replace(/^_+/, '').trim() || `${cSeed.name} Arena`,
        prestige: clubPrestige,
        manager,
        rivalClubIds: [],
        nonPromotable: cSeed.nonPromotable,
        boardObjective:
          cIdx === 0 && spec.tier === 1
            ? 'Win Title'
            : cIdx <= 3 && spec.tier === 1
              ? 'Continental Qualification'
              : spec.tier === 2 && cIdx <= 3
                ? 'Promotion Push'
                : 'Top Half',
        tactics,
        activeSchemeId: 'scheme-starters',
        infrastructure: {
          trainingLevel: clamp(Math.round(clubPrestige / 14), 2, 7),
          youthLevel: clamp(Math.round(clubPrestige / 15), 2, 7),
          scoutingLevel: clamp(Math.round(clubPrestige / 15), 2, 7),
          stadiumLevel: clamp(Math.round(clubPrestige / 14), 2, 7),
          stadiumCapacity: clamp(Math.round(clubPrestige * 260), 2500, 32000),
          juniorCoachingLevel: clamp(Math.round(clubPrestige / 15), 2, 7),
          youthRecruitmentLevel: clamp(Math.round(clubPrestige / 15), 2, 7),
        },
        finances: {
          balance,
          transferBudget,
          wageBudgetWeekly: Math.max(35_000, clubPlayers.reduce((s, p) => s + p.wageWeekly, 0) + 15_000),
          ticketPrice: clamp(Math.round(clubPrestige * 0.45), 14, 48),
          weeklySponsorIncome: 0,
          weeklyTvIncome: weeklyTv,
          seasonGateTotal: 0,
          seasonSponsorTotal: 0,
          seasonTvTotal: 0,
          seasonWagesTotal: 0,
          seasonTransferNet: 0,
          ledger: [],
        },
        trust: { fans: 72, dressingRoom: 75, board: 74 },
      };
      club.savedSchemes = createDefaultSavedSchemes(club, clubPlayers);
      const sponsors = generateInitialSponsors(club, leaguePrestige, rng.nextFloat);
      club.sponsors = sponsors;
      club.finances.weeklySponsorIncome = computeWeeklySponsorIncomeFromContracts(
        sponsors,
        spec.country
      );

      clubs[clubId] = club;
      leagueClubIds.push(clubId);
    });

    clubsByLeague.set(spec.id, leagueClubIds);
    leagues.push({
      id: spec.id,
      name: spec.name,
      shortName: spec.shortName,
      country: spec.country,
      tier: spec.tier,
      prestige: leaguePrestige,
      promotionSpots: spec.promotionSpots,
      relegationSpots: spec.relegationSpots,
      continentalSpots: spec.continentalSpots,
      promotesToLeagueId: spec.promotesToLeagueId,
      relegatesToLeagueId: spec.relegatesToLeagueId,
      simulationTier: spec.simulationTier,
      calendarType: spec.calendarType,
      uefaBlock: spec.uefaBlock,
      formatSummary: spec.formatSummary,
      standings: leagueClubIds.map((clubId) => ({
        clubId,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        points: 0,
        form: [],
      })),
    });
  }

  return { leagues, clubs, players, clubsByLeague };
}
