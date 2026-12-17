import { assignFixtureDates } from '../core-domain/calendar';
import { ALL_PLAYSTYLE_IDS } from '../core-domain/playstyles';
import { computeBaselineOvrFromAttributes } from '../core-domain/growth';
import { FORMATION_PRESETS, ROLE_OPTIONS_BY_GROUP, autoPickBestLineup } from '../core-domain/tactics';
import {
  AcceleRATE,
  Club,
  CupCompetition,
  CupRoundMatch,
  Fixture,
  GrowthProfile,
  League,
  Personality,
  Player,
  PlayerAttributes,
  PlayerPlayStyle,
  Position,
  Referee,
  SquadRolePromised,
  Temper,
  WeatherCondition,
  getPositionGroup,
} from '../core-domain/types';
import { calculateXTV } from '../core-domain/xtv';
import { createRng, SeededRng } from '../match-engine/prng';

const FIRST_NAMES = [
  'Kieran', 'Matteo', 'Lukas', 'Tobias', 'Julian', 'Henrik', 'Dario', 'Sander', 'Emil', 'Caleb',
  'Rafael', 'Nils', 'Mikkel', 'Adrian', 'Tomas', 'Bastian', 'Cedric', 'Gael', 'Yannick', 'Elias',
  'Dominic', 'Filip', 'Jonas', 'Oskar', 'Victor', 'Fabian', 'Hugo', 'Leon', 'Damian', 'Robin',
  'Marek', 'Ivan', 'Simon', 'Florian', 'Timo', 'Kasper', 'Ronan', 'Callum', 'Owen', 'Declan',
  'Niklas', 'Stefan', 'Dante', 'Enzo', 'Bruno', 'Tiago', 'Samir', 'Tariq', 'Idris', 'Malik',
];

const LAST_NAMES = [
  'Vance', 'Solari', 'Lindholm', 'Keller', 'Moretti', 'Bergstrom', 'Vestergaard', 'Richter', 'Halvorsen', 'Delgado',
  'Castellano', 'Bauer', 'Nystrom', 'Corbett', 'Novak', 'Albrecht', 'Mercier', 'Gauthier', 'Vermeer', 'Bakker',
  'Kowalski', 'Petrovic', 'Bianchi', 'Conti', 'Hoffmann', 'Zimmermann', 'Madsen', 'Gallagher', 'Brennan', 'Sato',
  'Takahashi', 'Kone', 'Diallo', 'Mensah', 'Borges', 'Teixeira', 'Ferreira', 'Azevedo', 'Lindner', 'Fuchs',
  'Perrin', 'Roux', 'Vargas', 'Montoya', 'Salazar', 'Haddad', 'Khoury', 'Stanton', 'Whitaker', 'Thorne',
];

const NATIONALITIES = [
  'Aurelia', 'Valoria', 'Nordmark', 'Caledon', 'Iberia', 'Gallia', 'Helvetia', 'Danubia', 'Lusitania', 'Vistula',
];

interface LeagueBlueprint {
  id: string;
  name: string;
  shortName: string;
  country: string;
  tier: 1 | 2;
  prestige: number;
  promotionSpots: number;
  relegationSpots: number;
  continentalSpots: number;
  clubs: {
    id: string;
    name: string;
    shortName: string;
    stadium: string;
    primary: string;
    secondary: string;
    prestige: number;
    multiClubGroupId?: string;
  }[];
}

const LEAGUE_BLUEPRINTS: LeagueBlueprint[] = [
  {
    id: 'league-aurelia-1',
    name: 'Aurelia Premier',
    shortName: 'AUP',
    country: 'Aurelia Federation',
    tier: 1,
    prestige: 86,
    promotionSpots: 0,
    relegationSpots: 3,
    continentalSpots: 4,
    clubs: [
      { id: 'club-au1-01', name: 'Crownhaven Athletic', shortName: 'CRA', stadium: 'Sovereign Park', primary: '#2563eb', secondary: '#fde047', prestige: 89, multiClubGroupId: 'mcg-apex' },
      { id: 'club-au1-02', name: 'Ironbridge Rovers', shortName: 'IBR', stadium: 'Foundry Ground', primary: '#dc2626', secondary: '#f8fafc', prestige: 87 },
      { id: 'club-au1-03', name: 'Westgate United', shortName: 'WGU', stadium: 'Westgate Bowl', primary: '#0f766e', secondary: '#f1f5f9', prestige: 85 },
      { id: 'club-au1-04', name: 'Silverlake City', shortName: 'SLC', stadium: 'Mirror Arena', primary: '#0284c7', secondary: '#0f172a', prestige: 86 },
      { id: 'club-au1-05', name: 'Redcliff Wanderers', shortName: 'RCW', stadium: 'Beacon Stadium', primary: '#b91c1c', secondary: '#111827', prestige: 82 },
      { id: 'club-au1-06', name: 'Oakvale FC', shortName: 'OAK', stadium: 'Timberland Field', primary: '#15803d', secondary: '#fef08a', prestige: 81 },
      { id: 'club-au1-07', name: 'Portmoor Albion', shortName: 'PMA', stadium: 'Harbor Docks', primary: '#1d4ed8', secondary: '#ffffff', prestige: 79 },
      { id: 'club-au1-08', name: 'Kingsford Town', shortName: 'KFT', stadium: 'Highland Crown', primary: '#7c3aed', secondary: '#f8fafc', prestige: 78 },
      { id: 'club-au1-09', name: 'Starmont Rangers', shortName: 'STR', stadium: 'Observatory Park', primary: '#ea580c', secondary: '#0f172a', prestige: 77 },
      { id: 'club-au1-10', name: 'Bridgewater FC', shortName: 'BRW', stadium: 'Canal Meadow', primary: '#0369a1', secondary: '#e2e8f0', prestige: 76 },
      { id: 'club-au1-11', name: 'Ashford Harriers', shortName: 'ASH', stadium: 'Ashford Vale', primary: '#9333ea', secondary: '#f8fafc', prestige: 75 },
      { id: 'club-au1-12', name: 'Northwind Thistle', shortName: 'NWT', stadium: 'Gale Terrace', primary: '#0d9488', secondary: '#18181b', prestige: 74 },
      { id: 'club-au1-13', name: 'Brambleton County', shortName: 'BRC', stadium: 'Meadow Lane', primary: '#ca8a04', secondary: '#1e293b', prestige: 73 },
      { id: 'club-au1-14', name: 'Copperhill United', shortName: 'CHU', stadium: 'Quarry Bowl', primary: '#c2410c', secondary: '#fef2f2', prestige: 72 },
      { id: 'club-au1-15', name: 'Millbrook Sporting', shortName: 'MLS', stadium: 'Old Mill Field', primary: '#4f46e5', secondary: '#f8fafc', prestige: 71 },
      { id: 'club-au1-16', name: 'Eastwick Mariners', shortName: 'EWM', stadium: 'Tidewater Ground', primary: '#0891b2', secondary: '#0f172a', prestige: 70 },
    ],
  },
  {
    id: 'league-aurelia-2',
    name: 'Aurelia Division Two',
    shortName: 'AU2',
    country: 'Aurelia Federation',
    tier: 2,
    prestige: 66,
    promotionSpots: 3,
    relegationSpots: 0,
    continentalSpots: 0,
    clubs: [
      { id: 'club-au2-01', name: 'Harborview Argyle', shortName: 'HVA', stadium: 'Old Pier Ground', primary: '#0f766e', secondary: '#fde047', prestige: 69 },
      { id: 'club-au2-02', name: 'Stonebridge Vale', shortName: 'SBV', stadium: 'Archway Park', primary: '#4338ca', secondary: '#ffffff', prestige: 68 },
      { id: 'club-au2-03', name: 'Greenfield Rovers', shortName: 'GFR', stadium: 'Clover Stadium', primary: '#16a34a', secondary: '#ffffff', prestige: 67 },
      { id: 'club-au2-04', name: 'Cinderford City', shortName: 'CFC', stadium: 'Forge Terrace', primary: '#b45309', secondary: '#18181b', prestige: 66 },
      { id: 'club-au2-05', name: 'Larkspur United', shortName: 'LSU', stadium: 'Hilltop Meadow', primary: '#db2777', secondary: '#ffffff', prestige: 65 },
      { id: 'club-au2-06', name: 'Fernwood Athletic', shortName: 'FWA', stadium: 'Woodland Bowl', primary: '#047857', secondary: '#ecfdf5', prestige: 65 },
      { id: 'club-au2-07', name: 'Brightvale Borough', shortName: 'BVB', stadium: 'Suncrest Park', primary: '#eab308', secondary: '#0f172a', prestige: 64 },
      { id: 'club-au2-08', name: 'Greyrock Albion', shortName: 'GRA', stadium: 'Basalt Arena', primary: '#475569', secondary: '#f8fafc', prestige: 63 },
      { id: 'club-au2-09', name: 'Willowbrook Town', shortName: 'WBT', stadium: 'Riverbend Field', primary: '#0284c7', secondary: '#f8fafc', prestige: 63 },
      { id: 'club-au2-10', name: 'Clearwater Wanderers', shortName: 'CWW', stadium: 'Spring Lane', primary: '#06b6d4', secondary: '#0f172a', prestige: 62 },
      { id: 'club-au2-11', name: 'Thornhill Rangers', shortName: 'THR', stadium: 'Briar Ground', primary: '#be123c', secondary: '#f8fafc', prestige: 61 },
      { id: 'club-au2-12', name: 'Mapleford FC', shortName: 'MPF', stadium: 'Redleaf Park', primary: '#dc2626', secondary: '#fef08a', prestige: 61 },
      { id: 'club-au2-13', name: 'Duskwood Sporting', shortName: 'DWS', stadium: 'Twilight Field', primary: '#6d28d9', secondary: '#f8fafc', prestige: 60 },
      { id: 'club-au2-14', name: 'Saltmarsh Mariners', shortName: 'SMM', stadium: 'Estuary Park', primary: '#0e7490', secondary: '#ffffff', prestige: 59 },
      { id: 'club-au2-15', name: 'Cobblegate United', shortName: 'CGU', stadium: 'Old Market Yard', primary: '#9a3412', secondary: '#fef3c7', prestige: 58 },
      { id: 'club-au2-16', name: 'Meadowcrest Rovers', shortName: 'MCR', stadium: 'Valley Green', primary: '#22c55e', secondary: '#0f172a', prestige: 58 },
    ],
  },
  {
    id: 'league-valoria-1',
    name: 'Valoria Primera',
    shortName: 'VLP',
    country: 'Valoria Republic',
    tier: 1,
    prestige: 88,
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 4,
    clubs: [
      { id: 'club-vl1-01', name: 'Solaria Metropolitana', shortName: 'SOL', stadium: 'Estadio Helios', primary: '#f59e0b', secondary: '#0f172a', prestige: 90, multiClubGroupId: 'mcg-apex' },
      { id: 'club-vl1-02', name: 'Costa Dorada FC', shortName: 'CDF', stadium: 'Arena del Mar', primary: '#eab308', secondary: '#1e3a8a', prestige: 88 },
      { id: 'club-vl1-03', name: 'Real Montebello', shortName: 'RMB', stadium: 'Coliseo Blanco', primary: '#e2e8f0', secondary: '#2563eb', prestige: 87 },
      { id: 'club-vl1-04', name: 'Atletico Mirador', shortName: 'ATM', stadium: 'Mirador Norte', primary: '#ef4444', secondary: '#ffffff', prestige: 84 },
      { id: 'club-vl1-05', name: 'Deportivo Alborada', shortName: 'ALB', stadium: 'Nuevo Alba', primary: '#06b6d4', secondary: '#0f172a', prestige: 82 },
      { id: 'club-vl1-06', name: 'Club Sierra Verde', shortName: 'CSV', stadium: 'Monte Verde', primary: '#16a34a', secondary: '#ffffff', prestige: 80 },
      { id: 'club-vl1-07', name: 'Union Puerto Azul', shortName: 'UPA', stadium: 'Bahia Azul', primary: '#0284c7', secondary: '#f8fafc', prestige: 79 },
      { id: 'club-vl1-08', name: 'Estrella del Sur', shortName: 'EDS', stadium: 'Campo Sur', primary: '#a855f7', secondary: '#f8fafc', prestige: 77 },
      { id: 'club-vl1-09', name: 'Valencia Roca', shortName: 'VRC', stadium: 'Estadio Roca', primary: '#f97316', secondary: '#18181b', prestige: 76 },
      { id: 'club-vl1-10', name: 'Racing Marbella Vista', shortName: 'RMV', stadium: 'Vista Parque', primary: '#14b8a6', secondary: '#ffffff', prestige: 75 },
      { id: 'club-vl1-11', name: 'Sporting Brisa', shortName: 'SBR', stadium: 'Viento Arena', primary: '#6366f1', secondary: '#f8fafc', prestige: 74 },
      { id: 'club-vl1-12', name: 'Olivares Balompie', shortName: 'OLB', stadium: 'Campo Olivo', primary: '#65a30d', secondary: '#18181b', prestige: 73 },
    ],
  },
  {
    id: 'league-nordmark-1',
    name: 'Nordmark Oberliga',
    shortName: 'NMO',
    country: 'Nordmark Confederation',
    tier: 1,
    prestige: 84,
    promotionSpots: 0,
    relegationSpots: 0,
    continentalSpots: 4,
    clubs: [
      { id: 'club-nm1-01', name: 'Kaiserturm SV', shortName: 'KSV', stadium: 'Nordarena', primary: '#dc2626', secondary: '#f8fafc', prestige: 89, multiClubGroupId: 'mcg-nord' },
      { id: 'club-nm1-02', name: 'Rheinstahl 09', shortName: 'R09', stadium: 'Stahlwerk Stadion', primary: '#facc15', secondary: '#0f172a', prestige: 87 },
      { id: 'club-nm1-03', name: 'Nordlicht Hamburg', shortName: 'NLH', stadium: 'Elbe Park', primary: '#2563eb', secondary: '#ffffff', prestige: 83 },
      { id: 'club-nm1-04', name: 'Bergstadt Union', shortName: 'BSU', stadium: 'Gipfel Arena', primary: '#10b981', secondary: '#0f172a', prestige: 81 },
      { id: 'club-nm1-05', name: 'Eisenthal Eintracht', shortName: 'ETE', stadium: 'Alpenstadion', primary: '#1e293b', secondary: '#f8fafc', prestige: 80, multiClubGroupId: 'mcg-nord' },
      { id: 'club-nm1-06', name: 'Waldorf Viktoria', shortName: 'WVK', stadium: 'Forstpark', primary: '#9333ea', secondary: '#fef08a', prestige: 78 },
      { id: 'club-nm1-07', name: 'Kielhaven Fortuna', shortName: 'KHF', stadium: 'Fjord Stadion', primary: '#0891b2', secondary: '#ffffff', prestige: 77 },
      { id: 'club-nm1-08', name: 'Sternberg SC', shortName: 'STB', stadium: 'Sternfeld', primary: '#e11d48', secondary: '#f8fafc', prestige: 76 },
      { id: 'club-nm1-09', name: 'Donauwerk Blau', shortName: 'DWB', stadium: 'Fluss Arena', primary: '#1d4ed8', secondary: '#e2e8f0', prestige: 75 },
      { id: 'club-nm1-10', name: 'Grafenau Arminia', shortName: 'GFA', stadium: 'Talblick Park', primary: '#ca8a04', secondary: '#111827', prestige: 74 },
      { id: 'club-nm1-11', name: 'Silberbach 1898', shortName: 'S98', stadium: 'Bachstadion', primary: '#4f46e5', secondary: '#ffffff', prestige: 73 },
      { id: 'club-nm1-12', name: 'Ostmark Kickers', shortName: 'OMK', stadium: 'Grenzfeld', primary: '#ea580c', secondary: '#ffffff', prestige: 72 },
    ],
  },
];

const REFEREE_TEMPLATES: Omit<Referee, 'id'>[] = [
  { name: 'Marcus Sterling', nationality: 'Aurelia', strictness: 0.78, cardThreshold: 1.18, foulTolerance: 1.2 },
  { name: 'Lorenzo Bellini', nationality: 'Valoria', strictness: 1.25, cardThreshold: 0.8, foulTolerance: 0.78 },
  { name: 'Henrik Vester', nationality: 'Nordmark', strictness: 1.0, cardThreshold: 1.0, foulTolerance: 1.0 },
  { name: 'Tomasz Kowal', nationality: 'Vistula', strictness: 1.12, cardThreshold: 0.88, foulTolerance: 0.9 },
  { name: 'Gael Moreau', nationality: 'Gallia', strictness: 0.92, cardThreshold: 1.05, foulTolerance: 1.05 },
  { name: 'Diego Fuentes', nationality: 'Iberia', strictness: 1.28, cardThreshold: 0.76, foulTolerance: 0.75 },
  { name: 'Alistair Reid', nationality: 'Caledon', strictness: 0.72, cardThreshold: 1.24, foulTolerance: 1.22 },
  { name: 'Stefan Gruber', nationality: 'Danubia', strictness: 1.04, cardThreshold: 0.95, foulTolerance: 0.96 },
  { name: 'Niels De Vries', nationality: 'Helvetia', strictness: 0.95, cardThreshold: 1.02, foulTolerance: 1.04 },
  { name: 'Bruno Magalhaes', nationality: 'Lusitania', strictness: 1.18, cardThreshold: 0.84, foulTolerance: 0.85 },
];

const SQUAD_POSITIONS_TEMPLATE: Position[] = [
  'GK', 'GK',
  'CB', 'CB', 'CB', 'CB',
  'LB', 'RB', 'LWB', 'RWB',
  'CDM', 'CDM', 'CM', 'CM', 'CM', 'CAM',
  'LM', 'RM', 'LW', 'RW',
  'ST', 'ST',
];

const SECONDARY_MAP: Record<Position, Position[]> = {
  GK: [],
  CB: ['CDM', 'LB', 'RB'],
  LB: ['LWB', 'LM', 'CB', 'RB'],
  RB: ['RWB', 'RM', 'CB', 'LB'],
  LWB: ['LB', 'LM', 'LW'],
  RWB: ['RB', 'RM', 'RW'],
  CDM: ['CM', 'CB', 'LB', 'RB'],
  CM: ['CDM', 'CAM', 'LM', 'RM'],
  CAM: ['CM', 'LW', 'RW', 'ST', 'LM', 'RM'],
  LM: ['LW', 'LWB', 'CM', 'CAM'],
  RM: ['RW', 'RWB', 'CM', 'CAM'],
  LW: ['LM', 'CAM', 'ST', 'RW'],
  RW: ['RM', 'CAM', 'ST', 'LW'],
  ST: ['CAM', 'LW', 'RW', 'LM'],
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createAttributesForPosition(
  pos: Position,
  targetOvr: number,
  rng: SeededRng
): PlayerAttributes {
  const jitter = () => rng.nextInt(-5, 6);
  const g = getPositionGroup(pos);

  if (g === 'GK') {
    return {
      pace: clamp(targetOvr - 16 + jitter(), 38, 92),
      shooting: clamp(targetOvr - 24 + jitter(), 30, 80),
      passing: clamp(targetOvr - 5 + jitter(), 42, 92),
      dribbling: clamp(targetOvr - 14 + jitter(), 35, 86),
      defending: clamp(targetOvr + 4 + jitter(), 48, 96),
      physical: clamp(targetOvr + 1 + jitter(), 45, 95),
    };
  }
  if (g === 'DEF') {
    const isWing = pos === 'LB' || pos === 'RB' || pos === 'LWB' || pos === 'RWB';
    return {
      pace: clamp(targetOvr + (isWing ? 4 : -4) + jitter(), 44, 96),
      shooting: clamp(targetOvr - 20 + jitter(), 32, 84),
      passing: clamp(targetOvr - 4 + jitter(), 44, 92),
      dribbling: clamp(targetOvr - 6 + jitter(), 42, 91),
      defending: clamp(targetOvr + 4 + jitter(), 50, 96),
      physical: clamp(targetOvr + 2 + jitter(), 48, 95),
    };
  }
  if (g === 'MID') {
    const isDm = pos === 'CDM';
    return {
      pace: clamp(targetOvr - 2 + jitter(), 46, 95),
      shooting: clamp(targetOvr - (isDm ? 10 : 3) + jitter(), 42, 94),
      passing: clamp(targetOvr + 4 + jitter(), 52, 97),
      dribbling: clamp(targetOvr + 2 + jitter(), 50, 96),
      defending: clamp(targetOvr + (isDm ? 4 : -8) + jitter(), 40, 94),
      physical: clamp(targetOvr - 2 + jitter(), 44, 93),
    };
  }
  // FWD
  return {
    pace: clamp(targetOvr + 3 + jitter(), 48, 97),
    shooting: clamp(targetOvr + 4 + jitter(), 52, 97),
    passing: clamp(targetOvr - 6 + jitter(), 44, 93),
    dribbling: clamp(targetOvr + 2 + jitter(), 50, 97),
    defending: clamp(targetOvr - 28 + jitter(), 26, 74),
    physical: clamp(targetOvr - 4 + jitter(), 44, 94),
  };
}

function generatePlayerForClub(
  clubId: string,
  index: number,
  primaryPos: Position,
  clubPrestige: number,
  leaguePrestige: number,
  rng: SeededRng
): Player {
  const isStarterTier = index < 12;
  const age = isStarterTier
    ? rng.nextInt(20, 32)
    : index % 4 === 0
      ? rng.nextInt(17, 20)
      : rng.nextInt(19, 34);

  const ovrSpread = isStarterTier ? rng.nextInt(-3, 4) : rng.nextInt(-9, -2);
  const targetOvr = clamp(clubPrestige - 4 + ovrSpread, 53, 91);
  const attrs = createAttributesForPosition(primaryPos, targetOvr, rng);
  const posGroup = getPositionGroup(primaryPos);
  const baselineOvr = computeBaselineOvrFromAttributes(posGroup, attrs);

  const potentialBoost =
    age <= 20
      ? rng.nextInt(7, 17)
      : age <= 24
        ? rng.nextInt(3, 9)
        : age <= 27
          ? rng.nextInt(0, 4)
          : 0;
  const potential = clamp(baselineOvr + potentialBoost, baselineOvr, 95);

  const growthProfile = rng.pick<GrowthProfile>([
    'Default',
    'Default',
    'Explosive Start',
    'Meteoric Peak',
    'Consistent Performer',
    'Complete Technician',
    'Late Bloomer',
  ]);
  const accelerate = rng.pick<AcceleRATE>(['Controlled', 'Explosive', 'Lengthy']);
  const personality = rng.pick<Personality>([
    'Team Player',
    'Individual',
    'Ultimate Professional',
    'Normal',
  ]);
  const temper = rng.pick<Temper>(['Calm', 'Normal', 'Normal', 'Hot Temper', 'Volcanic']);

  // Up to 6 natural secondary positions
  const pool = SECONDARY_MAP[primaryPos] ?? [];
  const secCount = primaryPos === 'GK' ? 0 : rng.nextInt(1, Math.min(6, pool.length));
  const secondaryPositions = pool.slice(0, secCount);

  const groupRoles = ROLE_OPTIONS_BY_GROUP[posGroup];
  const preferredRoles = groupRoles.slice(0, Math.min(3, groupRoles.length)).map((role, rIdx) => ({
    role,
    affinity: (rIdx === 0 && baselineOvr >= 76 ? 'Role++' : rIdx <= 1 ? 'Role+' : 'Familiar') as
      | 'Familiar'
      | 'Role+'
      | 'Role++',
  }));

  // 0-3 PlayStyles filtered by position
  const categoryPlayStyles = ALL_PLAYSTYLE_IDS.filter((id) => {
    if (posGroup === 'GK') {
      return ['far-throw', 'footwork', 'cross-claimer', 'rush-out', 'far-reach', 'deflector'].includes(id);
    }
    return !['far-throw', 'footwork', 'cross-claimer', 'rush-out', 'far-reach', 'deflector'].includes(id);
  });

  const psCount = baselineOvr >= 80 ? rng.nextInt(2, 3) : baselineOvr >= 70 ? rng.nextInt(1, 2) : rng.chance(0.5) ? 1 : 0;
  const playStyles: PlayerPlayStyle[] = [];
  const pickedPs = new Set<string>();
  for (let i = 0; i < psCount; i++) {
    const id = rng.pick(categoryPlayStyles);
    if (pickedPs.has(id)) continue;
    pickedPs.add(id);
    playStyles.push({
      id,
      level: i === 0 && baselineOvr >= 82 ? 'Plus' : 'Base',
    });
  }

  const squadRolePromised: SquadRolePromised =
    baselineOvr >= clubPrestige - 2
      ? 'Crucial'
      : baselineOvr >= clubPrestige - 6
        ? 'Important'
        : age <= 20
          ? 'Prospect'
          : 'Rotation';

  const wageWeekly = Math.round((Math.pow(Math.max(1, baselineOvr - 45), 2.15) * 42) / 500) * 500;
  const contractYearsLeft = rng.nextInt(1, 5);
  const igs = Math.round(
    (attrs.pace + attrs.shooting + attrs.passing + attrs.dribbling + attrs.defending + attrs.physical) * 4.7
  );

  const player: Player = {
    id: `p-${clubId}-${String(index + 1).padStart(2, '0')}`,
    firstName: rng.pick(FIRST_NAMES),
    lastName: rng.pick(LAST_NAMES),
    age,
    nationality: rng.pick(NATIONALITIES),
    heightCm: posGroup === 'GK' ? rng.nextInt(185, 198) : rng.nextInt(170, 193),
    weightKg: rng.nextInt(67, 89),
    preferredFoot: rng.chance(0.75) ? 'Right' : 'Left',
    weakFoot: rng.nextInt(2, 5) as 2 | 3 | 4 | 5,
    skillMoves: posGroup === 'GK' ? 1 : (rng.nextInt(2, 5) as 2 | 3 | 4 | 5),
    bodyType: rng.pick(['Lean', 'Average', 'Stocky']),
    accelerate,
    baselineOvr,
    dynamicOvrMod: 0,
    potential,
    growthProfile,
    growthProgress: 0,
    recentRatings: [],
    recentMinutes: [],
    primaryPosition: primaryPos,
    secondaryPositions,
    preferredRoles,
    attributes: attrs,
    igs,
    playStyles,
    personality,
    temper,
    morale: rng.nextInt(62, 78),
    fitness: 100,
    sharpness: rng.nextInt(72, 86),
    injuredWeeks: 0,
    injuredDays: 0,
    yellowCardsSeason: 0,
    suspendedMatches: 0,
    clubId,
    wageWeekly: Math.max(1500, wageWeekly),
    contractYearsLeft,
    releaseClause: null,
    squadRolePromised,
    xtv: 0,
    birthDay: rng.nextInt(1, 28),
    birthMonth: rng.nextInt(1, 12),
    spawnType: 'REAL',
    originPlayerId: null,
    formEma: 6.6,
    bookValue: 0,
    annualAmortization: 0,
    joinedDate: `${2021 + rng.nextInt(0, 3)}-07-01`,
    isHomegrown: rng.chance(0.3),
    loyaltyToClub: rng.nextInt(45, 82),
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
  if (rng.chance(0.45)) {
    player.releaseClause = Math.round((player.xtv * (1.28 + rng.nextFloat() * 0.35)) / 100_000) * 100_000;
  }

  return player;
}

/**
 * Circle-method round-robin schedule generator supporting 2, 3, or 4 cycles
 * (e.g. 4 cycles = 36 MW quadruple RR for Ireland; 3 cycles = 33 MW for NI Premiership).
 */
export function generateDoubleRoundRobinFixtures(
  leagueId: string,
  clubIds: string[],
  refereeIds: string[],
  rng: SeededRng,
  cycles: 2 | 3 | 4 = 2,
  mwOffset = 0
): Fixture[] {
  const teams = [...clubIds];
  if (teams.length % 2 === 1) {
    teams.push('__BYE__');
  }
  const n = teams.length;
  const half = n / 2;
  const firstHalfRounds: [string, string][][] = [];

  for (let round = 0; round < n - 1; round++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < half; i++) {
      const home = round % 2 === 0 ? teams[i] : teams[n - 1 - i];
      const away = round % 2 === 0 ? teams[n - 1 - i] : teams[i];
      if (home !== '__BYE__' && away !== '__BYE__') {
        pairs.push([home, away]);
      }
    }
    firstHalfRounds.push(pairs);
    const last = teams.pop()!;
    teams.splice(1, 0, last);
  }

  const weathers: WeatherCondition[] = ['Clear', 'Clear', 'Clear', 'Rain', 'Heavy Rain', 'Snow'];
  const fixtures: Fixture[] = [];

  for (let c = 0; c < cycles; c++) {
    const swapHomeAway = c % 2 === 1;
    firstHalfRounds.forEach((pairs, rIdx) => {
      const mw = mwOffset + c * (n - 1) + rIdx + 1;
      pairs.forEach(([homeClubId, awayClubId], pIdx) => {
        fixtures.push({
          id: `fix-${leagueId}-mw${mw}-${pIdx}`,
          competitionType: 'League',
          competitionId: leagueId,
          matchweek: mw,
          scheduledDate: '2026-08-16',
          homeClubId: swapHomeAway ? awayClubId : homeClubId,
          awayClubId: swapHomeAway ? homeClubId : awayClubId,
          weather: rng.pick(weathers),
          refereeId: rng.pick(refereeIds),
          played: false,
        });
      });
    });
  }

  return fixtures;
}

/**
 * Generates authentic regular-season league schedules respecting national rules:
 * - Ireland Premier & First Division (10 clubs): Quadruple Round-Robin (36 MW)
 * - Northern Ireland Premiership (12 clubs): Triple Round-Robin (33 MW, pre-split)
 * - All others: Double Round-Robin (2 cycles)
 */
export function generateAuthenticLeagueFixtures(
  leagueId: string,
  clubIds: string[],
  refereeIds: string[],
  rng: SeededRng
): Fixture[] {
  if (leagueId === 'league-ireland-premier' || leagueId === 'league-ireland-first') {
    return generateDoubleRoundRobinFixtures(leagueId, clubIds, refereeIds, rng, 4);
  }
  if (leagueId === 'league-nireland-premiership') {
    return generateDoubleRoundRobinFixtures(leagueId, clubIds, refereeIds, rng, 3);
  }
  return generateDoubleRoundRobinFixtures(leagueId, clubIds, refereeIds, rng, 2);
}

export function buildCupFirstRound(
  cupId: string,
  name: string,
  shortName: string,
  clubIds: string[],
  rounds: string[],
  rng: SeededRng
): CupCompetition {
  const shuffled = [...clubIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rng.nextInt(0, i);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const matches: CupRoundMatch[] = [];
  for (let i = 0; i < shuffled.length; i += 2) {
    matches.push({
      id: `${cupId}-r0-m${i / 2}`,
      roundName: rounds[0],
      roundIndex: 0,
      homeClubId: shuffled[i],
      awayClubId: shuffled[i + 1],
      played: false,
    });
  }

  return {
    id: cupId,
    name,
    shortName,
    participatingClubIds: clubIds,
    currentRoundIndex: 0,
    rounds,
    matches,
  };
}

export interface ProceduralWorld {
  leagues: League[];
  cups: CupCompetition[];
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  referees: Record<string, Referee>;
  fixtures: Fixture[];
  totalMatchweeks: number;
}

export function generateProceduralWorld(seed: number): ProceduralWorld {
  const rng = createRng(seed);

  const referees: Record<string, Referee> = {};
  REFEREE_TEMPLATES.forEach((tpl, idx) => {
    const id = `ref-${String(idx + 1).padStart(2, '0')}`;
    referees[id] = { id, ...tpl };
  });
  const refereeIds = Object.keys(referees);

  const leagues: League[] = [];
  const clubs: Record<string, Club> = {};
  const players: Record<string, Player> = {};
  const fixtures: Fixture[] = [];

  for (const lb of LEAGUE_BLUEPRINTS) {
    const leagueClubIds = lb.clubs.map((c) => c.id);

    leagues.push({
      id: lb.id,
      name: lb.name,
      shortName: lb.shortName,
      country: lb.country,
      tier: lb.tier,
      prestige: lb.prestige,
      promotionSpots: lb.promotionSpots,
      relegationSpots: lb.relegationSpots,
      continentalSpots: lb.continentalSpots,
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

    lb.clubs.forEach((cb, clubIdx) => {
      const clubPlayers: Player[] = SQUAD_POSITIONS_TEMPLATE.map((pos, idx) =>
        generatePlayerForClub(cb.id, idx, pos, cb.prestige, lb.prestige, rng)
      );
      for (const p of clubPlayers) {
        players[p.id] = p;
      }

      // Assign local rivalries with adjacent clubs in same league
      const neighborA = lb.clubs[(clubIdx + 1) % lb.clubs.length].id;
      const neighborB = lb.clubs[(clubIdx + 2) % lb.clubs.length].id;

      const preset = FORMATION_PRESETS[clubIdx % FORMATION_PRESETS.length];
      const baseTactics = {
        formationName: preset.name,
        mentality: 'Balanced' as const,
        defensiveLine: 'Balanced' as const,
        pressing: 'Balanced' as const,
        tempo: 'Balanced' as const,
        width: 'Balanced' as const,
        competitionPriority: 'Balanced' as const,
        slots: preset.slots.map((s) => ({ ...s, playerId: null })),
        benchPlayerIds: [],
      };
      const pickedTactics = autoPickBestLineup(clubPlayers, baseTactics);

      const transferBudget =
        Math.round((Math.pow(Math.max(1, cb.prestige - 52), 2.35) * 28_000) / 100_000) * 100_000;
      const weeklyWages = clubPlayers.reduce((s, p) => s + p.wageWeekly, 0);
      const stadiumLevel = clamp(Math.round((cb.prestige - 48) / 5), 2, 9);
      const stadiumCapacity = 8_000 + stadiumLevel * 5_800;

      const boardObjective =
        lb.tier === 2
          ? cb.prestige >= 65
            ? 'Promotion Push'
            : 'Top Half'
          : cb.prestige >= 85
            ? 'Win Title'
            : cb.prestige >= 79
              ? 'Continental Qualification'
              : cb.prestige >= 74
                ? 'Top Half'
                : 'Avoid Relegation';

      clubs[cb.id] = {
        id: cb.id,
        name: cb.name,
        shortName: cb.shortName,
        leagueId: lb.id,
        primaryColor: cb.primary,
        secondaryColor: cb.secondary,
        stadiumName: cb.stadium,
        prestige: cb.prestige,
        manager: {
          name: `Coach ${cb.shortName}`,
          nationality: 'Aurelia',
          tacticalStyle: 'Balanced',
          preferredFormation: preset.name,
        },
        rivalClubIds: [neighborA, neighborB],
        multiClubGroupId: cb.multiClubGroupId,
        recruitmentPolicy: 'STANDARD',
        isInEuropeanCompetition: false,
        marqueeSoldThisWindow: 0,
        boardObjective,
        tactics: pickedTactics,
        infrastructure: {
          trainingLevel: clamp(Math.round((cb.prestige - 48) / 5), 2, 9),
          youthLevel: clamp(Math.round((cb.prestige - 50) / 5), 2, 9),
          scoutingLevel: clamp(Math.round((cb.prestige - 50) / 5), 2, 9),
          stadiumLevel,
          stadiumCapacity,
        },
        finances: {
          balance: Math.round(transferBudget * 1.45),
          transferBudget,
          wageBudgetWeekly: Math.round(weeklyWages * 1.25),
          ticketPrice: lb.tier === 1 ? 36 : 22,
          weeklySponsorIncome: Math.round(cb.prestige * 3_400),
          weeklyTvIncome: lb.tier === 1 ? 260_000 : 85_000,
          seasonGateTotal: 0,
          seasonSponsorTotal: 0,
          seasonTvTotal: 0,
          seasonWagesTotal: 0,
          seasonTransferNet: 0,
          installmentsDue: [],
          seasonAmortizationTotal: 0,
          seasonAgentFeesTotal: 0,
          seasonNetDisposalProfit: 0,
          seasonLuxuryTaxPaid: 0,
          catchmentCap: Math.round(stadiumCapacity * 1.18),
          ledger: [],
        },
        trust: {
          fans: 68,
          dressingRoom: 72,
          board: 70,
        },
      };
    });

    const leagueFixtures = generateDoubleRoundRobinFixtures(lb.id, leagueClubIds, refereeIds, rng);
    fixtures.push(...leagueFixtures);
  }

  // Aurelia National Cup (32 clubs from Aurelia Premier + Div 2)
  const aureliaCupClubs = [
    ...LEAGUE_BLUEPRINTS[0].clubs.map((c) => c.id),
    ...LEAGUE_BLUEPRINTS[1].clubs.map((c) => c.id),
  ];
  const nationalCup = buildCupFirstRound(
    'cup-aurelia-national',
    'Aurelia National Cup',
    'ANC',
    aureliaCupClubs,
    ['Round of 32', 'Round of 16', 'Quarter-Finals', 'Semi-Finals', 'Final'],
    rng
  );

  // Continental Champions Cup (16 top clubs across the 3 Tier 1 leagues)
  const continentalClubs = [
    ...LEAGUE_BLUEPRINTS[0].clubs.slice(0, 6).map((c) => c.id),
    ...LEAGUE_BLUEPRINTS[2].clubs.slice(0, 5).map((c) => c.id),
    ...LEAGUE_BLUEPRINTS[3].clubs.slice(0, 5).map((c) => c.id),
  ];
  const continentalCup = buildCupFirstRound(
    'cup-continental-champions',
    'Continental Champions Cup',
    'CCC',
    continentalClubs,
    ['Round of 16', 'Quarter-Finals', 'Semi-Finals', 'Final'],
    rng
  );

  const totalMatchweeks = 30; // 16-team double round-robin = 30 matchweeks

  const datedFixtures = assignFixtureDates(fixtures, 1);

  return {
    leagues,
    cups: [nationalCup, continentalCup],
    clubs,
    players,
    referees,
    fixtures: datedFixtures,
    totalMatchweeks,
  };
}
