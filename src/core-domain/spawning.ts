import { computeBaselineOvrFromAttributes } from './growth';
import { selectDatapackArchetype } from './datapack-runtime';
import { ALL_PLAYSTYLE_IDS, PLAYSTYLES_CATALOG } from './playstyles';
import { ROLE_OPTIONS_BY_GROUP, findFormationPreset } from './tactics';
import {
  NATION_YOUTH_RATINGS,
  SCOUT_ECONOMY_TABLE,
  computeHierarchicalProspectPotential,
  createDefaultHoyd,
  generateMonthlyScoutMarket,
  getScoutMonthlyOperatingCost,
  sampleBioTacticalProfile,
} from './youth-scouting';
import {
  Club,
  GrowthProfile,
  Personality,
  Player,
  PlayerAttributes,
  PlayerPlayStyle,
  PlayerRole,
  PlayerSpawnType,
  Position,
  PotentialTag,
  Temper,
  YouthAcademyState,
  YouthProspect,
  YouthScout,
  getPositionGroup,
} from './types';
import { calculateXTV } from './xtv';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rngInt(rngFloat: () => number, min: number, max: number): number {
  return Math.floor(rngFloat() * (max - min + 1)) + min;
}

function rngPick<T>(rngFloat: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rngFloat() * arr.length)];
}

const FIRST_NAMES_BY_REGION: Record<string, string[]> = {
  Italy: ['Marco', 'Lorenzo', 'Matteo', 'Davide', 'Alessandro', 'Federico', 'Nicolo', 'Tommaso', 'Luca', 'Gabriele'],
  England: ['Jude', 'Liam', 'Oliver', 'Harry', 'Callum', 'Ethan', 'Jack', 'Mason', 'Cole', 'Kieran'],
  Spain: ['Pablo', 'Hugo', 'Alvaro', 'Iker', 'Carlos', 'Mateo', 'Javier', 'Marc', 'Daniel', 'Sergio'],
  Germany: ['Lukas', 'Jonas', 'Tim', 'Felix', 'Leon', 'Maximilian', 'Julian', 'Niklas', 'Florian', 'Paul'],
  France: ['Lucas', 'Theo', 'Enzo', 'Raphael', 'Kylian', 'Antoine', 'Hugo', 'Bastien', 'Adrien', 'Noah'],
  DEFAULT: ['Tomas', 'Gabriel', 'Victor', 'Rafael', 'Noah', 'Leo', 'Samuel', 'Adrian', 'Bruno', 'Ivan'],
};

const LAST_NAMES_BY_REGION: Record<string, string[]> = {
  Italy: ['Bellini', 'Conti', 'Moretti', 'Esposito', 'Lombardi', 'Ricci', 'Galli', 'Rinaldi', 'Marchetti', 'Costa'],
  England: ['Bennett', 'Taylor', 'Walker', 'Palmer', 'Wright', 'Cooper', 'Fletcher', 'Ward', 'Clarke', 'Foster'],
  Spain: ['Navarro', 'Ortega', 'Serrano', 'Molina', 'Delgado', 'Castro', 'Rubio', 'Morales', 'Iglesias', 'Blanco'],
  Germany: ['Weber', 'Keller', 'Bauer', 'Richter', 'Hoffmann', 'Wagner', 'Koch', 'Becker', 'Schafer', 'Hartmann'],
  France: ['Laurent', 'Mercier', 'Fournier', 'Lefebvre', 'Girard', 'Morel', 'Rousseau', 'Bernard', 'Faure', 'Chevalier'],
  DEFAULT: ['Silva', 'Santos', 'Vargas', 'Novak', 'Kovac', 'Mendes', 'Ferreira', 'Lindqvist', 'Sorensen', 'Alvarez'],
};

export const SCOUTABLE_COUNTRIES = Object.keys(NATION_YOUTH_RATINGS);

const ALL_GROWTH_PROFILES: GrowthProfile[] = [
  'Default',
  'Explosive Start',
  'Meteoric Peak',
  'Consistent Performer',
  'Complete Technician',
  'Late Bloomer',
];

const SECONDARY_POSITION_MAP: Record<Position, Position[]> = {
  GK: [],
  CB: ['CDM', 'LB', 'RB'],
  LB: ['LWB', 'CB', 'LM'],
  RB: ['RWB', 'CB', 'RM'],
  LWB: ['LB', 'LM', 'LW'],
  RWB: ['RB', 'RM', 'RW'],
  CDM: ['CM', 'CB'],
  CM: ['CDM', 'CAM', 'LM', 'RM'],
  CAM: ['CM', 'LW', 'RW', 'ST'],
  LM: ['LW', 'LWB', 'CM'],
  RM: ['RW', 'RWB', 'CM'],
  LW: ['LM', 'CAM', 'ST'],
  RW: ['RM', 'CAM', 'ST'],
  ST: ['CAM', 'LW', 'RW'],
};

function buildAttributesForOvr(
  posGroup: 'GK' | 'DEF' | 'MID' | 'FWD',
  targetOvr: number,
  rngFloat: () => number
): PlayerAttributes {
  const jitter = () => rngInt(rngFloat, -4, 4);
  if (posGroup === 'GK') {
    return {
      pace: clamp(targetOvr - 4 + jitter(), 38, 94),
      shooting: clamp(targetOvr - 18 + jitter(), 32, 85),
      passing: clamp(targetOvr - 5 + jitter(), 40, 94),
      dribbling: clamp(targetOvr - 12 + jitter(), 35, 88),
      defending: clamp(targetOvr + 3 + jitter(), 45, 96),
      physical: clamp(targetOvr + 1 + jitter(), 42, 95),
    };
  }
  if (posGroup === 'DEF') {
    return {
      pace: clamp(targetOvr - 2 + jitter(), 45, 95),
      shooting: clamp(targetOvr - 14 + jitter(), 34, 86),
      passing: clamp(targetOvr - 3 + jitter(), 44, 94),
      dribbling: clamp(targetOvr - 6 + jitter(), 42, 92),
      defending: clamp(targetOvr + 4 + jitter(), 48, 96),
      physical: clamp(targetOvr + 2 + jitter(), 46, 95),
    };
  }
  if (posGroup === 'MID') {
    return {
      pace: clamp(targetOvr - 2 + jitter(), 45, 95),
      shooting: clamp(targetOvr - 4 + jitter(), 42, 94),
      passing: clamp(targetOvr + 4 + jitter(), 50, 96),
      dribbling: clamp(targetOvr + 3 + jitter(), 48, 96),
      defending: clamp(targetOvr - 5 + jitter(), 40, 92),
      physical: clamp(targetOvr - 3 + jitter(), 42, 94),
    };
  }
  return {
    pace: clamp(targetOvr + 3 + jitter(), 48, 97),
    shooting: clamp(targetOvr + 4 + jitter(), 48, 96),
    passing: clamp(targetOvr - 4 + jitter(), 42, 94),
    dribbling: clamp(targetOvr + 2 + jitter(), 48, 96),
    defending: clamp(targetOvr - 18 + jitter(), 32, 82),
    physical: clamp(targetOvr - 2 + jitter(), 44, 94),
  };
}

function calibrateAttributesToTargetOvr(
  posGroup: 'GK' | 'DEF' | 'MID' | 'FWD',
  attrs: PlayerAttributes,
  targetOvr: number
): PlayerAttributes {
  let current = { ...attrs };
  for (let i = 0; i < 10; i++) {
    const ovr = computeBaselineOvrFromAttributes(posGroup, current);
    if (ovr === targetOvr) break;
    const step = ovr < targetOvr ? 1 : -1;
    current = {
      pace: clamp(current.pace + step, 35, 97),
      shooting: clamp(current.shooting + step, 35, 97),
      passing: clamp(current.passing + step, 35, 97),
      dribbling: clamp(current.dribbling + step, 35, 97),
      defending: clamp(current.defending + step, 35, 97),
      physical: clamp(current.physical + step, 35, 97),
    };
  }
  return current;
}

function pickRandomPlayStyles(
  posGroup: 'GK' | 'DEF' | 'MID' | 'FWD',
  count: number,
  allowPlus: boolean,
  rngFloat: () => number
): PlayerPlayStyle[] {
  const matching = ALL_PLAYSTYLE_IDS.filter((id) => {
    const cat = PLAYSTYLES_CATALOG[id].category;
    if (posGroup === 'GK') return cat === 'Goalkeeper';
    if (posGroup === 'DEF') return cat === 'Defending' || cat === 'Physical' || cat === 'Passing';
    if (posGroup === 'MID') return cat === 'Passing' || cat === 'Ball Control' || cat === 'Defending';
    return cat === 'Scoring' || cat === 'Ball Control' || cat === 'Physical';
  });
  const chosen: PlayerPlayStyle[] = [];
  const used = new Set<string>();
  for (let i = 0; i < count && matching.length > 0; i++) {
    const id = rngPick(rngFloat, matching);
    if (used.has(id)) continue;
    used.add(id);
    chosen.push({
      id,
      level: allowPlus && i === 0 && rngFloat() < 0.25 ? 'Plus' : 'Base',
    });
  }
  return chosen;
}

function buildPreferredRoles(
  posGroup: 'GK' | 'DEF' | 'MID' | 'FWD',
  baselineOvr: number,
  preferredFirstRole?: PlayerRole
): { role: PlayerRole; affinity: 'Familiar' | 'Role+' | 'Role++' }[] {
  const options = ROLE_OPTIONS_BY_GROUP[posGroup];
  const ordered = preferredFirstRole && options.includes(preferredFirstRole)
    ? [preferredFirstRole, ...options.filter((r) => r !== preferredFirstRole)]
    : options;
  return ordered.slice(0, Math.min(3, ordered.length)).map((role, idx) => ({
    role,
    affinity:
      idx === 0 && baselineOvr >= 74
        ? 'Role++'
        : idx <= 1
          ? 'Role+'
          : 'Familiar',
  }));
}

function pickNameForNationality(nationality: string, rngFloat: () => number): { firstName: string; lastName: string } {
  const firsts = FIRST_NAMES_BY_REGION[nationality] ?? FIRST_NAMES_BY_REGION.DEFAULT;
  const lasts = LAST_NAMES_BY_REGION[nationality] ?? LAST_NAMES_BY_REGION.DEFAULT;
  return {
    firstName: rngPick(rngFloat, firsts),
    lastName: rngPick(rngFloat, lasts),
  };
}

function buildSpawnedPlayer(params: {
  id: string;
  clubId: string;
  nationality: string;
  age: number;
  birthDay: number;
  birthMonth: number;
  primaryPosition: Position;
  secondaryPositions: Position[];
  baselineOvr: number;
  potential: number;
  spawnType: PlayerSpawnType;
  originPlayerId: string | null;
  playStyleCount: number;
  allowPlus: boolean;
  preferredRole?: PlayerRole;
  personalityOverride?: Personality;
  leaguePrestige?: number;
  rngFloat: () => number;
}): Player {
  const { firstName, lastName } = pickNameForNationality(params.nationality, params.rngFloat);
  const posGroup = getPositionGroup(params.primaryPosition);
  const bio = sampleBioTacticalProfile(params.primaryPosition, params.rngFloat);
  const baseRawAttrs = buildAttributesForOvr(posGroup, params.baselineOvr, params.rngFloat);
  const rawAttrs: PlayerAttributes = {
    pace: clamp(baseRawAttrs.pace + (bio.attrMods.pace ?? 0), 32, 97),
    shooting: clamp(baseRawAttrs.shooting + (bio.attrMods.shooting ?? 0), 32, 97),
    passing: clamp(baseRawAttrs.passing + (bio.attrMods.passing ?? 0), 32, 97),
    dribbling: clamp(baseRawAttrs.dribbling + (bio.attrMods.dribbling ?? 0), 32, 97),
    defending: clamp(baseRawAttrs.defending + (bio.attrMods.defending ?? 0), 32, 97),
    physical: clamp(baseRawAttrs.physical + (bio.attrMods.physical ?? 0), 32, 97),
  };
  const attrs = calibrateAttributesToTargetOvr(posGroup, rawAttrs, params.baselineOvr);
  const growthProfile = rngPick<GrowthProfile>(params.rngFloat, ALL_GROWTH_PROFILES);
  const personality: Personality =
    params.personalityOverride ??
    rngPick<Personality>(params.rngFloat, [
      'Team Player',
      'Individual',
      'Ultimate Professional',
      'Normal',
    ]);
  const temper = rngPick<Temper>(params.rngFloat, ['Calm', 'Normal', 'Normal', 'Hot Temper']);
  const playStyles = pickRandomPlayStyles(posGroup, params.playStyleCount, params.allowPlus, params.rngFloat);
  const preferredRoles = buildPreferredRoles(posGroup, params.baselineOvr, params.preferredRole);

  const igs = Math.round(
    (attrs.pace + attrs.shooting + attrs.passing + attrs.dribbling + attrs.defending + attrs.physical) * 4.7
  );

  const wageWeekly =
    params.spawnType === 'NEWGEN_ACADEMY'
      ? 650
      : Math.max(1200, Math.round((Math.pow(1.11, params.baselineOvr - 45) * 420) / 100) * 100);

  const player: Player = {
    id: params.id,
    firstName,
    lastName,
    age: params.age,
    nationality: params.nationality,
    heightCm: bio.heightCm,
    weightKg: bio.weightKg,
    preferredFoot: params.rngFloat() < 0.75 ? 'Right' : 'Left',
    weakFoot: rngInt(params.rngFloat, 2, 5) as 2 | 3 | 4 | 5,
    skillMoves: posGroup === 'GK' ? 1 : (rngInt(params.rngFloat, 2, 5) as 2 | 3 | 4 | 5),
    bodyType: bio.bodyType,
    accelerate: bio.accelerate,
    baselineOvr: params.baselineOvr,
    dynamicOvrMod: 0,
    potential: params.potential,
    growthProfile,
    growthProgress: 0,
    recentRatings: [],
    recentMinutes: [],
    primaryPosition: params.primaryPosition,
    secondaryPositions: params.secondaryPositions.slice(0, 6),
    preferredRoles,
    attributes: attrs,
    igs,
    playStyles,
    personality,
    temper,
    morale: rngInt(params.rngFloat, 66, 82),
    fitness: 100,
    sharpness: rngInt(params.rngFloat, 74, 86),
    injuredWeeks: 0,
    injuredDays: 0,
    yellowCardsSeason: 0,
    suspendedMatches: 0,
    clubId: params.clubId,
    wageWeekly,
    contractYearsLeft: rngInt(params.rngFloat, 3, 5),
    releaseClause: null,
    squadRolePromised: params.baselineOvr >= 73 ? 'Rotation' : 'Prospect',
    xtv: 0,
    birthDay: params.birthDay,
    birthMonth: params.birthMonth,
    spawnType: params.spawnType,
    originPlayerId: params.originPlayerId,
    formEma: 6.6,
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

  player.xtv = calculateXTV(player, params.leaguePrestige ?? 75);
  return player;
}

/**
 * FC 27 Potential Tag displayed for players aged <= 21 and baselineOvr >= 60.
 */
export function getPotentialTag(player: Player): PotentialTag | null {
  if (player.age > 21 || player.baselineOvr < 60) return null;
  if (player.potential >= 91) return 'Has Potential to be Special';
  if (player.potential >= 86) return 'Exciting Prospect';
  if (player.potential >= 80) return 'Showing Great Potential';
  return 'At Club Since';
}

/**
 * Generates a Regen replacing a retiring player:
 * - Inherits exact nationality, primaryPosition, secondaryPositions, birthDay, birthMonth
 * - Enforces Title Update 1.0.4 spawn OVR cap [58..78] so 18-year-olds don't debut at 86+ OVR
 */
export function generateRegen(
  retiree: Player,
  targetClubId: string,
  season: number,
  seq: number,
  rngFloat: () => number,
  leaguePrestige = 75
): Player {
  const arch = selectDatapackArchetype(
    'regen',
    getPositionGroup(retiree.primaryPosition),
    rngFloat
  );
  const inheritedPot = clamp(Math.max(retiree.potential, retiree.baselineOvr), 62, 94);
  const rawStartOvr =
    55 + Math.round((inheritedPot - 62) * 0.62) + arch.targetOvrOffset + rngInt(rngFloat, -2, 2);
  const startOvr = clamp(rawStartOvr, 58, 78);

  return buildSpawnedPlayer({
    id: `regen-s${season}-${seq}`,
    clubId: targetClubId,
    nationality: retiree.nationality,
    age: rngInt(rngFloat, 16, 20),
    birthDay: retiree.birthDay ?? rngInt(rngFloat, 1, 28),
    birthMonth: retiree.birthMonth ?? rngInt(rngFloat, 1, 12),
    primaryPosition: retiree.primaryPosition,
    secondaryPositions: [...retiree.secondaryPositions],
    baselineOvr: startOvr,
    potential: Math.max(startOvr + 2, inheritedPot),
    spawnType: 'REGEN',
    originPlayerId: retiree.id,
    playStyleCount: rngInt(rngFloat, 1, 3),
    allowPlus: startOvr >= 74,
    leaguePrestige,
    rngFloat,
  });
}

/**
 * Rare Pregen event (< 2% annual chance) on active elite players (baselineOvr >= 84, age >= 27).
 * Spawns at the same club with strict initial OVR cap [60..74] preventing 98 OVR anomalies.
 */
export function maybeGeneratePregen(
  activePlayer: Player,
  clubId: string,
  season: number,
  seq: number,
  rngFloat: () => number,
  leaguePrestige = 80
): Player | null {
  if (activePlayer.baselineOvr < 84 || activePlayer.age < 27) return null;
  if ((activePlayer.spawnType ?? 'REAL') !== 'REAL') return null;
  if (rngFloat() >= 0.012) return null;

  const inheritedPot = clamp(Math.max(activePlayer.baselineOvr, activePlayer.potential), 84, 95);
  const startOvr = clamp(rngInt(rngFloat, 60, 74), 60, 74);

  return buildSpawnedPlayer({
    id: `pregen-s${season}-${seq}`,
    clubId,
    nationality: activePlayer.nationality,
    age: rngInt(rngFloat, 16, 18),
    birthDay: activePlayer.birthDay ?? rngInt(rngFloat, 1, 28),
    birthMonth: activePlayer.birthMonth ?? rngInt(rngFloat, 1, 12),
    primaryPosition: activePlayer.primaryPosition,
    secondaryPositions: [...activePlayer.secondaryPositions],
    baselineOvr: startOvr,
    potential: inheritedPot,
    spawnType: 'PREGEN',
    originPlayerId: activePlayer.id,
    playStyleCount: rngInt(rngFloat, 1, 3),
    allowPlus: false,
    leaguePrestige,
    rngFloat,
  });
}

function createYouthProspectFromScout(
  scout: YouthScout,
  club: Club,
  foundDate: string,
  seq: number,
  rngFloat: () => number,
  options?: {
    hoydFormation?: string;
    hoydPersonality?: string;
    nationRatingsOverride?: Record<string, number>;
    season?: number;
  }
): { prospect: YouthProspect; updatedScout: YouthScout } {
  const hoydPreset = findFormationPreset(
    options?.hoydFormation ?? club.tactics.formationName ?? '4-3-3 Holding'
  );
  const hoydPositions = hoydPreset.slots.map((s) => s.positionLabel);

  const defaultPool: Position[] =
    scout.targetPositions.length > 0
      ? scout.targetPositions.slice(0, 4)
      : ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];

  // Up to 35% Head of Youth Development formation-position influence when no explicit bias overrides
  const useHoydPos = rngFloat() < 0.35 && hoydPositions.length > 0;
  const primaryPosition = useHoydPos
    ? rngPick(rngFloat, hoydPositions)
    : rngPick(rngFloat, defaultPool);

  const posGroup = getPositionGroup(primaryPosition);
  const rolePool = scout.targetRoles.filter((r) => ROLE_OPTIONS_BY_GROUP[posGroup].includes(r));
  const preferredRole = rolePool.length > 0 ? rngPick(rngFloat, rolePool) : undefined;

  const season = options?.season ?? Number(foundDate.slice(0, 4)) - 2025;
  const { baseOvr, potential, elite1StarTriggered } = computeHierarchicalProspectPotential({
    nation: scout.assignedCountry,
    nationRatingsOverride: options?.nationRatingsOverride,
    juniorCoachingLevel: club.infrastructure.juniorCoachingLevel ?? club.infrastructure.youthLevel,
    youthRecruitmentLevel:
      club.infrastructure.youthRecruitmentLevel ?? club.infrastructure.scoutingLevel,
    youthFacilitiesLevel: club.infrastructure.youthLevel,
    scout,
    clubPrestige: club.prestige,
    season,
    rngFloat,
  });

  const secPool = SECONDARY_POSITION_MAP[primaryPosition] ?? [];
  const secCount = primaryPosition === 'GK' ? 0 : rngInt(rngFloat, 1, Math.min(3, secPool.length));

  const personalityBias: Personality | undefined =
    options?.hoydPersonality === 'Model Citizen' || options?.hoydPersonality === 'Perfectionist'
      ? rngFloat() < 0.55
        ? 'Ultimate Professional'
        : undefined
      : options?.hoydPersonality === 'Team Player' && rngFloat() < 0.5
        ? 'Team Player'
        : undefined;

  const player = buildSpawnedPlayer({
    id: `academy-${foundDate}-${seq}-${Math.floor(rngFloat() * 10000)}`,
    clubId: club.id,
    nationality: scout.assignedCountry,
    age: rngInt(rngFloat, 14, 16),
    birthDay: rngInt(rngFloat, 1, 28),
    birthMonth: rngInt(rngFloat, 1, 12),
    primaryPosition,
    secondaryPositions: secPool.slice(0, secCount),
    baselineOvr: baseOvr,
    potential,
    spawnType: 'NEWGEN_ACADEMY',
    originPlayerId: null,
    playStyleCount: rngInt(rngFloat, 0, 2),
    allowPlus: false,
    preferredRole,
    personalityOverride: personalityBias,
    leaguePrestige: club.prestige,
    rngFloat,
  });

  // Judgement determines accuracy of displayed OVR/Potential estimate bands
  const econ = SCOUT_ECONOMY_TABLE[scout.judgement];
  const ovrError = Math.max(2, 12 - scout.judgement * 2);
  const potError = econ.potBandHalf * 2;

  const updatedScout: YouthScout = elite1StarTriggered
    ? {
        ...scout,
        eliteFindsWindow: {
          season,
          count:
            scout.eliteFindsWindow && season - scout.eliteFindsWindow.season < 3
              ? scout.eliteFindsWindow.count + 1
              : 1,
        },
      }
    : scout;

  return {
    updatedScout,
    prospect: {
      id: player.id,
      player,
      scoutId: scout.id,
      estimatedOvrMin: clamp(player.baselineOvr - Math.floor(ovrError / 2), 38, 78),
      estimatedOvrMax: clamp(player.baselineOvr + Math.ceil(ovrError / 2), 44, 82),
      estimatedPotMin: clamp(player.potential - Math.floor(potError / 2), 45, 92),
      estimatedPotMax: clamp(player.potential + Math.ceil(potError / 2), 52, 95),
      monthsInAcademy: 0,
      foundDate,
      contractType: 'YOUTH_SCHOLAR',
      youthLeagueStats: {
        competition: 'U18_PRIMAVERA',
        appearances: 0,
        starts: 0,
        minutes: 0,
        goals: 0,
        assists: 0,
        ratingSum: 0,
        avgRating: 0,
      },
      unhappiness: 8,
      windowsWaiting: 0,
      poachRisk: false,
    },
  };
}

export function createInitialYouthAcademy(
  club: Club,
  startDate: string,
  rngFloat: () => number,
  clubCountry = 'Italy'
): YouthAcademyState {
  const baseCountries = [clubCountry, 'England', 'Spain'];
  const hoyd = createDefaultHoyd(club, rngFloat);
  let scouts: YouthScout[] = [
    {
      id: 'scout-1',
      name: 'Lorenzo Galli',
      experience: 4,
      judgement: 4,
      assignedCountry: baseCountries[0],
      targetPositions: ['CM', 'CAM', 'ST'],
      targetRoles: ['Playmaker', 'Advanced Forward'],
      active: true,
      hireCost: SCOUT_ECONOMY_TABLE[4].hireCostMin,
      weeklyWage: SCOUT_ECONOMY_TABLE[4].weeklyWage,
      durationMonths: 9,
      monthlyOperatingCost: getScoutMonthlyOperatingCost(4, baseCountries[0], clubCountry),
    },
    {
      id: 'scout-2',
      name: 'Oliver Wright',
      experience: 3,
      judgement: 3,
      assignedCountry: baseCountries[1],
      targetPositions: ['CB', 'LB', 'RB', 'CDM'],
      targetRoles: ['Ball-Playing Defender', 'Fullback'],
      active: true,
      hireCost: SCOUT_ECONOMY_TABLE[3].hireCostMin,
      weeklyWage: SCOUT_ECONOMY_TABLE[3].weeklyWage,
      durationMonths: 9,
      monthlyOperatingCost: getScoutMonthlyOperatingCost(3, baseCountries[1], clubCountry),
    },
    {
      id: 'scout-3',
      name: 'Hugo Navarro',
      experience: 2,
      judgement: 2,
      assignedCountry: baseCountries[2],
      targetPositions: ['LW', 'RW', 'GK'],
      targetRoles: ['Inside Forward', 'Sweeper Keeper'],
      active: true,
      hireCost: SCOUT_ECONOMY_TABLE[2].hireCostMin,
      weeklyWage: SCOUT_ECONOMY_TABLE[2].weeklyWage,
      durationMonths: 9,
      monthlyOperatingCost: getScoutMonthlyOperatingCost(2, baseCountries[2], clubCountry),
    },
  ];

  const prospects: YouthProspect[] = [];
  scouts = scouts.map((s, idx) => {
    const first = createYouthProspectFromScout(s, club, startDate, idx + 1, rngFloat, {
      hoydFormation: hoyd.preferredFormation,
      hoydPersonality: hoyd.personality,
      season: 1,
    });
    prospects.push(first.prospect);
    let currentScout = first.updatedScout;
    if (currentScout.experience >= 4) {
      const second = createYouthProspectFromScout(currentScout, club, startDate, idx + 10, rngFloat, {
        hoydFormation: hoyd.preferredFormation,
        hoydPersonality: hoyd.personality,
        season: 1,
      });
      prospects.push(second.prospect);
      currentScout = second.updatedScout;
    }
    return currentScout;
  });

  const monthKey = startDate.slice(0, 7);
  return {
    scouts,
    prospects,
    hoyd,
    scoutMarket: generateMonthlyScoutMarket(monthKey, rngFloat),
    scoutMarketMonth: monthKey,
    rushHistory: [],
    youthLeagueMatchweek: 0,
    nationYouthRatings: { ...NATION_YOUTH_RATINGS },
  };
}

export function ensureYouthAcademyUpgraded(
  academy: YouthAcademyState,
  club: Club,
  currentDate: string,
  rngFloat: () => number,
  clubCountry = 'Italy'
): YouthAcademyState {
  const monthKey = currentDate.slice(0, 7);
  return {
    ...academy,
    hoyd: academy.hoyd ?? createDefaultHoyd(club, rngFloat),
    scoutMarket:
      academy.scoutMarket && academy.scoutMarketMonth === monthKey
        ? academy.scoutMarket
        : generateMonthlyScoutMarket(monthKey, rngFloat),
    scoutMarketMonth: monthKey,
    rushHistory: academy.rushHistory ?? [],
    youthLeagueMatchweek: academy.youthLeagueMatchweek ?? 0,
    nationYouthRatings: academy.nationYouthRatings ?? { ...NATION_YOUTH_RATINGS },
    scouts: academy.scouts.map((s) => ({
      ...s,
      hireCost: s.hireCost ?? SCOUT_ECONOMY_TABLE[s.experience].hireCostMin,
      weeklyWage: s.weeklyWage ?? SCOUT_ECONOMY_TABLE[s.experience].weeklyWage,
      durationMonths: s.durationMonths ?? 9,
      monthlyOperatingCost:
        s.monthlyOperatingCost ?? getScoutMonthlyOperatingCost(s.experience, s.assignedCountry, clubCountry),
    })),
    prospects: academy.prospects.map((pr) => ({
      ...pr,
      contractType: pr.contractType ?? (pr.player.age >= 18 ? 'PRO_CONTRACT' : 'YOUTH_SCHOLAR'),
      youthLeagueStats: pr.youthLeagueStats ?? {
        competition: 'U18_PRIMAVERA',
        appearances: 0,
        starts: 0,
        minutes: 0,
        goals: 0,
        assists: 0,
        ratingSum: 0,
        avgRating: 0,
      },
    })),
  };
}

/**
 * Monthly Youth Academy scouting & internal development:
 * - Observation capacity per scout strictly depends on `scout.experience` (experience * 2).
 * - Uses FM-style hierarchical NationRating + JuniorCoaching + YouthRecruitment + HOYD bias.
 * - PlayStyles are revealed immediately in scouting reports; PlayStyle+ unlocks dynamically only at OVR >= 80/85.
 */
export function runMonthlyYouthScouting(
  academy: YouthAcademyState,
  club: Club,
  currentDate: string,
  rngFloat: () => number,
  clubCountry = 'Italy',
  season = 1
): YouthAcademyState {
  const upgraded = ensureYouthAcademyUpgraded(academy, club, currentDate, rngFloat, clubCountry);
  const jcLevel = club.infrastructure.juniorCoachingLevel ?? club.infrastructure.youthLevel;

  // 1. Develop existing academy prospects (+ tighten scouting bounds over months via coaches)
  const evolvedProspects: YouthProspect[] = upgraded.prospects.map((pr) => {
    const nextMonths = pr.monthsInAcademy + 1;
    let nextOvr = pr.player.baselineOvr;
    const youthArch = selectDatapackArchetype(
      'youth',
      getPositionGroup(pr.player.primaryPosition),
      rngFloat
    );
    const archDevBoost = youthArch.targetPotentialBoost > 0 ? 0.03 : 0;
    if (nextOvr < pr.player.potential - 4 && rngFloat() < 0.28 + jcLevel * 0.025 + archDevBoost) {
      nextOvr += 1;
    }

    const nextPlayStyles = [...pr.player.playStyles];
    if (nextPlayStyles.length < 3 && rngFloat() < 0.1) {
      const group = getPositionGroup(pr.player.primaryPosition);
      const extra = pickRandomPlayStyles(group, 1, false, rngFloat);
      if (extra[0] && !nextPlayStyles.some((ps) => ps.id === extra[0].id)) {
        nextPlayStyles.push(extra[0]);
      }
    }

    const posGroup = getPositionGroup(pr.player.primaryPosition);
    const updatedAttrs =
      nextOvr > pr.player.baselineOvr
        ? calibrateAttributesToTargetOvr(posGroup, pr.player.attributes, nextOvr)
        : pr.player.attributes;

    const ovrSpread = Math.max(0, pr.estimatedOvrMax - pr.estimatedOvrMin - 2);
    const potSpreadShrink = jcLevel >= 7 ? 3 : 2;
    const potSpread = Math.max(2, pr.estimatedPotMax - pr.estimatedPotMin - potSpreadShrink);

    return {
      ...pr,
      monthsInAcademy: nextMonths,
      estimatedOvrMin: clamp(nextOvr - Math.floor(ovrSpread / 2), 38, nextOvr),
      estimatedOvrMax: clamp(nextOvr + Math.ceil(ovrSpread / 2), nextOvr, 82),
      estimatedPotMin: clamp(pr.player.potential - Math.floor(potSpread / 2), 45, pr.player.potential),
      estimatedPotMax: clamp(pr.player.potential + Math.ceil(potSpread / 2), pr.player.potential, 95),
      player: {
        ...pr.player,
        baselineOvr: nextOvr,
        attributes: updatedAttrs,
        playStyles: nextPlayStyles,
      },
    };
  });

  // 2. Discover new prospects up to each active scout's `experience * 2` slot limit
  let seq = 1;
  const nextScouts: YouthScout[] = [];
  for (const scout of upgraded.scouts) {
    let workingScout: YouthScout = {
      ...scout,
      monthlyOperatingCost: getScoutMonthlyOperatingCost(scout.experience, scout.assignedCountry, clubCountry),
    };
    if (workingScout.active) {
      const scoutCapacity = workingScout.experience * 2;
      const currentForScout = evolvedProspects.filter((p) => p.scoutId === workingScout.id).length;
      if (currentForScout < scoutCapacity && rngFloat() < 0.68) {
        const res = createYouthProspectFromScout(workingScout, club, currentDate, seq++, rngFloat, {
          hoydFormation: upgraded.hoyd?.preferredFormation,
          hoydPersonality: upgraded.hoyd?.personality,
          nationRatingsOverride: upgraded.nationYouthRatings,
          season,
        });
        evolvedProspects.push(res.prospect);
        workingScout = res.updatedScout;
      }
    }
    nextScouts.push(workingScout);
  }

  return {
    ...upgraded,
    scouts: nextScouts,
    prospects: evolvedProspects,
  };
}
