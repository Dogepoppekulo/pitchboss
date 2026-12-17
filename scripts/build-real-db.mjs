import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import zlib from 'node:zlib';

const EA_FILTERS_URL = 'https://drop-api.ea.com/rating/ea-sports-fc/filters?locale=en';
const EA_PLAYERS_BASE = 'https://drop-api.ea.com/rating/ea-sports-fc';
const EAFC26_CSV_URL =
  'https://raw.githubusercontent.com/ismailoksuz/EAFC26-DataHub/main/data/players.csv';
const TM_TEAM_DETAILS_URL =
  'https://raw.githubusercontent.com/salimt/football-datasets/main/datalake/transfermarkt/team_details/team_details.csv';
const TM_TEAM_COMP_SEASONS_URL =
  'https://raw.githubusercontent.com/salimt/football-datasets/main/datalake/transfermarkt/team_competitions_seasons/team_competitions_seasons.csv';
const TM_PLAYER_PROFILES_URL =
  'https://raw.githubusercontent.com/salimt/football-datasets/main/datalake/transfermarkt/player_profiles/player_profiles.csv';
const TM_PLAYER_MV_URL =
  'https://raw.githubusercontent.com/salimt/football-datasets/main/datalake/transfermarkt/player_latest_market_value/player_latest_market_value.csv';

const TARGET_LEAGUES = [
  // ITALY (Tier 1, 2, 3A/3B/3C)
  {
    id: 'league-serie-a',
    name: 'Serie A',
    shortName: 'IT1',
    country: 'Italy',
    tier: 1,
    prestige: 88,
    eaLeagueId: 31,
    tmCompId: 'IT1',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/it1.png',
    promotionSpots: 0,
    relegationSpots: 3,
    continentalSpots: 4,
    relegatesToLeagueId: 'league-serie-b',
    wikiPage: '2026–27_Serie_A',
    wikiFallback: '2025–26_Serie_A',
  },
  {
    id: 'league-serie-b',
    name: 'Serie B',
    shortName: 'IT2',
    country: 'Italy',
    tier: 2,
    prestige: 69,
    eaLeagueId: 32,
    tmCompId: 'IT2',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/it2.png',
    promotionSpots: 3,
    relegationSpots: 3,
    continentalSpots: 0,
    promotesToLeagueId: 'league-serie-a',
    relegatesToLeagueId: 'league-serie-c-a',
    wikiPage: '2026–27_Serie_B',
    wikiFallback: '2025–26_Serie_B',
  },
  {
    id: 'league-serie-c-a',
    name: 'Serie C - Girone A',
    shortName: 'IT3A',
    country: 'Italy',
    tier: 3,
    prestige: 58,
    eaLeagueId: null,
    tmCompId: 'IT3A',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/it3a.png',
    promotionSpots: 1,
    relegationSpots: 0,
    continentalSpots: 0,
    promotesToLeagueId: 'league-serie-b',
    wikiPage: '2026–27_Serie_C',
    wikiFallback: '2025–26_Serie_C',
  },
  {
    id: 'league-serie-c-b',
    name: 'Serie C - Girone B',
    shortName: 'IT3B',
    country: 'Italy',
    tier: 3,
    prestige: 58,
    eaLeagueId: null,
    tmCompId: 'IT3B',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/it3b.png',
    promotionSpots: 1,
    relegationSpots: 0,
    continentalSpots: 0,
    promotesToLeagueId: 'league-serie-b',
    wikiPage: '2026–27_Serie_C',
    wikiFallback: '2025–26_Serie_C',
  },
  {
    id: 'league-serie-c-c',
    name: 'Serie C - Girone C',
    shortName: 'IT3C',
    country: 'Italy',
    tier: 3,
    prestige: 58,
    eaLeagueId: null,
    tmCompId: 'IT3C',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/it3c.png',
    promotionSpots: 1,
    relegationSpots: 0,
    continentalSpots: 0,
    promotesToLeagueId: 'league-serie-b',
    wikiPage: '2026–27_Serie_C',
    wikiFallback: '2025–26_Serie_C',
  },

  // ENGLAND (Tier 1, 2, 3)
  {
    id: 'league-premier-league',
    name: 'Premier League',
    shortName: 'GB1',
    country: 'England',
    tier: 1,
    prestige: 92,
    eaLeagueId: 13,
    tmCompId: 'GB1',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/gb1.png',
    promotionSpots: 0,
    relegationSpots: 3,
    continentalSpots: 4,
    relegatesToLeagueId: 'league-championship',
    wikiPage: '2026–27_Premier_League',
    wikiFallback: '2025–26_Premier_League',
  },
  {
    id: 'league-championship',
    name: 'Championship',
    shortName: 'GB2',
    country: 'England',
    tier: 2,
    prestige: 73,
    eaLeagueId: 14,
    tmCompId: 'GB2',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/gb2.png',
    promotionSpots: 3,
    relegationSpots: 3,
    continentalSpots: 0,
    promotesToLeagueId: 'league-premier-league',
    relegatesToLeagueId: 'league-league-one',
    wikiPage: '2026–27_EFL_Championship',
    wikiFallback: '2025–26_EFL_Championship',
  },
  {
    id: 'league-league-one',
    name: 'League One',
    shortName: 'GB3',
    country: 'England',
    tier: 3,
    prestige: 62,
    eaLeagueId: 60,
    tmCompId: 'GB3',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/gb3.png',
    promotionSpots: 3,
    relegationSpots: 0,
    continentalSpots: 0,
    promotesToLeagueId: 'league-championship',
    wikiPage: '2026–27_EFL_League_One',
    wikiFallback: '2025–26_EFL_League_One',
  },

  // SPAIN (Tier 1, 2, 3 G1/G2)
  {
    id: 'league-la-liga',
    name: 'La Liga',
    shortName: 'ES1',
    country: 'Spain',
    tier: 1,
    prestige: 90,
    eaLeagueId: 53,
    tmCompId: 'ES1',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/es1.png',
    promotionSpots: 0,
    relegationSpots: 3,
    continentalSpots: 4,
    relegatesToLeagueId: 'league-la-liga-2',
    wikiPage: '2026–27_La_Liga',
    wikiFallback: '2025–26_La_Liga',
  },
  {
    id: 'league-la-liga-2',
    name: 'La Liga 2',
    shortName: 'ES2',
    country: 'Spain',
    tier: 2,
    prestige: 70,
    eaLeagueId: 54,
    tmCompId: 'ES2',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/es2.png',
    promotionSpots: 3,
    relegationSpots: 4,
    continentalSpots: 0,
    promotesToLeagueId: 'league-la-liga',
    relegatesToLeagueId: 'league-primera-fed-1',
    wikiPage: '2026–27_Segunda_División',
    wikiFallback: '2025–26_Segunda_División',
  },
  {
    id: 'league-primera-fed-1',
    name: 'Primera Federación - Grupo I',
    shortName: 'E3G1',
    country: 'Spain',
    tier: 3,
    prestige: 60,
    eaLeagueId: null,
    tmCompId: 'E3G1',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/e3g1.png',
    promotionSpots: 2,
    relegationSpots: 0,
    continentalSpots: 0,
    promotesToLeagueId: 'league-la-liga-2',
    wikiPage: '2026–27_Primera_Federación',
    wikiFallback: '2025–26_Primera_Federación',
  },
  {
    id: 'league-primera-fed-2',
    name: 'Primera Federación - Grupo II',
    shortName: 'E3G2',
    country: 'Spain',
    tier: 3,
    prestige: 60,
    eaLeagueId: null,
    tmCompId: 'E3G2',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/e3g2.png',
    promotionSpots: 2,
    relegationSpots: 0,
    continentalSpots: 0,
    promotesToLeagueId: 'league-la-liga-2',
    wikiPage: '2026–27_Primera_Federación',
    wikiFallback: '2025–26_Primera_Federación',
  },

  // GERMANY (Tier 1, 2, 3)
  {
    id: 'league-bundesliga',
    name: 'Bundesliga',
    shortName: 'DE1',
    country: 'Germany',
    tier: 1,
    prestige: 87,
    eaLeagueId: 19,
    tmCompId: 'L1',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/l1.png',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 4,
    relegatesToLeagueId: 'league-2-bundesliga',
    wikiPage: '2026–27_Bundesliga',
    wikiFallback: '2025–26_Bundesliga',
  },
  {
    id: 'league-2-bundesliga',
    name: '2. Bundesliga',
    shortName: 'DE2',
    country: 'Germany',
    tier: 2,
    prestige: 71,
    eaLeagueId: 20,
    tmCompId: 'L2',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/l2.png',
    promotionSpots: 2,
    relegationSpots: 2,
    continentalSpots: 0,
    promotesToLeagueId: 'league-bundesliga',
    relegatesToLeagueId: 'league-3-liga',
    wikiPage: '2026–27_2._Bundesliga',
    wikiFallback: '2025–26_2._Bundesliga',
  },
  {
    id: 'league-3-liga',
    name: '3. Liga',
    shortName: 'DE3',
    country: 'Germany',
    tier: 3,
    prestige: 61,
    eaLeagueId: 2076,
    tmCompId: 'L3',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/l3.png',
    promotionSpots: 2,
    relegationSpots: 0,
    continentalSpots: 0,
    promotesToLeagueId: 'league-2-bundesliga',
    wikiPage: '2026–27_3._Liga',
    wikiFallback: '2025–26_3._Liga',
  },

  // FRANCE (Tier 1, 2, 3)
  {
    id: 'league-ligue-1',
    name: 'Ligue 1',
    shortName: 'FR1',
    country: 'France',
    tier: 1,
    prestige: 84,
    eaLeagueId: 16,
    tmCompId: 'FR1',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/fr1.png',
    promotionSpots: 0,
    relegationSpots: 2,
    continentalSpots: 4,
    relegatesToLeagueId: 'league-ligue-2',
    wikiPage: '2026–27_Ligue_1',
    wikiFallback: '2025–26_Ligue_1',
  },
  {
    id: 'league-ligue-2',
    name: 'Ligue 2',
    shortName: 'FR2',
    country: 'France',
    tier: 2,
    prestige: 68,
    eaLeagueId: 17,
    tmCompId: 'FR2',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/fr2.png',
    promotionSpots: 2,
    relegationSpots: 2,
    continentalSpots: 0,
    promotesToLeagueId: 'league-ligue-1',
    relegatesToLeagueId: 'league-national',
    wikiPage: '2026–27_Ligue_2',
    wikiFallback: '2025–26_Ligue_2',
  },
  {
    id: 'league-national',
    name: 'Championnat National',
    shortName: 'FR3',
    country: 'France',
    tier: 3,
    prestige: 58,
    eaLeagueId: null,
    tmCompId: 'FR3',
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/fr3.png',
    promotionSpots: 2,
    relegationSpots: 0,
    continentalSpots: 0,
    promotesToLeagueId: 'league-ligue-2',
    wikiPage: '2026–27_Championnat_National',
    wikiFallback: '2025–26_Championnat_National',
  },

  // 8 ADDITIONAL EUROPEAN TOP-FLIGHT DIVISIONS (Tier 1 Only)
  {
    id: 'league-eredivisie',
    name: 'Eredivisie',
    shortName: 'NL1',
    country: 'Netherlands',
    tier: 1,
    prestige: 83,
    eaLeagueId: null,
    tmCompId: 'NL1',
    targetClubCount: 18,
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/nl1.png',
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 3,
    wikiPage: '2026–27_Eredivisie',
    wikiFallback: '2025–26_Eredivisie',
  },
  {
    id: 'league-liga-portugal',
    name: 'Liga Portugal',
    shortName: 'PO1',
    country: 'Portugal',
    tier: 1,
    prestige: 83,
    eaLeagueId: 308,
    tmCompId: 'PO1',
    targetClubCount: 18,
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/po1.png',
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 2,
    wikiPage: '2026–27_Primeira_Liga',
    wikiFallback: '2025–26_Primeira_Liga',
  },
  {
    id: 'league-pro-league',
    name: 'Belgian Pro League',
    shortName: 'BE1',
    country: 'Belgium',
    tier: 1,
    prestige: 80,
    eaLeagueId: 4,
    tmCompId: 'BE1',
    targetClubCount: 16,
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/be1.png',
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 2,
    wikiPage: '2026–27_Belgian_Pro_League',
    wikiFallback: '2025–26_Belgian_Pro_League',
  },
  {
    id: 'league-super-lig',
    name: 'Süper Lig',
    shortName: 'TR1',
    country: 'Turkey',
    tier: 1,
    prestige: 79,
    eaLeagueId: 68,
    tmCompId: 'TR1',
    targetClubCount: 18,
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/tr1.png',
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 2,
    wikiPage: '2026–27_Süper_Lig',
    wikiFallback: '2025–26_Süper_Lig',
  },
  {
    id: 'league-super-league-greece',
    name: 'Super League Greece',
    shortName: 'GR1',
    country: 'Greece',
    tier: 1,
    prestige: 76,
    eaLeagueId: 63,
    tmCompId: 'GR1',
    targetClubCount: 14,
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/gr1.png',
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 2,
    wikiPage: '2026–27_Super_League_Greece',
    wikiFallback: '2025–26_Super_League_Greece',
  },
  {
    id: 'league-scottish-prem',
    name: 'Scottish Premiership',
    shortName: 'SC1',
    country: 'Scotland',
    tier: 1,
    prestige: 75,
    eaLeagueId: 50,
    tmCompId: 'SC1',
    targetClubCount: 12,
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/sc1.png',
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 2,
    wikiPage: '2026–27_Scottish_Premiership',
    wikiFallback: '2025–26_Scottish_Premiership',
  },
  {
    id: 'league-swiss-super-league',
    name: 'Swiss Super League',
    shortName: 'C1',
    country: 'Switzerland',
    tier: 1,
    prestige: 74,
    eaLeagueId: 189,
    tmCompId: 'C1',
    targetClubCount: 12,
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/c1.png',
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 2,
    wikiPage: '2026–27_Swiss_Super_League',
    wikiFallback: '2025–26_Swiss_Super_League',
  },
  {
    id: 'league-allsvenskan',
    name: 'Allsvenskan',
    shortName: 'SE1',
    country: 'Sweden',
    tier: 1,
    prestige: 71,
    eaLeagueId: 56,
    tmCompId: 'SE1',
    targetClubCount: 16,
    logoUrl: 'https://tmssl.akamaized.net/images/logo/header/se1.png',
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 1,
    wikiPage: '2026_Allsvenskan',
    wikiFallback: '2025_Allsvenskan',
  },
];

// Preserve canonical IDs for clubs whose tests/rules reference fixed real-club-* IDs
const EA_CLUB_CANONICAL_ID_MAP = {
  '131682': 'real-club-44', // Lombardia FC -> Inter
  '131681': 'real-club-47', // Milano FC -> AC Milan
  '112163': 'real-club-39', // Bergamo Calcio -> Atalanta
};

// Normalize EA FC 27 placeholder / abbreviated club names to real club names
const EA_CLUB_NAME_MAP = {
  'Lombardia FC': 'Inter',
  'Milano FC': 'AC Milan',
  'Bergamo Calcio': 'Atalanta',
  'SSC Napoli': 'Napoli',
  'AS Roma': 'Roma',
  'SS Lazio': 'Lazio',
  'Man Utd': 'Manchester United',
  Spurs: 'Tottenham Hotspur',
  'Newcastle Utd': 'Newcastle United',
  "Nott'm Forest": 'Nottingham Forest',
  Brighton: 'Brighton & Hove Albion',
  WestHam: 'West Ham United',
  'West Ham': 'West Ham United',
  Wolves: 'Wolverhampton Wanderers',
  'West Brom': 'West Bromwich Albion',
  QPR: 'Queens Park Rangers',
  'Charlton Ath': 'Charlton Athletic',
  'Sheffield Utd': 'Sheffield United',
  'Sheffield Wed': 'Sheffield Wednesday',
  'Cambridge Utd': 'Cambridge United',
  Leverkusen: 'Bayer 04 Leverkusen',
  "M'gladbach": 'Borussia Mönchengladbach',
  Frankfurt: 'Eintracht Frankfurt',
  'Union Berlin': '1. FC Union Berlin',
  Braunschweig: 'Eintracht Braunschweig',
  Fürth: 'SpVgg Greuther Fürth',
  Düsseldorf: 'Fortuna Düsseldorf',
  'Aleman. Aachen': 'Alemannia Aachen',
  'SV Waldhof': 'SV Waldhof Mannheim',
  'Paris SG': 'Paris Saint-Germain',
  OM: 'Olympique de Marseille',
  OL: 'Olympique Lyonnais',
  'LOSC Lille': 'Lille',
  Strasbourg: 'RC Strasbourg Alsace',
  'Havre AC': 'Le Havre AC',
  'D. Alavés': 'Deportivo Alavés',
  Celta: 'Celta Vigo',
  'RC Deportivo': 'Deportivo La Coruña',
  'R. Racing Club': 'Racing Santander',
  'R. Sporting': 'Sporting Gijón',
  'R. Valladolid CF': 'Real Valladolid',
  'R. Oviedo': 'Real Oviedo',
  'Atlético de Madrid': 'Atlético Madrid',
  'GC Zürich': 'Grasshopper Club Zürich',
  STVV: 'Sint-Truidense VV',
  'R. Union St.-G.': 'Union Saint-Gilloise',
  'Sp. Charleroi': 'Royal Charleroi SC',
  Hearts: 'Heart of Midlothian',
  'Olympiacos FC': 'Olympiacos Piraeus',
  'PAOK FC': 'PAOK Thessaloniki',
  Başakşehir: 'İstanbul Başakşehir',
  'FC Basel 1893': 'FC Basel',
};

// Authentic FC 27 (Dec 2026) primary & secondary kit/crest colors + rivalries
const CLUB_META_OVERRIDES = {
  // Italy - Serie A & Key Serie B
  Inter: { primary: '#00529f', secondary: '#111111', rivals: ['AC Milan', 'Juventus'] },
  'AC Milan': { primary: '#dc1e26', secondary: '#111111', rivals: ['Inter', 'Juventus'] },
  Juventus: { primary: '#ffffff', secondary: '#111111', rivals: ['Inter', 'AC Milan', 'Torino'] },
  Napoli: { primary: '#0ea5e9', secondary: '#ffffff', rivals: ['Roma', 'Juventus'] },
  Roma: { primary: '#8e1f2f', secondary: '#f0bc42', rivals: ['Lazio', 'Napoli'] },
  Lazio: { primary: '#87ceeb', secondary: '#ffffff', rivals: ['Roma'] },
  Atalanta: { primary: '#1d4ed8', secondary: '#111111', rivals: ['Inter'] },
  Fiorentina: { primary: '#5b2c86', secondary: '#ffffff', rivals: ['Juventus', 'Bologna'] },
  Bologna: { primary: '#b91c1c', secondary: '#1d3557', rivals: ['Fiorentina'] },
  Torino: { primary: '#8a1e2d', secondary: '#ffffff', rivals: ['Juventus'] },
  Udinese: { primary: '#ffffff', secondary: '#111111', rivals: [] },
  Como: { primary: '#0052a5', secondary: '#ffffff', rivals: [] },
  Genoa: { primary: '#b91c1c', secondary: '#1d3557', rivals: ['Sampdoria'] },
  Cagliari: { primary: '#b91c1c', secondary: '#1e3a8a', rivals: [] },
  Parma: { primary: '#ffffff', secondary: '#111111', rivals: [] },
  Lecce: { primary: '#facc15', secondary: '#dc2626', rivals: [] },
  Sassuolo: { primary: '#15803d', secondary: '#111111', rivals: [] },
  Monza: { primary: '#dc2626', secondary: '#ffffff', rivals: [] },
  Venezia: { primary: '#111111', secondary: '#f97316', rivals: [] },
  Frosinone: { primary: '#facc15', secondary: '#1d4ed8', rivals: [] },
  Sampdoria: { primary: '#0052a5', secondary: '#ffffff', rivals: ['Genoa'] },
  Palermo: { primary: '#f472b6', secondary: '#111111', rivals: [] },
  'Hellas Verona': { primary: '#1e3a8a', secondary: '#facc15', rivals: [] },
  Empoli: { primary: '#1d4ed8', secondary: '#ffffff', rivals: [] },
  Pisa: { primary: '#1d4ed8', secondary: '#111111', rivals: [] },
  Cremonese: { primary: '#dc2626', secondary: '#94a3b8', rivals: [] },

  // England - Premier League & Key EFL
  Arsenal: { primary: '#ef0107', secondary: '#ffffff', rivals: ['Tottenham Hotspur', 'Chelsea'] },
  'Manchester City': { primary: '#6cabdd', secondary: '#ffffff', rivals: ['Manchester United', 'Liverpool'] },
  Liverpool: { primary: '#c8102e', secondary: '#ffffff', rivals: ['Manchester United', 'Everton'] },
  Chelsea: { primary: '#034694', secondary: '#ffffff', rivals: ['Arsenal', 'Tottenham Hotspur'] },
  'Manchester United': { primary: '#da291c', secondary: '#111111', rivals: ['Liverpool', 'Manchester City'] },
  'Tottenham Hotspur': { primary: '#ffffff', secondary: '#132257', rivals: ['Arsenal', 'Chelsea'] },
  'Newcastle United': { primary: '#111111', secondary: '#ffffff', rivals: ['Sunderland'] },
  'Aston Villa': { primary: '#670e36', secondary: '#95bfe5', rivals: [] },
  Everton: { primary: '#003399', secondary: '#ffffff', rivals: ['Liverpool'] },
  'Brighton & Hove Albion': { primary: '#0057b8', secondary: '#ffffff', rivals: ['Crystal Palace'] },
  Brentford: { primary: '#e30613', secondary: '#ffffff', rivals: ['Fulham'] },
  Fulham: { primary: '#ffffff', secondary: '#111111', rivals: ['Chelsea', 'Brentford'] },
  'Crystal Palace': { primary: '#1b458f', secondary: '#c4122e', rivals: ['Brighton & Hove Albion'] },
  'AFC Bournemouth': { primary: '#da291c', secondary: '#111111', rivals: [] },
  'Nottingham Forest': { primary: '#dd0000', secondary: '#ffffff', rivals: ['Derby County'] },
  'Leeds United': { primary: '#ffffff', secondary: '#1d4ed8', rivals: ['Manchester United'] },
  Sunderland: { primary: '#dc2626', secondary: '#ffffff', rivals: ['Newcastle United'] },
  'Coventry City': { primary: '#38bdf8', secondary: '#ffffff', rivals: [] },
  'Hull City': { primary: '#f59e0b', secondary: '#111111', rivals: [] },
  Ipswich: { primary: '#0044a9', secondary: '#ffffff', rivals: ['Norwich'] },
  'West Ham United': { primary: '#7a263a', secondary: '#1bb1e7', rivals: ['Millwall', 'Tottenham Hotspur'] },
  'Wolverhampton Wanderers': { primary: '#fdb913', secondary: '#111111', rivals: ['West Bromwich Albion'] },
  Burnley: { primary: '#6c1d45', secondary: '#99d6ea', rivals: ['Blackburn Rovers'] },
  'Leicester City': { primary: '#003090', secondary: '#ffffff', rivals: ['Nottingham Forest'] },

  // Spain - La Liga & Key La Liga 2
  'Real Madrid': { primary: '#ffffff', secondary: '#febe10', rivals: ['FC Barcelona', 'Atlético Madrid'] },
  'FC Barcelona': { primary: '#004d98', secondary: '#a50044', rivals: ['Real Madrid', 'RCD Espanyol'] },
  'Atlético Madrid': { primary: '#cb3524', secondary: '#ffffff', rivals: ['Real Madrid'], logoUrl: 'https://tmssl.akamaized.net/images/wappen/head/13.png' },
  'Athletic Club': { primary: '#ee2523', secondary: '#ffffff', rivals: ['Real Sociedad'] },
  'Real Sociedad': { primary: '#0067b1', secondary: '#ffffff', rivals: ['Athletic Club'] },
  'Sevilla FC': { primary: '#ffffff', secondary: '#d4001f', rivals: ['Real Betis'] },
  'Real Betis': { primary: '#0bb363', secondary: '#ffffff', rivals: ['Sevilla FC'] },
  'Villarreal CF': { primary: '#ffe667', secondary: '#005187', rivals: ['Valencia CF'] },
  'Valencia CF': { primary: '#ffffff', secondary: '#111111', rivals: ['Villarreal CF', 'Levante UD'] },
  'Celta Vigo': { primary: '#8ac3ee', secondary: '#ffffff', rivals: ['Deportivo La Coruña'] },
  'RCD Espanyol': { primary: '#007fc8', secondary: '#ffffff', rivals: ['FC Barcelona'] },
  'CA Osasuna': { primary: '#d91a21', secondary: '#0a346f', rivals: ['Real Zaragoza'] },
  'Getafe CF': { primary: '#005999', secondary: '#ffffff', rivals: ['CD Leganés'] },
  'Rayo Vallecano': { primary: '#ffffff', secondary: '#e53027', rivals: ['Atlético Madrid'] },
  'Deportivo Alavés': { primary: '#004996', secondary: '#ffffff', rivals: ['Athletic Club'] },
  'Elche CF': { primary: '#ffffff', secondary: '#00843d', rivals: [] },
  'Levante UD': { primary: '#004c99', secondary: '#b5121b', rivals: ['Valencia CF'] },
  'Deportivo La Coruña': { primary: '#0052a5', secondary: '#ffffff', rivals: ['Celta Vigo'] },
  'Racing Santander': { primary: '#ffffff', secondary: '#00843d', rivals: [] },
  'Málaga CF': { primary: '#009ee3', secondary: '#ffffff', rivals: ['Granada CF'] },
  'Girona FC': { primary: '#dc2626', secondary: '#ffffff', rivals: ['FC Barcelona'] },
  'RCD Mallorca': { primary: '#dc2626', secondary: '#111111', rivals: [] },

  // Germany - Bundesliga & Key 2. Bund
  'FC Bayern München': { primary: '#dc052d', secondary: '#ffffff', rivals: ['Borussia Dortmund'] },
  'Borussia Dortmund': { primary: '#fde100', secondary: '#111111', rivals: ['FC Bayern München', 'FC Schalke 04'] },
  'Bayer 04 Leverkusen': { primary: '#e32221', secondary: '#111111', rivals: ['1. FC Köln'] },
  'RB Leipzig': { primary: '#ffffff', secondary: '#dd0741', rivals: ['FC Bayern München'] },
  'Eintracht Frankfurt': { primary: '#e1000f', secondary: '#111111', rivals: ['1. FSV Mainz 05'] },
  'VfB Stuttgart': { primary: '#ffffff', secondary: '#e32219', rivals: [] },
  'SC Freiburg': { primary: '#dc2626', secondary: '#111111', rivals: [] },
  'Borussia Mönchengladbach': { primary: '#ffffff', secondary: '#111111', rivals: ['1. FC Köln'] },
  'TSG Hoffenheim': { primary: '#1961b5', secondary: '#ffffff', rivals: [] },
  'SV Werder Bremen': { primary: '#1d9053', secondary: '#ffffff', rivals: ['Hamburger SV'] },
  '1. FSV Mainz 05': { primary: '#c3141e', secondary: '#ffffff', rivals: ['Eintracht Frankfurt'] },
  'FC Augsburg': { primary: '#ba3733', secondary: '#ffffff', rivals: [] },
  '1. FC Union Berlin': { primary: '#eb1923', secondary: '#ffffff', rivals: ['Hertha BSC'] },
  '1. FC Köln': { primary: '#ffffff', secondary: '#ed1c24', rivals: ['Borussia Mönchengladbach', 'Bayer 04 Leverkusen'] },
  'Hamburger SV': { primary: '#005ca9', secondary: '#ffffff', rivals: ['SV Werder Bremen', 'FC St. Pauli'] },
  'FC Schalke 04': { primary: '#004d9d', secondary: '#ffffff', rivals: ['Borussia Dortmund'] },
  'SV Elversberg': { primary: '#ffffff', secondary: '#111111', rivals: [] },
  'SC Paderborn 07': { primary: '#005ca9', secondary: '#111111', rivals: [] },
  'VfL Wolfsburg': { primary: '#65b32e', secondary: '#ffffff', rivals: [] },
  'FC St. Pauli': { primary: '#5c3a21', secondary: '#ffffff', rivals: ['Hamburger SV'] },

  // France - Ligue 1 & Key Ligue 2
  'Paris Saint-Germain': { primary: '#004170', secondary: '#da291c', rivals: ['Olympique de Marseille'] },
  'Olympique de Marseille': { primary: '#2faee0', secondary: '#ffffff', rivals: ['Paris Saint-Germain', 'Olympique Lyonnais'] },
  'Olympique Lyonnais': { primary: '#ffffff', secondary: '#003da5', rivals: ['Olympique de Marseille', 'AS Saint-Étienne'] },
  'AS Monaco': { primary: '#e51b22', secondary: '#ffffff', rivals: ['OGC Nice'] },
  Lille: { primary: '#e01e13', secondary: '#ffffff', rivals: ['RC Lens'] },
  'OGC Nice': { primary: '#dc2626', secondary: '#111111', rivals: ['AS Monaco'] },
  'RC Lens': { primary: '#facc15', secondary: '#dc2626', rivals: ['Lille'] },
  'Stade Rennais FC': { primary: '#dc2626', secondary: '#111111', rivals: ['FC Nantes'] },
  'RC Strasbourg Alsace': { primary: '#009fe3', secondary: '#ffffff', rivals: [] },
  'Stade Brestois 29': { primary: '#dc2626', secondary: '#ffffff', rivals: ['Stade Rennais FC'] },
  'Toulouse FC': { primary: '#5b2c86', secondary: '#ffffff', rivals: [] },
  'AJ Auxerre': { primary: '#ffffff', secondary: '#0052a5', rivals: [] },
  'Angers SCO': { primary: '#111111', secondary: '#ffffff', rivals: ['FC Nantes'] },
  'Le Havre AC': { primary: '#003a70', secondary: '#6cabdd', rivals: [] },
  'FC Lorient': { primary: '#f97316', secondary: '#111111', rivals: [] },
  'Paris FC': { primary: '#1d3557', secondary: '#ffffff', rivals: ['Paris Saint-Germain'] },
  'ESTAC Troyes': { primary: '#0052a5', secondary: '#ffffff', rivals: [] },
  'Le Mans FC': { primary: '#dc2626', secondary: '#facc15', rivals: [] },
  'AS Saint-Étienne': { primary: '#15803d', secondary: '#ffffff', rivals: ['Olympique Lyonnais'] },
  'FC Nantes': { primary: '#facc15', secondary: '#15803d', rivals: ['Stade Rennais FC', 'Angers SCO'] },

  // Netherlands - Eredivisie
  Ajax: { primary: '#ffffff', secondary: '#d2122e', rivals: ['Feyenoord', 'PSV Eindhoven'] },
  'Ajax Amsterdam': { primary: '#ffffff', secondary: '#d2122e', rivals: ['Feyenoord', 'PSV Eindhoven'] },
  'PSV Eindhoven': { primary: '#ed1c24', secondary: '#ffffff', rivals: ['Ajax Amsterdam', 'Feyenoord'] },
  Feyenoord: { primary: '#ffffff', secondary: '#dc2626', rivals: ['Ajax Amsterdam', 'PSV Eindhoven'] },
  'Feyenoord Rotterdam': { primary: '#ffffff', secondary: '#dc2626', rivals: ['Ajax Amsterdam', 'PSV Eindhoven'] },
  'AZ Alkmaar': { primary: '#dc2626', secondary: '#ffffff', rivals: [] },
  'FC Twente': { primary: '#dc2626', secondary: '#ffffff', rivals: [] },

  // Portugal - Liga Portugal
  'SL Benfica': { primary: '#e30613', secondary: '#ffffff', rivals: ['FC Porto', 'Sporting CP'] },
  'FC Porto': { primary: '#004b93', secondary: '#ffffff', rivals: ['SL Benfica', 'Sporting CP'] },
  'Sporting CP': { primary: '#008057', secondary: '#ffffff', rivals: ['SL Benfica', 'FC Porto'] },
  'SC Braga': { primary: '#cc0000', secondary: '#ffffff', rivals: ['Vitória SC'] },

  // Belgium - Belgian Pro League
  'Club Brugge': { primary: '#005ca9', secondary: '#111111', rivals: ['RSC Anderlecht', 'Cercle Brugge'] },
  'RSC Anderlecht': { primary: '#5b2c86', secondary: '#ffffff', rivals: ['Club Brugge', 'Standard Liège'] },
  'Union Saint-Gilloise': { primary: '#facc15', secondary: '#1d4ed8', rivals: ['RSC Anderlecht'] },
  'KRC Genk': { primary: '#1d4ed8', secondary: '#ffffff', rivals: [] },

  // Turkey - Süper Lig
  Galatasaray: { primary: '#a32638', secondary: '#fdb913', rivals: ['Fenerbahçe', 'Beşiktaş'] },
  Fenerbahçe: { primary: '#facc15', secondary: '#00285e', rivals: ['Galatasaray', 'Beşiktaş'] },
  Beşiktaş: { primary: '#111111', secondary: '#ffffff', rivals: ['Galatasaray', 'Fenerbahçe'] },
  Trabzonspor: { primary: '#7a1c2e', secondary: '#38bdf8', rivals: ['Fenerbahçe'] },

  // Greece - Super League
  'Olympiacos Piraeus': { primary: '#dc2626', secondary: '#ffffff', rivals: ['Panathinaikos', 'PAOK Thessaloniki'] },
  PAOK: { primary: '#111111', secondary: '#ffffff', rivals: ['Olympiacos Piraeus', 'AEK Athens'] },
  'PAOK Thessaloniki': { primary: '#111111', secondary: '#ffffff', rivals: ['Olympiacos Piraeus', 'AEK Athens'] },
  Panathinaikos: { primary: '#007a3d', secondary: '#ffffff', rivals: ['Olympiacos Piraeus'] },
  'AEK Athens': { primary: '#facc15', secondary: '#111111', rivals: ['Olympiacos Piraeus', 'Panathinaikos'] },

  // Scotland - Premiership
  Celtic: { primary: '#018749', secondary: '#ffffff', rivals: ['Rangers'] },
  Rangers: { primary: '#1b458f', secondary: '#ffffff', rivals: ['Celtic'] },

  // Switzerland & Sweden
  'BSC Young Boys': { primary: '#facc15', secondary: '#111111', rivals: ['FC Basel'] },
  'FC Basel': { primary: '#dc2626', secondary: '#1d4ed8', rivals: ['BSC Young Boys', 'FC Zürich'] },
  'Malmö FF': { primary: '#6cabdd', secondary: '#ffffff', rivals: ['AIK', 'IFK Göteborg'] },
};

// Authentic FC 27 (Dec 2026) tactical formations for Tier-1 & top clubs
const CLUB_FORMATION_OVERRIDES = {
  // Italy
  Inter: '3-5-2',
  'AC Milan': '3-5-2',
  Juventus: '3-4-2-1',
  Napoli: '3-4-2-1',
  Atalanta: '3-4-2-1',
  Roma: '3-4-2-1',
  Lazio: '4-3-3 Holding',
  Fiorentina: '4-3-3 Holding',
  Bologna: '4-2-3-1 Wide',
  Torino: '3-5-2',
  Como: '4-2-3-1 Wide',
  Udinese: '3-5-2',
  Genoa: '3-5-2',
  Cagliari: '4-4-2 Flat',
  Parma: '4-2-3-1 Wide',
  Lecce: '4-3-3 Holding',
  Sassuolo: '4-3-3 Attack',
  Monza: '3-4-2-1',
  Venezia: '3-5-2',
  Frosinone: '4-3-3 Holding',

  // England
  Arsenal: '4-3-3 Holding',
  Liverpool: '4-2-3-1 Wide',
  'Manchester City': '4-1-4-1',
  Chelsea: '4-2-3-1 Wide',
  'Manchester United': '3-4-2-1',
  'Tottenham Hotspur': '4-3-3 Attack',
  'Newcastle United': '4-3-3 Holding',
  'Aston Villa': '4-2-3-1 Wide',
  Everton: '4-2-3-1 Wide',
  'Brighton & Hove Albion': '4-2-3-1 Wide',
  Brentford: '4-3-3 Holding',
  Fulham: '4-2-3-1 Wide',
  'Crystal Palace': '3-4-2-1',
  'AFC Bournemouth': '4-2-3-1 Wide',
  'Nottingham Forest': '4-2-3-1 Wide',
  'Leeds United': '4-2-3-1 Wide',
  Sunderland: '4-3-3 Holding',
  'Coventry City': '4-2-3-1 Wide',
  'Hull City': '4-3-3 Holding',
  Ipswich: '4-2-3-1 Wide',

  // Spain
  'Real Madrid': '4-3-3 Attack',
  'FC Barcelona': '4-2-3-1 Wide',
  'Atlético Madrid': '4-4-2 Flat',
  'Athletic Club': '4-2-3-1 Wide',
  'Real Sociedad': '4-3-3 Holding',
  'Real Betis': '4-2-3-1 Wide',
  'Villarreal CF': '4-4-2 Flat',
  'Sevilla FC': '4-3-3 Holding',
  'Valencia CF': '4-4-2 Flat',
  'Celta Vigo': '3-4-3 Flat',
  'RCD Espanyol': '4-4-2 Flat',
  'CA Osasuna': '4-3-3 Holding',
  'Getafe CF': '4-4-2 Holding',
  'Rayo Vallecano': '4-2-3-1 Wide',
  'Deportivo Alavés': '4-2-3-1 Wide',
  'Elche CF': '4-3-3 Holding',
  'Levante UD': '4-4-2 Flat',
  'Deportivo La Coruña': '4-2-3-1 Wide',
  'Racing Santander': '4-2-3-1 Wide',
  'Málaga CF': '4-3-3 Holding',

  // Germany
  'FC Bayern München': '4-2-3-1 Wide',
  'Borussia Dortmund': '3-4-2-1',
  'Bayer 04 Leverkusen': '3-4-2-1',
  'RB Leipzig': '4-2-2-2',
  'Eintracht Frankfurt': '3-4-1-2',
  'VfB Stuttgart': '4-2-3-1 Wide',
  'SC Freiburg': '4-2-3-1 Wide',
  'Borussia Mönchengladbach': '4-2-3-1 Wide',
  'TSG Hoffenheim': '3-4-1-2',
  'SV Werder Bremen': '3-5-2',
  '1. FSV Mainz 05': '3-4-2-1',
  'FC Augsburg': '3-5-2',
  '1. FC Union Berlin': '3-5-2',
  '1. FC Köln': '4-2-3-1 Wide',
  'Hamburger SV': '4-3-3 Holding',
  'FC Schalke 04': '4-2-3-1 Wide',
  'SV Elversberg': '4-2-3-1 Wide',
  'SC Paderborn 07': '3-4-2-1',

  // France
  'Paris Saint-Germain': '4-3-3 Holding',
  'Olympique de Marseille': '4-2-3-1 Wide',
  'AS Monaco': '4-2-3-1 Wide',
  Lille: '4-2-3-1 Wide',
  'Olympique Lyonnais': '4-3-3 Holding',
  'OGC Nice': '3-4-3 Flat',
  'RC Lens': '3-4-2-1',
  'Stade Rennais FC': '3-4-2-1',
  'RC Strasbourg Alsace': '3-4-2-1',
  'Stade Brestois 29': '4-3-3 Holding',
  'Toulouse FC': '3-4-2-1',
  'AJ Auxerre': '5-4-1',
  'Angers SCO': '4-2-3-1 Wide',
  'Le Havre AC': '4-3-3 Holding',
  'FC Lorient': '3-4-2-1',
  'Paris FC': '4-2-3-1 Wide',
  'ESTAC Troyes': '4-3-3 Holding',
  'Le Mans FC': '4-4-2 Flat',

  // New Tier-1 leagues
  'Ajax Amsterdam': '4-3-3 Attack',
  'PSV Eindhoven': '4-3-3 Holding',
  Feyenoord: '4-2-3-1 Wide',
  'Feyenoord Rotterdam': '4-2-3-1 Wide',
  'SL Benfica': '4-2-3-1 Wide',
  'FC Porto': '4-3-3 Holding',
  'Sporting CP': '3-4-3 Flat',
  'Club Brugge': '4-2-3-1 Wide',
  'RSC Anderlecht': '4-3-3 Holding',
  Galatasaray: '4-2-3-1 Wide',
  Fenerbahçe: '4-2-3-1 Wide',
  Beşiktaş: '4-2-3-1 Wide',
  'Olympiacos Piraeus': '4-2-3-1 Wide',
  Panathinaikos: '4-3-3 Holding',
  Celtic: '4-3-3 Attack',
  Rangers: '4-2-3-1 Wide',
  'BSC Young Boys': '4-2-3-1 Wide',
  'Malmö FF': '4-4-2 Flat',
};

const REAL_REFEREES = [
  { id: 'ref-01', name: 'Daniele Orsato', nationality: 'Italy', strictness: 1.05, cardThreshold: 0.94, foulTolerance: 0.95 },
  { id: 'ref-02', name: 'Maurizio Mariani', nationality: 'Italy', strictness: 1.15, cardThreshold: 0.86, foulTolerance: 0.88 },
  { id: 'ref-03', name: 'Davide Massa', nationality: 'Italy', strictness: 1.08, cardThreshold: 0.92, foulTolerance: 0.92 },
  { id: 'ref-04', name: 'Marco Guida', nationality: 'Italy', strictness: 0.96, cardThreshold: 1.04, foulTolerance: 1.02 },
  { id: 'ref-05', name: 'Michael Oliver', nationality: 'England', strictness: 0.88, cardThreshold: 1.1, foulTolerance: 1.12 },
  { id: 'ref-06', name: 'Anthony Taylor', nationality: 'England', strictness: 1.02, cardThreshold: 0.98, foulTolerance: 0.96 },
  { id: 'ref-07', name: 'Szymon Marciniak', nationality: 'Poland', strictness: 0.84, cardThreshold: 1.16, foulTolerance: 1.18 },
  { id: 'ref-08', name: 'Clément Turpin', nationality: 'France', strictness: 0.95, cardThreshold: 1.05, foulTolerance: 1.04 },
  { id: 'ref-09', name: 'François Letexier', nationality: 'France', strictness: 1.1, cardThreshold: 0.9, foulTolerance: 0.92 },
  { id: 'ref-10', name: 'Felix Zwayer', nationality: 'Germany', strictness: 1.18, cardThreshold: 0.84, foulTolerance: 0.85 },
  { id: 'ref-11', name: 'Jesús Gil Manzano', nationality: 'Spain', strictness: 1.24, cardThreshold: 0.78, foulTolerance: 0.8 },
  { id: 'ref-12', name: 'Slavko Vinčić', nationality: 'Slovenia', strictness: 0.92, cardThreshold: 1.08, foulTolerance: 1.06 },
];

const TRAIT_TO_PLAYSTYLE = {
  'Finesse Shot': 'finesse-shot',
  'Chip Shot': 'chip-shot',
  'Power Shot': 'power-shot',
  'Dead Ball Specialist': 'dead-ball',
  'Dead Ball': 'dead-ball',
  'Power Header': 'power-header',
  'Precision Header': 'power-header',
  Acrobatic: 'acrobatic',
  Trivela: 'trivela',
  Gamechanger: 'trivela',
  'Low Driven': 'low-driven',
  'Low Driven Shot': 'low-driven',
  'Incisive Pass': 'incisive-pass',
  'Pinged Pass': 'pinged-pass',
  'Long Ball Pass': 'long-ball-pass',
  'Tiki Taka': 'tiki-taka',
  'Whipped Pass': 'whipped-pass',
  Inventive: 'inventive-pass',
  'First Touch': 'first-touch',
  Flair: 'flair',
  Trickster: 'flair',
  'Press Proven': 'press-proven',
  Rapid: 'rapid',
  Technical: 'technical',
  Jockey: 'jockey',
  Block: 'block',
  Intercept: 'intercept',
  Anticipate: 'anticipate',
  'Slide Tackle': 'slide-tackle',
  Aerial: 'aerial-fortress',
  'Aerial Fortress': 'aerial-fortress',
  'Quick Step': 'quick-step',
  Relentless: 'relentless',
  Bruiser: 'bruiser',
  Enforcer: 'bruiser',
  'Long Throw': 'long-throw',
  'Far Throw': 'far-throw',
  Footwork: 'footwork',
  'Cross Claimer': 'cross-claimer',
  'Rush Out': 'rush-out',
  '1v1 Close Down': 'rush-out',
  'Far Reach': 'far-reach',
  Deflector: 'deflector',
};

const FLAG_TO_COUNTRY = {
  ITA: 'Italy', ENG: 'England', ESP: 'Spain', GER: 'Germany', FRA: 'France', POR: 'Portugal',
  NED: 'Netherlands', ARG: 'Argentina', BRA: 'Brazil', BEL: 'Belgium', CRO: 'Croatia',
  SUI: 'Switzerland', AUT: 'Austria', DEN: 'Denmark', SWE: 'Sweden', NOR: 'Norway',
  SCO: 'Scotland', WAL: 'Wales', IRL: 'Ireland', USA: 'United States', CAN: 'Canada',
  CHI: 'Chile', URU: 'Uruguay', COL: 'Colombia', TUR: 'Türkiye', SRB: 'Serbia', POL: 'Poland',
  NIR: 'Northern Ireland', AUS: 'Australia', MAR: 'Morocco', SEN: 'Senegal', ALG: 'Algeria',
};

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function fetchBuffer(url, attempt = 0) {
  return new Promise((resolve, reject) => {
    https
      .get(
        url,
        {
          headers: {
            'User-Agent': 'PitchBoss27-PersonalGame/1.0',
            Accept: '*/*',
          },
        },
        (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            return resolve(fetchBuffer(res.headers.location, attempt));
          }
          if ((res.statusCode === 429 || res.statusCode >= 500) && attempt < 4) {
            return sleep(800 * (attempt + 1)).then(() => resolve(fetchBuffer(url, attempt + 1)));
          }
          if (res.statusCode !== 200) {
            return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
          }
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => resolve(Buffer.concat(chunks)));
        }
      )
      .on('error', (err) => {
        if (attempt < 3) {
          sleep(600 * (attempt + 1)).then(() => resolve(fetchBuffer(url, attempt + 1)));
        } else {
          reject(err);
        }
      });
  });
}

async function fetchText(url, attempt = 0) {
  const buf = await fetchBuffer(url, attempt);
  return buf.toString('utf8');
}

async function fetchJson(url) {
  const txt = await fetchText(url);
  return JSON.parse(txt);
}

// Pure-Node PNG palette extractor to obtain real primary & secondary colors from Transfermarkt PNG crests
function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
  );
}

function colorDist(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function isNearWhiteOrNeutralDark(rgb) {
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  const sat = max === 0 ? 0 : (max - min) / max;
  return { lum, sat };
}

function extractPngColorsFromBuffer(buf) {
  if (!buf || buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let palette = null;
  const idatChunks = [];

  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd > buf.length) break;

    if (type === 'IHDR' && len >= 13) {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
    } else if (type === 'PLTE') {
      palette = buf.subarray(dataStart, dataEnd);
    } else if (type === 'IDAT') {
      idatChunks.push(buf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    pos = dataEnd + 4;
  }

  if (!width || !height || idatChunks.length === 0 || bitDepth !== 8) return null;
  if (![2, 3, 6].includes(colorType)) return null;

  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(idatChunks));
  } catch {
    return null;
  }

  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 1;
  const stride = width * bpp;
  if (raw.length < height * (stride + 1)) return null;

  const recon = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[rowIn + x];
      const a = x >= bpp ? recon[rowOut + x - bpp] : 0;
      const b = y > 0 ? recon[(y - 1) * stride + x] : 0;
      const c = y > 0 && x >= bpp ? recon[(y - 1) * stride + x - bpp] : 0;
      let decoded = val;
      if (filter === 1) decoded = (val + a) & 0xff;
      else if (filter === 2) decoded = (val + b) & 0xff;
      else if (filter === 3) decoded = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) decoded = (val + paethPredictor(a, b, c)) & 0xff;
      recon[rowOut + x] = decoded;
    }
  }

  const buckets = new Map();
  const step = Math.max(1, Math.floor((width * height) / 4000));
  for (let p = 0; p < width * height; p += step) {
    const off = p * bpp;
    let r, g, b, a = 255;
    if (colorType === 6) {
      r = recon[off]; g = recon[off + 1]; b = recon[off + 2]; a = recon[off + 3];
    } else if (colorType === 2) {
      r = recon[off]; g = recon[off + 1]; b = recon[off + 2];
    } else if (colorType === 3 && palette) {
      const idx = recon[off] * 3;
      if (idx + 2 >= palette.length) continue;
      r = palette[idx]; g = palette[idx + 1]; b = palette[idx + 2];
    } else continue;

    if (a < 200) continue;
    const qr = Math.round(r / 24) * 24;
    const qg = Math.round(g / 24) * 24;
    const qb = Math.round(b / 24) * 24;
    const key = `${qr},${qg},${qb}`;
    let entry = buckets.get(key);
    if (!entry) {
      entry = { sumR: 0, sumG: 0, sumB: 0, count: 0 };
      buckets.set(key, entry);
    }
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const weight = maxC - minC > 35 ? 2.2 : 1; // Slightly prefer chromatic crest colors over thin gray shading
    entry.sumR += r * weight;
    entry.sumG += g * weight;
    entry.sumB += b * weight;
    entry.count += weight;
  }

  if (buckets.size === 0) return null;
  const sorted = [...buckets.values()]
    .map((e) => ({
      rgb: [e.sumR / e.count, e.sumG / e.count, e.sumB / e.count],
      count: e.count,
    }))
    .sort((a, b) => b.count - a.count);

  // Pick strongest chromatic/clean primary
  const primaryCandidate =
    sorted.find((c) => {
      const { sat, lum } = isNearWhiteOrNeutralDark(c.rgb);
      return sat >= 0.28 && lum > 0.08 && lum < 0.88;
    }) || sorted[0];

  // Pick distinct secondary
  const secondaryCandidate =
    sorted.find((c) => colorDist(c.rgb, primaryCandidate.rgb) > 95) ||
    sorted.find((c) => colorDist(c.rgb, primaryCandidate.rgb) > 55);

  const primary = rgbToHex(...primaryCandidate.rgb);
  const pLum = isNearWhiteOrNeutralDark(primaryCandidate.rgb).lum;
  const secondary = secondaryCandidate
    ? rgbToHex(...secondaryCandidate.rgb)
    : pLum > 0.45
      ? '#111111'
      : '#ffffff';

  return [primary, secondary];
}

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

function parseCsvLine(line) {
  const cols = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (ch === ',' && !inQ) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

function foldLatinDiacritics(raw) {
  return (raw || '')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .replace(/ø/g, 'o')
    .replace(/Ø/g, 'O')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/þ/g, 'th')
    .replace(/Þ/g, 'Th');
}

function normalizeClubKey(name) {
  return foldLatinDiacritics(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(\d+\)/g, '')
    .replace(/\b(fc|cf|ac|as|sc|sv|ss|ssc|ud|cd|sd|ad|rc|rcd|ca|ogc|aj|us|uc|usd|fcv|vfb|vfl|tsg|spvgg|tsv|1\.|stade|olympique|real|deportivo|sporting|atletico|04|05|09|1846|1860|1898|1899|1907|1909|1910|1913|1924|29|calcio|balompie|hotspur|wanderers|united|city|town|rovers|albion|athletic|bc|club|football|futbol|fussball)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanFullLower(name) {
  return foldLatinDiacritics(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s*\(\d+\)\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const MANUAL_WIKI_ALIASES = {
  inter: 'internazionale',
  'inter milan': 'internazionale',
  'hellas verona fc': 'hellas verona',
  'juve stabia': 'ss juve stabia',
  'paris saint germain': 'paris saint-germain',
  'bayern munich': 'fc bayern munchen',
  'borussia m gladbach': 'borussia monchengladbach',
  gladbach: 'borussia monchengladbach',
  hoffenheim: 'tsg 1899 hoffenheim',
  'werder bremen': 'sv werder bremen',
  'mainz 05': '1. fsv mainz 05',
  'union berlin': '1. fc union berlin',
  heidenheim: '1. fc heidenheim 1846',
  koln: '1. fc koln',
  'st pauli': 'fc st. pauli',
  wolves: 'wolverhampton wanderers',
  brighton: 'brighton & hove albion',
  'west ham': 'west ham united',
  nottingham: 'nottingham forest',
  bournemouth: 'afc bournemouth',
  espanyol: 'rcd espanyol',
  mallorca: 'rcd mallorca',
  'celta vigo': 'rc celta',
  celta: 'rc celta',
  alaves: 'deportivo alaves',
  osasuna: 'ca osasuna',
  betis: 'real betis',
  'real betis balompie': 'real betis',
  'athletic bilbao': 'athletic club',
  barcelona: 'fc barcelona',
  villarreal: 'villarreal cf',
  getafe: 'getafe cf',
  valencia: 'valencia cf',
  girona: 'girona fc',
  rennes: 'stade rennais fc',
  brest: 'stade brestois 29',
  strasbourg: 'rc strasbourg alsace',
  lens: 'rc lens',
  lille: 'lille osc',
  lyon: 'olympique lyonnais',
  marseille: 'olympique de marseille',
  monaco: 'as monaco',
  nice: 'ogc nice',
  auxerre: 'aj auxerre',
  angers: 'angers sco',
  '1860 munich': 'tsv 1860 munchen',
  saarbrucken: '1. fc saarbrucken',
  'preussen munster': 'sc preussen munster',
  'fortuna dusseldorf': 'fortuna dusseldorf',
  'greuther furth': 'spvgg greuther furth',
  nurnberg: '1. fc nurnberg',
  kaiserslautern: '1. fc kaiserslautern',
  'karlsruher sc': 'karlsruher sc',
  'eintracht braunschweig': 'eintracht braunschweig',
  'schalke 04': 'fc schalke 04',
  'hertha bsc': 'hertha bsc',
  'hannover 96': 'hannover 96',
  'saint etienne': 'as saint-etienne',
  'stade de reims': 'stade reims',
  montpellier: 'montpellier hsc',
  'le mans': 'le mans fc',
  sochaux: 'fc sochaux-montbeliard',
  valenciennes: 'valenciennes fc',
  'quevilly rouen': 'quevilly - rouen metropole',
  'paris 13 atletico': 'paris 13 atletico',
  'deportivo la coruna': 'rc deportivo de la coruna',
  'sporting gijon': 'sporting de gijon',
  'racing santander': 'racing de santander',
  'racing ferrol': 'racing club ferrol',
  cadiz: 'cadiz cf',
  almeria: 'ud almeria',
  granada: 'granada cf',
  zaragoza: 'real zaragoza',
  malaga: 'malaga cf',
  tenerife: 'cd tenerife',
  'sheffield wed': 'sheffield wednesday',
  'west brom': 'west bromwich albion',
  qpr: 'queens park rangers',
  'mk dons': 'milton keynes dons',
  'afc wimbledon': 'wimbledon',
  bolton: 'bolton wanderers',
  wycombe: 'wycombe wanderers',
  peterborough: 'peterborough united',
  rotherham: 'rotherham united',
  barnsley: 'barnsley',
  blackpool: 'blackpool',
  charlton: 'charlton athletic',
  reading: 'reading',
  wigan: 'wigan athletic',
  huddersfield: 'huddersfield town',
  stockport: 'stockport county',
  'leyton orient': 'leyton orient',
  stevenage: 'stevenage',
  exeter: 'exeter city',
  burton: 'burton albion',
  lincoln: 'lincoln city',
  mansfield: 'mansfield town',
  northampton: 'northampton town',
  shrewsbury: 'shrewsbury town',
  cambridge: 'cambridge united',
  crawley: 'crawley town',
  'bristol rovers': 'bristol rovers',
};

function stripWikiMarkup(raw) {
  if (!raw) return '';
  let s = raw;
  s = s.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  s = s.replace(/<ref[^>]*\/>/gi, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/\{\{flagicon\|([A-Z]{3})[^}]*\}\}/gi, '');
  s = s.replace(/\{\{sortname\|([^|}]+)\|([^|}]+)(?:\|[^}]*)?\}\}/gi, '$1 $2');
  s = s.replace(/\{\{sort\|[^|}]+\|([^}]+)\}\}/gi, '$1');
  s = s.replace(/\{\{nts\|([^}]+)\}\}/gi, '$1');
  s = s.replace(/\{\{efn[^}]*\}\}/gi, '');
  for (let pass = 0; pass < 3; pass++) {
    s = s.replace(/\{\{(?:nobreak|nowrap|small|Abbr|abbr)\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}/gi, '$1');
  }
  s = s.replace(/\{\{[^}]*\}\}/g, '');
  s = s.replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1');
  s = s.replace(/''+/g, '');
  s = s.replace(/\[[^\]]*\]/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

function extractFlagNationality(raw) {
  const m = raw.match(/\{\{flagicon\|([A-Z]{3})/i);
  if (!m) return 'Europe';
  return FLAG_TO_COUNTRY[m[1].toUpperCase()] || m[1].toUpperCase();
}

function parseWikiTableRows(tableText) {
  const rows = [];
  const rowBlocks = tableText.split(/\n\|-\s*/);
  const activeRowspans = {};

  for (const block of rowBlocks.slice(1)) {
    if (!block.trim()) continue;
    const rawTokens = [];
    for (const line of block.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('!') || trimmed.startsWith('|}')) continue;
      if (trimmed.startsWith('|')) {
        for (const p of trimmed.slice(1).split('||')) {
          rawTokens.push(p);
        }
      }
    }
    if (rawTokens.length === 0) continue;

    const row = [];
    let colIdx = 0;
    let tokIdx = 0;
    while (tokIdx < rawTokens.length || activeRowspans[colIdx]) {
      if (activeRowspans[colIdx] && activeRowspans[colIdx].remaining > 0) {
        row.push(activeRowspans[colIdx].value);
        activeRowspans[colIdx].remaining -= 1;
        if (activeRowspans[colIdx].remaining === 0) delete activeRowspans[colIdx];
        colIdx += 1;
        continue;
      }
      if (tokIdx >= rawTokens.length) break;
      let cell = rawTokens[tokIdx++];
      let rowspan = 1;
      const attrMatch = cell.match(
        /^\s*((?:align|style|class|width|rowspan|colspan|scope|nowrap|data-sort-value)[^|]*)\|(.*)$/i
      );
      if (attrMatch) {
        const attrs = attrMatch[1];
        cell = attrMatch[2];
        const rsMatch = attrs.match(/rowspan\s*=\s*"?(\d+)"?/i);
        if (rsMatch) rowspan = parseInt(rsMatch[1], 10);
      }
      if (rowspan > 1) {
        activeRowspans[colIdx] = { remaining: rowspan - 1, value: cell };
      }
      row.push(cell);
      colIdx += 1;
    }

    if (row.length >= 2) rows.push(row);
  }
  return rows;
}

function extractHeaderCols(tableText) {
  const blocks = tableText.split(/\n\|-\s*/);
  const headerBlock = blocks.find((b) => /\n?\s*!/.test(b)) || '';
  return headerBlock
    .split('\n')
    .filter((l) => l.trim().startsWith('!'))
    .map((l) => stripWikiMarkup(l.replace(/^!+\s*(?:[^[\]{}|]*\|)?/, '')));
}

async function fetchWikipediaLeagueMetadata(wikiPage, wikiFallback) {
  await sleep(180);
  let fullWt = '';
  for (const page of [wikiPage, wikiFallback].filter(Boolean)) {
    try {
      const encoded = encodeURIComponent(page);
      fullWt = await fetchText(`https://en.wikipedia.org/wiki/${encoded}?action=raw`);
      if (fullWt && fullWt.length > 500) break;
    } catch {
      // Fallback to prior season page
    }
  }
  if (!fullWt) return { managersByTeam: [], stadiumsByTeam: [] };

  const extractAllSections = (regex) => {
    const out = [];
    const lines = fullWt.split('\n');
    let capturing = false;
    let buf = [];
    for (const line of lines) {
      const h = line.match(/^(={2,4})\s*(.*?)\s*\1\s*$/);
      if (h) {
        if (capturing) {
          out.push(buf.join('\n'));
          buf = [];
          capturing = false;
        }
        if (regex.test(h[2])) {
          capturing = true;
        }
      } else if (capturing) {
        buf.push(line);
      }
    }
    if (capturing && buf.length) out.push(buf.join('\n'));
    return out;
  };

  const managersByTeam = [];
  const stadiumsByTeam = [];

  for (const personnelWt of extractAllSections(/personnel/i)) {
    const tables = personnelWt.match(/\{\|\s*class="wikitable[\s\S]*?\n\|\}/g) || [];
    for (const pTable of tables) {
      const headers = extractHeaderCols(pTable);
      let teamColIdx = headers.findIndex((h) => /team|club/i.test(h));
      if (teamColIdx < 0) teamColIdx = 0;
      let managerColIdx = headers.findIndex((h) => /manager|head coach|coach/i.test(h));
      if (managerColIdx < 0) managerColIdx = 2;

      for (const cells of parseWikiTableRows(pTable)) {
        const teamName = stripWikiMarkup(cells[teamColIdx] || cells[0]);
        const managerCell = cells[managerColIdx] || cells[2] || cells[1] || '';
        const managerName = stripWikiMarkup(managerCell)
          .replace(/\(caretaker\)|\(interim\)/gi, '')
          .trim();
        const nat = extractFlagNationality(managerCell);
        if (teamName && managerName && !/^(vacant|tbd)$/i.test(managerName)) {
          managersByTeam.push({ teamName, managerName, nationality: nat });
        }
      }
    }
  }

  for (const stadiumWt of extractAllSections(/(?:stadia|stadiums|teams and locations)/i)) {
    const tables = stadiumWt.match(/\{\|\s*class="wikitable[\s\S]*?\n\|\}/g) || [];
    for (const sTable of tables) {
      const headers = extractHeaderCols(sTable);
      let teamColIdx = headers.findIndex((h) => /team|club/i.test(h));
      if (teamColIdx < 0) teamColIdx = 0;
      let stdColIdx = headers.findIndex((h) => /stadium|venue|ground/i.test(h));
      let capColIdx = headers.findIndex((h) => /capacity/i.test(h));
      if (stdColIdx < 0) stdColIdx = 2;
      if (capColIdx < 0) capColIdx = 3;

      for (const cells of parseWikiTableRows(sTable)) {
        const teamName = stripWikiMarkup(cells[teamColIdx] || cells[0]);
        const stadiumName = stripWikiMarkup(cells[stdColIdx] || cells[2] || '');
        const capStr = stripWikiMarkup(cells[capColIdx] || '').replace(/[^0-9]/g, '');
        const capacity = capStr ? parseInt(capStr, 10) : 0;
        if (teamName && stadiumName) {
          stadiumsByTeam.push({
            teamName,
            stadiumName,
            capacity: capacity >= 1500 && capacity <= 120000 ? capacity : 0,
          });
        }
      }
    }
  }

  return { managersByTeam, stadiumsByTeam };
}

function findBestEntryMatch(clubName, entries, nameGetter = (e) => e.teamName) {
  const norm = normalizeClubKey(clubName);
  const fullLower = cleanFullLower(clubName);

  for (const e of entries) {
    const raw = nameGetter(e);
    const eFull = cleanFullLower(raw);
    if (
      eFull === fullLower ||
      MANUAL_WIKI_ALIASES[eFull] === fullLower ||
      MANUAL_WIKI_ALIASES[fullLower] === eFull
    ) {
      return e;
    }
  }
  for (const e of entries) {
    const eNorm = normalizeClubKey(nameGetter(e));
    if (eNorm && norm && eNorm === norm) return e;
  }
  for (const e of entries) {
    const eNorm = normalizeClubKey(nameGetter(e));
    if (eNorm.length >= 4 && norm.length >= 4 && (eNorm.includes(norm) || norm.includes(eNorm))) {
      return e;
    }
  }
  return null;
}

function mapPosition(rawPos) {
  const p = (rawPos || '').trim().toUpperCase();
  if (p === 'CF') return 'ST';
  if (['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST'].includes(p)) {
    return p;
  }
  return 'CM';
}

function mapTmPosition(posStr, mainPos) {
  const s = `${posStr || ''} ${mainPos || ''}`.toLowerCase();
  if (s.includes('goalkeeper')) return 'GK';
  if (s.includes('centre-back') || s.includes('center-back')) return 'CB';
  if (s.includes('left-back')) return 'LB';
  if (s.includes('right-back')) return 'RB';
  if (s.includes('defensive midfield')) return 'CDM';
  if (s.includes('attacking midfield')) return 'CAM';
  if (s.includes('left midfield')) return 'LM';
  if (s.includes('right midfield')) return 'RM';
  if (s.includes('left winger')) return 'LW';
  if (s.includes('right winger')) return 'RW';
  if (s.includes('centre-forward') || s.includes('striker') || s.includes('second striker')) return 'ST';
  if (s.includes('defender')) return 'CB';
  if (s.includes('attack')) return 'ST';
  return 'CM';
}

const SURNAME_PARTICLES = new Set([
  'de', 'del', 'della', 'di', 'da', 'dos', 'das', 'do', 'van', 'von', 'der', 'den',
  'la', 'le', 'du', 'des', 'el', 'al', 'ben', 'mc', 'mac', 'san', 'st', 'st.', 'o', 'ten',
]);

function stripToLatinText(raw) {
  return (raw || '')
    .replace(/\s*\(\d+\)\s*/g, '')
    .replace(/[^\u0041-\u024F\u1E00-\u1EFF\s'.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePlayerKey(raw) {
  return foldLatinDiacritics(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function resolveTransfermarktFace(player, tmClubId, tmFaceByClubFull, tmFaceByClubLast, tmFaceByFull) {
  const fullKey = normalizePlayerKey(`${player.firstName} ${player.lastName}`);
  const lastKey = normalizePlayerKey(player.lastName);
  const firstInit = normalizePlayerKey(player.firstName).charAt(0);

  if (tmClubId) {
    const exact = tmFaceByClubFull.get(`${tmClubId}::${fullKey}`);
    if (exact) return exact;

    const lastCandidates = tmFaceByClubLast.get(`${tmClubId}::${lastKey}`) || [];
    if (lastCandidates.length > 0) {
      const initAndAge = lastCandidates.find(
        (cand) =>
          (!firstInit || normalizePlayerKey(cand.firstName).startsWith(firstInit)) &&
          Math.abs(cand.age - player.age) <= 2
      );
      if (initAndAge) return initAndAge.url;
      if (lastCandidates.length === 1 && Math.abs(lastCandidates[0].age - player.age) <= 3) {
        return lastCandidates[0].url;
      }
      const closeAge = lastCandidates.find((cand) => Math.abs(cand.age - player.age) <= 1);
      if (closeAge) return closeAge.url;
    }
  }

  const globalCandidates = tmFaceByFull.get(fullKey) || [];
  if (globalCandidates.length > 0) {
    const best =
      globalCandidates.find((cand) => Math.abs(cand.age - player.age) <= 2) ||
      (globalCandidates.length === 1 ? globalCandidates[0] : null);
    if (best) return best.url;
  }

  return undefined;
}

/**
 * Extracts strictly one clean first name and one surname (supporting particles like "de Vrij" / "El Shaarawy").
 */
function extractEaPlayerNames(firstNameRaw, lastNameRaw, commonNameRaw) {
  const common = stripToLatinText(commonNameRaw || '');
  const firstClean = stripToLatinText(firstNameRaw || '');
  const lastClean = stripToLatinText(lastNameRaw || '');

  // If commonName is provided (e.g. "Lamine Yamal", "Rodri", "Raphinha"), prefer it cleanly
  if (common) {
    const toks = common.split(' ').filter(Boolean);
    if (toks.length === 1) {
      return { firstName: '', lastName: toks[0] };
    }
    if (toks.length === 2) {
      return { firstName: toks[0], lastName: toks[1] };
    }
    // Check particle before last token (e.g. "Marcos Llorente", "Carlos Soler", "Van Dijk")
    const first = toks[0];
    if (SURNAME_PARTICLES.has(toks[1].toLowerCase()) && toks.length >= 3) {
      return { firstName: first, lastName: `${toks[1]} ${toks[2]}` };
    }
    return { firstName: first, lastName: toks[toks.length - 1] };
  }

  const fToks = firstClean.split(' ').filter(Boolean);
  const lToks = lastClean.split(' ').filter(Boolean);

  const first = fToks[0] || lToks[0] || 'Player';
  let last = '';
  if (lToks.length === 1) {
    last = lToks[0];
  } else if (lToks.length >= 2) {
    if (SURNAME_PARTICLES.has(lToks[0].toLowerCase())) {
      last = `${lToks[0]} ${lToks[1]}`;
    } else if (SURNAME_PARTICLES.has(lToks[lToks.length - 2].toLowerCase())) {
      last = `${lToks[lToks.length - 2]} ${lToks[lToks.length - 1]}`;
    } else {
      // Primary Iberian/Latin first-surname vs German/Italian surname -> take first token of lastName
      last = lToks[0];
    }
  } else {
    last = fToks[1] || first;
  }

  return { firstName: first, lastName: last };
}

function pickLastNameFromTokens(tokens) {
  if (tokens.length === 0) return 'Player';
  if (tokens.length === 1) return tokens[0];
  const last = tokens[tokens.length - 1];
  const prev = tokens[tokens.length - 2];
  if (tokens.length >= 3 && SURNAME_PARTICLES.has(prev.toLowerCase())) {
    return `${prev} ${last}`;
  }
  return last;
}

function extractNames(shortName, longName) {
  const cleanShort = stripToLatinText(shortName);
  const cleanLong = stripToLatinText(longName);
  const shortTokens = cleanShort.replace(/\./g, '').split(' ').filter(Boolean);
  const longTokens = cleanLong.split(' ').filter(Boolean);
  if (shortTokens.length >= 2) {
    return { firstName: shortTokens[0], lastName: pickLastNameFromTokens(shortTokens.slice(1)) };
  }
  if (longTokens.length >= 2) {
    return { firstName: longTokens[0], lastName: pickLastNameFromTokens(longTokens.slice(1)) };
  }
  const single = cleanShort || cleanLong || 'Player';
  return { firstName: single, lastName: single };
}

function makeShortCode(clubName) {
  const words = clubName
    .replace(/\b(FC|CF|AC|AS|SS|SSC|UD|CD|SD|RC|RCD|CA|1\.|SV|VfB|VfL|TSG|US|UC)\b/gi, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 3) return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
  if (words.length === 2) return (words[0].slice(0, 2) + words[1][0]).toUpperCase();
  return (words[0] || clubName).slice(0, 3).toUpperCase();
}

function fallbackColor(clubName) {
  const palette = [
    ['#1d4ed8', '#ffffff'],
    ['#dc2626', '#ffffff'],
    ['#059669', '#ffffff'],
    ['#ffffff', '#111111'],
    ['#d97706', '#111111'],
    ['#0284c7', '#ffffff'],
    ['#be123c', '#ffffff'],
    ['#0f766e', '#ffffff'],
  ];
  let hash = 0;
  for (const ch of clubName) hash = (hash * 31 + ch.charCodeAt(0)) % palette.length;
  return palette[Math.abs(hash)];
}

function cleanLogoUrl(url) {
  if (!url) return undefined;
  return url.replace('akamaized.net//images', 'akamaized.net/images').split('?')[0];
}

function computeAgeFromDob(dobStr, referenceYear = 2026) {
  if (!dobStr) return 24;
  // Support both YYYY-MM-DD and M/D/YYYY
  let year = NaN;
  const isoMatch = dobStr.match(/^(\d{4})-/);
  const slashMatch = dobStr.match(/(\d{4})/);
  if (isoMatch) year = parseInt(isoMatch[1], 10);
  else if (slashMatch) year = parseInt(slashMatch[1], 10);
  if (!Number.isFinite(year) || year < 1972 || year > 2012) return 24;
  return Math.max(16, Math.min(42, referenceYear - year));
}

function inferClubFormationFromSquad(players) {
  const top15 = [...players].sort((a, b) => b.baselineOvr - a.baselineOvr).slice(0, 15);
  const count = (set) => top15.filter((p) => set.includes(p.primaryPosition)).length;
  const cbs = count(['CB']);
  const fullbacks = count(['LB', 'RB', 'LWB', 'RWB']);
  const cdms = count(['CDM']);
  const cams = count(['CAM']);
  const wingers = count(['LW', 'RW', 'LM', 'RM']);
  const sts = count(['ST']);

  if (cbs >= 4 && fullbacks <= 2) {
    if (cams >= 2 && sts === 1) return '3-4-2-1';
    if (sts >= 2 && wingers <= 2) return '3-5-2';
    return '3-4-3 Flat';
  }
  if (sts >= 2 && cams >= 1 && wingers <= 1) return '4-1-2-1-2 Narrow';
  if (sts >= 2 && wingers >= 2) return '4-4-2 Flat';
  if (cdms >= 2 && cams >= 1) return '4-2-3-1 Wide';
  if (cams >= 1 && wingers >= 2) return '4-3-3 Attack';
  return '4-3-3 Holding';
}

function synthesizeTier3Attributes(pos, ovr) {
  if (pos === 'GK') {
    return { pace: ovr - 16, shooting: ovr - 10, passing: ovr - 6, dribbling: ovr - 2, defending: ovr + 2, physical: ovr };
  }
  if (pos === 'CB') {
    return { pace: ovr - 4, shooting: ovr - 18, passing: ovr - 6, dribbling: ovr - 8, defending: ovr + 3, physical: ovr + 3 };
  }
  if (pos === 'LB' || pos === 'RB') {
    return { pace: ovr + 4, shooting: ovr - 14, passing: ovr - 3, dribbling: ovr - 2, defending: ovr + 1, physical: ovr };
  }
  if (pos === 'CDM') {
    return { pace: ovr - 3, shooting: ovr - 9, passing: ovr + 2, dribbling: ovr, defending: ovr + 3, physical: ovr + 2 };
  }
  if (pos === 'CM' || pos === 'CAM') {
    return { pace: ovr - 1, shooting: ovr - 2, passing: ovr + 3, dribbling: ovr + 2, defending: ovr - 9, physical: ovr - 3 };
  }
  if (pos === 'LW' || pos === 'RW' || pos === 'LM' || pos === 'RM') {
    return { pace: ovr + 5, shooting: ovr - 2, passing: ovr, dribbling: ovr + 3, defending: ovr - 20, physical: ovr - 5 };
  }
  return { pace: ovr + 2, shooting: ovr + 4, passing: ovr - 7, dribbling: ovr + 1, defending: ovr - 24, physical: ovr };
}

function estimatePotential(ovr, age) {
  if (age <= 18) return Math.min(93, Math.max(ovr + 8, ovr + 12));
  if (age <= 20) return Math.min(92, Math.max(ovr + 5, ovr + 9));
  if (age <= 22) return Math.min(91, ovr + 6);
  if (age <= 24) return Math.min(91, ovr + 3);
  if (age <= 26) return Math.min(91, ovr + 1);
  return ovr;
}

function estimateValueEur(ovr, age, pot) {
  const base = Math.pow(Math.max(1, ovr - 50), 3.35) * 420;
  const ageFactor = age <= 21 ? 1.35 : age <= 25 ? 1.18 : age <= 28 ? 1.0 : Math.max(0.28, 1 - (age - 28) * 0.11);
  const potFactor = 1 + Math.max(0, pot - ovr) * 0.04;
  return Math.max(150_000, Math.round((base * ageFactor * potFactor) / 50_000) * 50_000);
}

function mapEaItemToRawPlayer(item, ea26MetaById, defaultCountry) {
  const eaPid = String(item.id);
  const meta26 = ea26MetaById.get(eaPid);
  const primaryPosition = mapPosition(item.position?.shortLabel || 'CM');
  const secondaryPositions = (item.alternatePositions || [])
    .map((ap) => mapPosition(ap.shortLabel))
    .filter((v, idx, arr) => v !== primaryPosition && arr.indexOf(v) === idx)
    .slice(0, 6);

  const ovr = Math.max(50, Math.min(95, Math.round(item.overallRating || 68)));
  const age = computeAgeFromDob(item.birthdate, 2026);
  const pot = Math.max(ovr, meta26?.potential || estimatePotential(ovr, age));
  const s = item.stats || {};
  const stat = (obj, def) => {
    const val = obj?.value ?? obj;
    return Number.isFinite(Number(val)) && Number(val) > 0 ? Math.round(Number(val)) : def;
  };

  const isGk = primaryPosition === 'GK';
  const attrs = isGk
    ? {
        pace: Math.max(40, Math.round((stat(s.sprintSpeed, ovr - 20) + stat(s.reactions, ovr)) / 2)),
        shooting: stat(s.gkKicking, Math.max(50, ovr - 5)),
        passing: stat(s.gkKicking, Math.max(52, ovr - 4)),
        dribbling: stat(s.gkHandling, ovr),
        defending: Math.round((stat(s.gkDiving, ovr) + stat(s.gkReflexes, ovr)) / 2),
        physical: stat(s.gkPositioning, ovr),
      }
    : {
        pace: stat(s.pac, ovr),
        shooting: stat(s.sho, Math.max(40, ovr - 8)),
        passing: stat(s.pas, Math.max(45, ovr - 4)),
        dribbling: stat(s.dri, Math.max(45, ovr - 3)),
        defending: stat(s.def, Math.max(35, ovr - 12)),
        physical: stat(s.phy, Math.max(48, ovr - 3)),
      };

  const playStyles = [];
  const seenPs = new Set();
  for (const ab of item.playerAbilities || []) {
    const psId = TRAIT_TO_PLAYSTYLE[ab.label];
    if (psId && !seenPs.has(psId)) {
      seenPs.add(psId);
      const isPlus = ab.type?.id === 'playStylePlus' || /plus/i.test(ab.type?.label || '');
      playStyles.push({ id: psId, level: isPlus ? 'Plus' : 'Base' });
    }
    if (playStyles.length >= 5) break;
  }

  const { firstName, lastName } = extractEaPlayerNames(
    item.firstName,
    item.lastName,
    item.commonName
  );
  const valueEur = meta26?.valueEur || estimateValueEur(ovr, age, pot);
  const wageWeekly =
    meta26?.wageEur > 0
      ? meta26.wageEur
      : Math.max(2000, Math.round((Math.pow(Math.max(1, ovr - 55), 2.15) * 180) / 500) * 500);
  const validUntil = meta26?.validUntil >= 2027 ? meta26.validUntil : 2029;
  const bodyRaw = meta26?.bodyType || '';

  return {
    id: `real-p-${eaPid}`,
    firstName,
    lastName,
    age,
    nationality: stripToLatinText(item.nationality?.label || defaultCountry) || defaultCountry,
    heightCm: Math.round(item.height || 180),
    weightKg: Math.round(item.weight || 75),
    preferredFoot: item.preferredFoot === 2 ? 'Left' : 'Right',
    weakFoot: Math.max(1, Math.min(5, Math.round(item.weakFootAbility || 3))),
    skillMoves: Math.max(1, Math.min(5, Math.round(item.skillMoves || 3))),
    bodyType: bodyRaw.includes('Lean') ? 'Lean' : bodyRaw.includes('Stocky') ? 'Stocky' : 'Average',
    baselineOvr: ovr,
    potential: pot,
    primaryPosition,
    secondaryPositions,
    attributes: attrs,
    playStyles,
    valueEur,
    wageWeekly,
    contractYearsLeft: Math.max(1, Math.min(5, validUntil - 2026)),
    releaseClause: null,
    eaAvatarUrl: item.avatarUrl || undefined,
    faceUrl: item.avatarUrl || undefined,
  };
}

function normClubForDedup(name) {
  return normalizePlayerKey(
    stripToLatinText(name)
      .replace(/\b(fc|cf|ac|as|ss|ssc|sk|jk|bk|if|ik|sv|vfb|vfl|bsc|sl|rsc|krc|kaa|kvc|kv|r|sp|fk|pae|apo|1893|1900|1907|1910|04|05)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

async function main() {
  console.log('1/5 Fetching live EA FC 27 filters & EAFC26 enrichment CSV...');
  const [eaFilters, eaCsv] = await Promise.all([
    fetchJson(EA_FILTERS_URL),
    fetchText(EAFC26_CSV_URL),
  ]);

  // Build lookup by EA player_id from EAFC26 CSV for contracts/values/potential enrichment
  const ea26MetaById = new Map();
  {
    const lines = eaCsv.split(/\r?\n/);
    const hdr = parseCsvLine(lines[0]);
    const col = (n) => hdr.indexOf(n);
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const c = parseCsvLine(line);
      const pid = String(Math.round(Number(c[col('player_id')] || 0)));
      if (!pid || pid === '0') continue;
      ea26MetaById.set(pid, {
        potential: Math.round(Number(c[col('potential')] || 0)),
        valueEur: Math.round(Number(c[col('value_eur')] || 0)),
        wageEur: Math.round(Number(c[col('wage_eur')] || 0)),
        validUntil: Math.round(Number(c[col('club_contract_valid_until_year')] || 0)),
        bodyType: c[col('body_type')] || '',
      });
    }
  }

  console.log('2/5 Fetching Transfermarkt club logos, portraits & Tier-3 rosters...');
  const [tmDetailsCsv, tmCompCsv, tmMvCsv, tmProfilesCsv] = await Promise.all([
    fetchText(TM_TEAM_DETAILS_URL),
    fetchText(TM_TEAM_COMP_SEASONS_URL),
    fetchText(TM_PLAYER_MV_URL),
    fetchText(TM_PLAYER_PROFILES_URL),
  ]);

  const tmClubLogoEntries = [];
  const tmClubLogoById = new Map();
  {
    const lines = tmDetailsCsv.split(/\r?\n/);
    const hdr = parseCsvLine(lines[0]);
    const iId = hdr.indexOf('club_id');
    const iName = hdr.indexOf('club_name');
    const iLogo = hdr.indexOf('logo_url');
    const iCountry = hdr.indexOf('country_name');
    const iComp = hdr.indexOf('competition_id');
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i]) continue;
      const c = parseCsvLine(lines[i]);
      const cid = c[iId];
      const logo = cleanLogoUrl(c[iLogo]);
      const name = (c[iName] || '').replace(/\s*\(\d+\)\s*$/, '').trim();
      if (!cid || !logo) continue;
      tmClubLogoById.set(cid, { cid, name, logo, country: c[iCountry], compId: c[iComp] });
      if (!name.toLowerCase().includes('u18') && !name.toLowerCase().includes('u19') && !name.toLowerCase().includes('under')) {
        tmClubLogoEntries.push({ cid, teamName: name, logo, country: c[iCountry], compId: c[iComp] });
      }
    }
  }

  const tmSeasonClubsByComp = new Map();
  const tmAllClubEntries = [];
  {
    const lines = tmCompCsv.split(/\r?\n/);
    const hdr = parseCsvLine(lines[0]);
    const iSeason = hdr.indexOf('season_id');
    const iComp = hdr.indexOf('competition_id');
    const iClub = hdr.indexOf('club_id');
    const iTeam = hdr.indexOf('team_name');
    const iMgr = hdr.indexOf('season_manager_manager_name');

    const targetTmComps = new Set(TARGET_LEAGUES.map((l) => l.tmCompId));
    const seen = new Set();
    const entries2024 = [];

    for (let i = 1; i < lines.length; i++) {
      if (!lines[i]) continue;
      const c = parseCsvLine(lines[i]);
      const season = c[iSeason];
      if (season !== '2025' && season !== '2024') continue;
      const compId = c[iComp];
      if (!targetTmComps.has(compId)) continue;
      const clubId = c[iClub];
      const teamName = c[iTeam]?.trim();
      if (!clubId || !teamName) continue;

      const logo =
        tmClubLogoById.get(clubId)?.logo ||
        `https://tmssl.akamaized.net/images/wappen/head/${clubId}.png`;
      const entry = {
        clubId,
        compId,
        teamName,
        managerName: c[iMgr]?.trim() || '',
        logo,
      };
      if (season === '2025') {
        const key = `${compId}::${clubId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!tmSeasonClubsByComp.has(compId)) tmSeasonClubsByComp.set(compId, []);
        tmSeasonClubsByComp.get(compId).push(entry);
        tmAllClubEntries.push(entry);
      } else {
        entries2024.push(entry);
      }
    }

    for (const entry of entries2024) {
      if ((tmSeasonClubsByComp.get(entry.compId)?.length ?? 0) > 0 && entry.compId !== 'SE1') {
        continue;
      }
      const key = `${entry.compId}::${entry.clubId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!tmSeasonClubsByComp.has(entry.compId)) tmSeasonClubsByComp.set(entry.compId, []);
      tmSeasonClubsByComp.get(entry.compId).push(entry);
      tmAllClubEntries.push(entry);
    }
  }

  const tmMvByPlayerId = new Map();
  {
    const lines = tmMvCsv.split(/\r?\n/);
    const hdr = parseCsvLine(lines[0]);
    const iPid = hdr.indexOf('player_id');
    const iVal = hdr.indexOf('value');
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i]) continue;
      const c = parseCsvLine(lines[i]);
      const val = Number(c[iVal]);
      if (Number.isFinite(val) && val > 0) tmMvByPlayerId.set(c[iPid], Math.round(val));
    }
  }

  // Index ALL TM season clubs (for Tier 3 + Eredivisie NL1 + hybrid missing Tier-1 slots)
  const tmLeagueByClubId = new Map();
  for (const l of TARGET_LEAGUES) {
    for (const c of tmSeasonClubsByComp.get(l.tmCompId) || []) {
      if (!tmLeagueByClubId.has(c.clubId)) {
        tmLeagueByClubId.set(c.clubId, { ...c, leagueId: l.id, country: l.country, tier: l.tier });
      }
    }
  }

  const tmFaceByClubFull = new Map();
  const tmFaceByClubLast = new Map();
  const tmFaceByFull = new Map();
  const tmPlayersByClubId = new Map();
  const tmFreeAgentCandidates = [];
  {
    const lines = tmProfilesCsv.split(/\r?\n/);
    const hdr = parseCsvLine(lines[0]);
    const iPid = hdr.indexOf('player_id');
    const iName = hdr.indexOf('player_name');
    const iImg = hdr.indexOf('player_image_url');
    const iDob = hdr.indexOf('date_of_birth');
    const iHeight = hdr.indexOf('height');
    const iCit = hdr.indexOf('citizenship');
    const iPos = hdr.indexOf('position');
    const iMainPos = hdr.indexOf('main_position');
    const iFoot = hdr.indexOf('foot');
    const iClubId = hdr.indexOf('current_club_id');
    const iClubName = hdr.indexOf('current_club_name');
    const iExp = hdr.indexOf('contract_expires');

    for (let i = 1; i < lines.length; i++) {
      if (!lines[i]) continue;
      const c = parseCsvLine(lines[i]);
      const cid = c[iClubId];
      const cname = (c[iClubName] || '').trim().toLowerCase();
      const rawImg = c[iImg] || '';
      const validImg =
        rawImg.startsWith('http') && !rawImg.includes('default.jpg') ? rawImg : undefined;
      const tmAge = computeAgeFromDob(c[iDob], 2026);

      if (validImg && c[iName]) {
        const cleanNames = extractNames(c[iName], c[iName]);
        const fullKey = normalizePlayerKey(`${cleanNames.firstName} ${cleanNames.lastName}`);
        const rawFullKey = normalizePlayerKey(stripToLatinText(c[iName]));
        const lastKey = normalizePlayerKey(cleanNames.lastName);

        if (cid) {
          if (fullKey && !tmFaceByClubFull.has(`${cid}::${fullKey}`)) {
            tmFaceByClubFull.set(`${cid}::${fullKey}`, validImg);
          }
          if (rawFullKey && !tmFaceByClubFull.has(`${cid}::${rawFullKey}`)) {
            tmFaceByClubFull.set(`${cid}::${rawFullKey}`, validImg);
          }
          if (lastKey) {
            const lk = `${cid}::${lastKey}`;
            if (!tmFaceByClubLast.has(lk)) tmFaceByClubLast.set(lk, []);
            tmFaceByClubLast.get(lk).push({ url: validImg, firstName: cleanNames.firstName, age: tmAge });
          }
        }
        if (fullKey) {
          if (!tmFaceByFull.has(fullKey)) tmFaceByFull.set(fullKey, []);
          tmFaceByFull.get(fullKey).push({ url: validImg, age: tmAge, clubId: cid });
        }
      }

      const isTmFreeAgent = cid === '515' || cname === 'without club';
      const tmLeagueInfo = tmLeagueByClubId.get(cid);
      if (!tmLeagueInfo && !isTmFreeAgent) continue;

      const pid = c[iPid];
      const mv = tmMvByPlayerId.get(pid) || (isTmFreeAgent ? 0 : 125_000);
      if (isTmFreeAgent && (tmAge < 18 || tmAge > 36 || (!validImg && mv < 250_000))) continue;

      const pos = mapTmPosition(c[iPos], c[iMainPos]);
      const age = tmAge;
      const tier = tmLeagueInfo?.tier ?? 1;
      const maxTmOvr = tier === 1 ? 76 : tier === 2 ? 73 : 71;
      const mvBoost = Math.min(16, Math.floor(Math.log10(Math.max(50_000, mv)) * 2.3 - 10));
      const ovr = Math.max(57, Math.min(maxTmOvr, 59 + mvBoost));
      const pot = age <= 21 ? Math.min(84, ovr + 10) : age <= 25 ? Math.min(79, ovr + 4) : ovr;
      const { firstName, lastName } = extractNames(c[iName], c[iName]);
      if (!firstName || !lastName || firstName === 'Player') continue;
      const rawExp = c[iExp] || '2028';
      const expYear = parseInt(rawExp.slice(0, 4), 10);
      const contractYearsLeft = isTmFreeAgent
        ? 0
        : Number.isFinite(expYear)
          ? Math.max(1, Math.min(5, expYear - 2026))
          : 2;
      const hRaw = Number(c[iHeight]);
      const heightCm = Number.isFinite(hRaw) && hRaw >= 155 && hRaw <= 210 ? Math.round(hRaw) : 180;

      const playerObj = {
        id: isTmFreeAgent ? `fa-p-${pid}` : `tm-p-${pid}`,
        firstName,
        lastName,
        age,
        nationality: stripToLatinText(c[iCit] || tmLeagueInfo?.country || 'International') || 'International',
        heightCm,
        weightKg: 75,
        preferredFoot: c[iFoot] === 'left' ? 'Left' : 'Right',
        weakFoot: 3,
        skillMoves: pos === 'GK' ? 1 : 3,
        bodyType: 'Average',
        baselineOvr: ovr,
        potential: pot,
        primaryPosition: pos,
        secondaryPositions: [],
        attributes: synthesizeTier3Attributes(pos, ovr),
        playStyles: [],
        valueEur: mv || 250_000,
        wageWeekly: Math.max(1500, Math.round((ovr - 50) * 350)),
        contractYearsLeft,
        releaseClause: null,
        faceUrl: validImg,
        rawTmName: stripToLatinText(c[iName] || ''),
      };

      if (isTmFreeAgent) {
        tmFreeAgentCandidates.push(playerObj);
      } else {
        if (!tmPlayersByClubId.has(cid)) tmPlayersByClubId.set(cid, []);
        tmPlayersByClubId.get(cid).push(playerObj);
      }
    }
  }

  // --- 3/5 Pull full live EA FC 27 men's index + per-league club rosters ---
  console.log('3/5 Pulling live FC 27 men index & club squads from EA ratings feed...');
  const eaGlobalByName = new Map();
  {
    const firstPage = await fetchJson(`${EA_PLAYERS_BASE}?locale=en&gender=0&limit=100&offset=0`);
    const totalEaMen = Math.min(18000, Number(firstPage.totalItems || 0));
    const pageOffsets = [];
    for (let off = 100; off < totalEaMen; off += 100) pageOffsets.push(off);
    const otherPages = await mapWithConcurrency(pageOffsets, 10, (off) =>
      fetchJson(`${EA_PLAYERS_BASE}?locale=en&gender=0&limit=100&offset=${off}`).catch(() => ({ items: [] }))
    );
    const allEaItems = [firstPage, ...otherPages].flatMap((p) => p.items || []);
    for (const item of allEaItems) {
      const ovr = Number(item.overallRating || 0);
      const full1 = normalizePlayerKey(`${stripToLatinText(item.firstName)} ${stripToLatinText(item.lastName)}`);
      const ext = extractEaPlayerNames(item.firstName, item.lastName, item.commonName);
      const full2 = normalizePlayerKey(`${ext.firstName} ${ext.lastName}`);
      const comm = item.commonName ? normalizePlayerKey(stripToLatinText(item.commonName)) : '';
      for (const k of [full1, full2, comm]) {
        if (!k) continue;
        const prev = eaGlobalByName.get(k);
        if (!prev || ovr > Number(prev.overallRating || 0)) {
          eaGlobalByName.set(k, item);
        }
      }
    }
    console.log(`   -> Indexed ${allEaItems.length} live EA FC 27 players (${eaGlobalByName.size} name keys).`);
  }

  const eaTeamGroupsById = new Map(
    (eaFilters.teamGroups || []).map((g) => [String(g.id), g])
  );

  const eaLeagueFetchTasks = [];
  for (const leagueCfg of TARGET_LEAGUES.filter((l) => l.eaLeagueId !== null)) {
    const group = eaTeamGroupsById.get(String(leagueCfg.eaLeagueId));
    for (const tm of group?.teams || []) {
      eaLeagueFetchTasks.push({ leagueCfg, eaTeam: tm });
    }
  }
  console.log(`   -> Fetching ${eaLeagueFetchTasks.length} live FC 27 club squads across ${TARGET_LEAGUES.filter((l) => l.eaLeagueId !== null).length} EA leagues...`);

  const eaFetchedClubs = await mapWithConcurrency(
    eaLeagueFetchTasks,
    8,
    async ({ leagueCfg, eaTeam }) => {
      const payload = await fetchJson(
        `${EA_PLAYERS_BASE}?locale=en&gender=0&limit=60&team=${eaTeam.id}`
      );
      const items = payload.items || [];
      const realName = EA_CLUB_NAME_MAP[eaTeam.label] || eaTeam.label;
      const canonicalId =
        EA_CLUB_CANONICAL_ID_MAP[String(eaTeam.id)] || `real-club-${eaTeam.id}`;
      const players = items.map((item) => mapEaItemToRawPlayer(item, ea26MetaById, leagueCfg.country));

      return {
        id: canonicalId,
        eaClubId: String(eaTeam.id),
        eaLogoUrl: eaTeam.imageUrl,
        name: realName,
        leagueId: leagueCfg.id,
        players,
      };
    }
  );

  // --- 4/5 Fetch Wikipedia 2026-27 (fallback 2025-26) managers & stadiums ---
  console.log('4/5 Fetching Wikipedia managers & stadiums...');
  const wikiCache = new Map();
  for (const l of TARGET_LEAGUES) {
    if (wikiCache.has(l.wikiPage)) continue;
    console.log(`   -> ${l.wikiPage}`);
    wikiCache.set(l.wikiPage, await fetchWikipediaLeagueMetadata(l.wikiPage, l.wikiFallback));
  }

  console.log('5/5 Extracting club crest palettes & compiling unified FC 27 database...');
  const clubsOutput = [];
  let totalClubs = 0;
  let logosMatched = 0;
  let managersMatched = 0;
  const pngColorQueue = [];

  for (const leagueCfg of TARGET_LEAGUES) {
    const wikiMeta = wikiCache.get(leagueCfg.wikiPage);
    const tmCompClubs = tmSeasonClubsByComp.get(leagueCfg.tmCompId) || [];
    const rosterCap = leagueCfg.tier === 1 ? 23 : leagueCfg.tier === 2 ? 21 : 19;

    const eaClubsInLeague =
      leagueCfg.eaLeagueId !== null
        ? eaFetchedClubs
            .filter((c) => c.leagueId === leagueCfg.id)
            .map((c) => ({ ...c, tmClubEntry: null }))
        : [];

    const usedGlobalEaIds = new Set(
      eaFetchedClubs.flatMap((c) => c.players.map((p) => p.id.replace(/^real-p-/, '')))
    );

    const enrichTmClubWithEa = (tc) => {
      const rawPlayers = tmPlayersByClubId.get(tc.clubId) || [];
      const seenEaIds = new Set();
      const enriched = rawPlayers.map(({ rawTmName, ...tp }) => {
        const k1 = normalizePlayerKey(`${tp.firstName} ${tp.lastName}`);
        const k2 = rawTmName ? normalizePlayerKey(rawTmName) : '';
        const eaHit = eaGlobalByName.get(k1) || eaGlobalByName.get(k2);
        const eaIdStr = eaHit ? String(eaHit.id) : '';
        if (eaHit && !seenEaIds.has(eaIdStr) && !usedGlobalEaIds.has(eaIdStr)) {
          seenEaIds.add(eaIdStr);
          usedGlobalEaIds.add(eaIdStr);
          const mapped = mapEaItemToRawPlayer(eaHit, ea26MetaById, leagueCfg.country);
          return {
            ...mapped,
            contractYearsLeft: tp.contractYearsLeft,
            eaAvatarUrl: mapped.eaAvatarUrl,
            tmFaceUrl: tp.faceUrl,
            faceUrl: mapped.eaAvatarUrl || tp.faceUrl,
          };
        }
        return tp;
      });
      return {
        id: `tm-club-${tc.clubId}`,
        name: tc.teamName,
        players: enriched,
        tmClubEntry: tc,
      };
    };

    let leagueSourceClubs = [];
    if (leagueCfg.eaLeagueId !== null) {
      leagueSourceClubs = [...eaClubsInLeague];
      // Top-5 EA divisions already ship complete 2026-27 squads; only fill missing slots in partial non-Top-5 EA Tier-1 leagues up to targetClubCount
      if (leagueCfg.targetClubCount && leagueSourceClubs.length < leagueCfg.targetClubCount) {
        const eaNormNames = eaClubsInLeague.map((c) => normClubForDedup(c.name));
        for (const tc of tmCompClubs) {
          if (leagueSourceClubs.length >= leagueCfg.targetClubCount) break;
          const tcNorm = normClubForDedup(tc.teamName);
          const alreadyInEa =
            eaNormNames.some(
              (en) => en === tcNorm || (en.length >= 4 && tcNorm.length >= 4 && (en.includes(tcNorm) || tcNorm.includes(en)))
            ) || Boolean(findBestEntryMatch(tc.teamName, eaClubsInLeague.map((c) => ({ teamName: c.name }))));
          if (!alreadyInEa) {
            leagueSourceClubs.push(enrichTmClubWithEa(tc));
          }
        }
      }
    } else {
      const limit = leagueCfg.targetClubCount ?? tmCompClubs.length;
      leagueSourceClubs = tmCompClubs.slice(0, limit).map(enrichTmClubWithEa);
    }

    for (const srcClub of leagueSourceClubs) {
      totalClubs += 1;

      const gks = srcClub.players
        .filter((p) => p.primaryPosition === 'GK')
        .sort((a, b) => b.baselineOvr - a.baselineOvr);
      const out = srcClub.players
        .filter((p) => p.primaryPosition !== 'GK')
        .sort((a, b) => b.baselineOvr - a.baselineOvr);
      let selected = [...gks.slice(0, 2), ...out].slice(0, rosterCap);

      const fallbackPositions = ['GK', 'GK', 'CB', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'CB', 'CM', 'ST'];
      let padIdx = 0;
      while (selected.length < 16) {
        const pos =
          selected.filter((p) => p.primaryPosition === 'GK').length < 2
            ? 'GK'
            : fallbackPositions[padIdx % fallbackPositions.length];
        const ovr = 58 + (padIdx % 4);
        selected.push({
          id: `${srcClub.id}-res-${padIdx}`,
          firstName: 'Academy',
          lastName: `Reserve ${padIdx + 1}`,
          age: 19 + (padIdx % 4),
          nationality: leagueCfg.country,
          heightCm: 179,
          weightKg: 74,
          preferredFoot: 'Right',
          weakFoot: 3,
          skillMoves: pos === 'GK' ? 1 : 2,
          bodyType: 'Average',
          baselineOvr: ovr,
          potential: ovr + 8,
          primaryPosition: pos,
          secondaryPositions: [],
          attributes: synthesizeTier3Attributes(pos, ovr),
          playStyles: [],
          valueEur: 120_000,
          wageWeekly: 1800,
          contractYearsLeft: 2,
          releaseClause: null,
        });
        padIdx += 1;
      }

      selected.sort((a, b) => b.baselineOvr - a.baselineOvr);
      const top14Avg =
        selected.slice(0, 14).reduce((s, p) => s + p.baselineOvr, 0) /
        Math.max(1, Math.min(14, selected.length));
      const prestige = Math.max(54, Math.min(95, Math.round(top14Avg + (leagueCfg.tier === 1 ? 3 : 0))));

      const tmMatch =
        srcClub.tmClubEntry ||
        findBestEntryMatch(srcClub.name, tmCompClubs) ||
        findBestEntryMatch(srcClub.name, tmAllClubEntries) ||
        findBestEntryMatch(srcClub.name, tmClubLogoEntries);

      // Keep real club crests (prefer explicit override or Transfermarkt real crest for unlicensed Serie A clubs!)
      const override = CLUB_META_OVERRIDES[srcClub.name];
      const logoUrl = override?.logoUrl || tmMatch?.logo || srcClub.eaLogoUrl;
      if (logoUrl) logosMatched += 1;

      // Prioritize EA transparent RGBA cutout portraits FIRST, falling back to Transfermarkt
      const tmCid = tmMatch?.clubId || tmMatch?.cid;
      selected = selected.map(({ eaAvatarUrl, tmFaceUrl, rawTmName: _rtn, ...pl }) => {
        const tmFallback =
          tmFaceUrl ||
          resolveTransfermarktFace(pl, tmCid, tmFaceByClubFull, tmFaceByClubLast, tmFaceByFull);
        const primaryFace = eaAvatarUrl || pl.faceUrl || tmFallback;
        const fallbackFaceUrl =
          eaAvatarUrl && tmFallback && tmFallback !== primaryFace ? tmFallback : undefined;
        return {
          ...pl,
          faceUrl: primaryFace,
          ...(fallbackFaceUrl ? { fallbackFaceUrl } : {}),
        };
      });

      const wikiMgr = findBestEntryMatch(srcClub.name, wikiMeta.managersByTeam);
      const tmMgrName = tmMatch?.managerName || '';
      const rawManagerName = wikiMgr?.managerName || tmMgrName || `${srcClub.name} Head Coach`;
      const managerName = stripToLatinText(rawManagerName) || `${srcClub.name} Head Coach`;
      const managerNat = wikiMgr?.nationality || leagueCfg.country;
      if (wikiMgr || tmMgrName) managersMatched += 1;

      const wikiStd = findBestEntryMatch(srcClub.name, wikiMeta.stadiumsByTeam);
      const [fbPrimary, fbSecondary] = fallbackColor(srcClub.name);
      const formation =
        CLUB_FORMATION_OVERRIDES[srcClub.name] || inferClubFormationFromSquad(selected);

      const clubEntry = {
        id: srcClub.id,
        name: srcClub.name,
        shortName: makeShortCode(srcClub.name),
        leagueId: leagueCfg.id,
        logoUrl,
        primaryColor: override?.primary || fbPrimary,
        secondaryColor: override?.secondary || fbSecondary,
        stadiumName: wikiStd?.stadiumName || `${srcClub.name} Stadium`,
        stadiumCapacity:
          wikiStd?.capacity ||
          (leagueCfg.tier === 1 ? 32000 : leagueCfg.tier === 2 ? 18500 : 9500),
        prestige,
        rivalNames: override?.rivals || [],
        manager: {
          name: managerName,
          nationality: managerNat,
          tacticalStyle: prestige >= 82 ? 'Possession' : prestige >= 72 ? 'Gegenpress' : 'Balanced',
          preferredFormation: formation,
        },
        players: selected,
      };
      clubsOutput.push(clubEntry);

      if (!override && logoUrl && logoUrl.endsWith('.png')) {
        pngColorQueue.push({ clubEntry, logoUrl });
      }
    }
  }

  // Extract genuine crest primary & secondary colors for every non-overridden club
  if (pngColorQueue.length > 0) {
    console.log(`   -> Extracting dominant PNG colors for ${pngColorQueue.length} club crests...`);
    let extractedOk = 0;
    await mapWithConcurrency(pngColorQueue, 12, async ({ clubEntry, logoUrl }) => {
      try {
        const buf = await fetchBuffer(logoUrl);
        const colors = extractPngColorsFromBuffer(buf);
        if (colors) {
          clubEntry.primaryColor = colors[0];
          clubEntry.secondaryColor = colors[1];
          extractedOk += 1;
        }
      } catch {
        // Keep fallback color quietly
      }
    });
    console.log(`   -> Extracted real crest palettes for ${extractedOk}/${pngColorQueue.length} clubs.`);
  }

  // Build Real Free Agents list (deduplicated against all assigned club rosters)
  const assignedPlayerKeys = new Set();
  const assignedPlayerIds = new Set();
  for (const club of clubsOutput) {
    for (const p of club.players) {
      assignedPlayerKeys.add(normalizePlayerKey(`${p.firstName} ${p.lastName}`));
      assignedPlayerIds.add(p.id);
    }
  }

  const freeAgentsEnriched = [];
  const seenFreeKeys = new Set();
  for (const fa of tmFreeAgentCandidates) {
    const k1 = normalizePlayerKey(`${fa.firstName} ${fa.lastName}`);
    const k2 = fa.rawTmName ? normalizePlayerKey(fa.rawTmName) : '';
    if (!k1 || assignedPlayerKeys.has(k1) || (k2 && assignedPlayerKeys.has(k2)) || seenFreeKeys.has(k1)) {
      continue;
    }
    const eaHit = eaGlobalByName.get(k1) || (k2 ? eaGlobalByName.get(k2) : undefined);
    const { rawTmName: _rtn, ...faClean } = fa;
    if (eaHit) {
      const mapped = mapEaItemToRawPlayer(eaHit, ea26MetaById, faClean.nationality);
      const eaKey = normalizePlayerKey(`${mapped.firstName} ${mapped.lastName}`);
      if (assignedPlayerIds.has(mapped.id) || assignedPlayerKeys.has(eaKey) || seenFreeKeys.has(eaKey)) {
        continue;
      }
      seenFreeKeys.add(k1);
      seenFreeKeys.add(eaKey);
      const { eaAvatarUrl, ...cleanMapped } = mapped;
      const primaryFace = eaAvatarUrl || faClean.faceUrl;
      const fallbackFaceUrl =
        eaAvatarUrl && faClean.faceUrl && faClean.faceUrl !== primaryFace
          ? faClean.faceUrl
          : undefined;
      freeAgentsEnriched.push({
        ...cleanMapped,
        contractYearsLeft: 0,
        releaseClause: null,
        faceUrl: primaryFace,
        ...(fallbackFaceUrl ? { fallbackFaceUrl } : {}),
      });
    } else if (faClean.baselineOvr >= 61 && faClean.faceUrl) {
      seenFreeKeys.add(k1);
      freeAgentsEnriched.push({
        ...faClean,
        contractYearsLeft: 0,
        releaseClause: null,
      });
    }
  }
  freeAgentsEnriched.sort((a, b) => b.baselineOvr - a.baselineOvr || b.valueEur - a.valueEur);
  const freeAgentsOutput = freeAgentsEnriched.slice(0, 120);

  const db = {
    generatedAt: new Date().toISOString(),
    sources: [
      'EA Sports FC 27 Live Ratings Feed (Dec 2026)',
      'ismailoksuz/EAFC26-DataHub (metadata enrichment)',
      'salimt/football-datasets (TM clubs, portraits & Free Agents)',
      'Wikipedia 2026-27 League Personnel & Stadiums',
    ],
    leagues: TARGET_LEAGUES.map(
      ({ wikiPage: _wp, wikiFallback: _wf, eaLeagueId: _ea, tmCompId: _tm, targetClubCount: _tc, ...rest }) => rest
    ),
    referees: REAL_REFEREES,
    clubs: clubsOutput,
    freeAgents: freeAgentsOutput,
  };

  const outPath = path.resolve(process.cwd(), 'src/data-loader/real-world-db.json');
  fs.writeFileSync(outPath, JSON.stringify(db));
  const totalPlayers = clubsOutput.reduce((s, c) => s + c.players.length, 0);
  const facesMatched = clubsOutput.reduce(
    (s, c) => s + c.players.filter((p) => Boolean(p.faceUrl)).length,
    0
  );
  const eaCutoutCount = clubsOutput.reduce(
    (s, c) => s + c.players.filter((p) => (p.faceUrl || '').includes('pulse.ea.com')).length,
    0
  );
  const sizeMb = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);

  console.log(`\n=== ${db.leagues.length}-LEAGUE LIVE FC 27 REAL-WORLD DB COMPILED ===`);
  console.log(`Leagues    : ${db.leagues.length} (13 countries)`);
  console.log(`Clubs      : ${clubsOutput.length}`);
  console.log(`Logos      : ${logosMatched}/${totalClubs} (${Math.round((logosMatched / totalClubs) * 100)}%)`);
  console.log(`Managers   : ${managersMatched}/${totalClubs} (${Math.round((managersMatched / totalClubs) * 100)}%)`);
  console.log(`Players    : ${totalPlayers} (+${freeAgentsOutput.length} Free Agents)`);
  console.log(`Faces      : ${facesMatched}/${totalPlayers} (${Math.round((facesMatched / totalPlayers) * 100)}%) | EA Cutouts: ${eaCutoutCount}`);
  console.log(`Output     : ${outPath} (${sizeMb} MB)`);

  for (const l of db.leagues) {
    const cnt = clubsOutput.filter((c) => c.leagueId === l.id).length;
    console.log(`  - ${l.country.padEnd(11)} | T${l.tier} | ${l.name.padEnd(30)} | clubs: ${cnt}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
