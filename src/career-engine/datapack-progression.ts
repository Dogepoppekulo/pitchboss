import {
  clamp,
  RegenArchetypeTemplate,
  resolveRole,
  RoleFamiliarity,
  SimDatapack,
  YouthArchetypeTemplate,
} from '../match-engine/sim-datapack';

export type ProgressionCohort = 'youth_academy' | 'first_team' | 'regen';

export type GrowthProfileKind =
  | 'default'
  | 'explosive_start'
  | 'meteoric_peak'
  | 'consistent_performer'
  | 'complete_technician'
  | 'late_bloomer';

export type DevelopmentFocus = 'balanced' | 'role_focused';

export interface StarRatingResult {
  readonly stars: number;
  readonly ovrMin: number;
  readonly ovrMax: number;
  readonly clampedOvr: number;
}

export interface LevelLookupResult {
  readonly archetypeId: number;
  readonly curveId: number;
  readonly level: number;
  readonly maxLevel: number;
  readonly totalXp: number;
  readonly currentLevelXp: number;
  readonly nextLevelXp: number;
  readonly progressToNextLevel: number;
  readonly cumulativeApEarned: number;
}

export interface RoleFamiliarityStepInput {
  readonly roleId: string;
  readonly currentFamiliarityXp: number;
  readonly minutesPlayed: number;
  readonly averageMatchRating: number;
  readonly trainingWeeks: number;
  readonly matchesPrimaryPosition: boolean;
  readonly coachTacticalBonus?: number;
}

export interface RoleFamiliarityStepResult {
  readonly roleId: string;
  readonly previousTier: RoleFamiliarity;
  readonly nextTier: RoleFamiliarity;
  readonly previousXp: number;
  readonly nextXp: number;
  readonly xpGained: number;
  readonly promoted: boolean;
  readonly matchPositioningFactor: number;
  readonly matchEventFactor: number;
}

export interface PlayerProgressionInput {
  readonly cohort: ProgressionCohort;
  readonly age: number;
  readonly baselineOvr: number;
  readonly potential: number;
  readonly archetypeId: number;
  readonly posGroupId: number;
  readonly roleId: string;
  readonly growthProfile: GrowthProfileKind;
  readonly developmentFocus: DevelopmentFocus;
  readonly minutesPlayed: number;
  readonly averageMatchRating: number;
  readonly periodWeeks: number;
  readonly currentXp: number;
  readonly currentRoleFamiliarityXp: number;
  readonly matchesPrimaryPosition: boolean;
  readonly coachTacticalBonus?: number;
  readonly leagueAverageRating?: number;
  readonly attributes?: Readonly<Record<string, number>>;
}

export interface PlayerProgressionResult {
  readonly cohort: ProgressionCohort;
  readonly baselineOvrBefore: number;
  readonly baselineOvrAfter: number;
  readonly ovrDelta: number;
  readonly potentialBefore: number;
  readonly potentialAfter: number;
  readonly levelBefore: number;
  readonly levelAfter: number;
  readonly totalXpBefore: number;
  readonly totalXpAfter: number;
  readonly xpGained: number;
  readonly apGained: number;
  readonly roleFamiliarity: RoleFamiliarityStepResult;
  readonly starRating: StarRatingResult;
  readonly archetypeBaselineOvr: number;
  readonly updatedAttributes: Readonly<Record<string, number>>;
}

export const FAMILIARITY_THRESHOLDS: Readonly<Record<RoleFamiliarity, number>> = {
  unfamiliar: 0,
  base: 100,
  plus: 260,
  plus_plus: 480,
};

const GROWTH_PEAK_WINDOWS: Readonly<
  Record<
    GrowthProfileKind,
    { readonly peakStart: number; readonly peakEnd: number; readonly earlyMult: number }
  >
> = {
  default: { peakStart: 27, peakEnd: 30, earlyMult: 1.0 },
  explosive_start: { peakStart: 22, peakEnd: 27, earlyMult: 1.32 },
  meteoric_peak: { peakStart: 22, peakEnd: 30, earlyMult: 1.28 },
  consistent_performer: { peakStart: 22, peakEnd: 34, earlyMult: 1.05 },
  complete_technician: { peakStart: 27, peakEnd: 34, earlyMult: 0.84 },
  late_bloomer: { peakStart: 30, peakEnd: 34, earlyMult: 0.74 },
};

const PHYSICAL_ATTRS = [
  'acceleration',
  'sprint_speed',
  'agility',
  'balance',
  'stamina',
  'jumping',
] as const;

const TECHNICAL_MENTAL_ATTRS = [
  'short_passing',
  'long_passing',
  'vision',
  'composure',
  'reactions',
  'ball_control',
  'finishing',
  'interceptions',
  'defensive_awareness',
] as const;

export function getFamiliarityTierFromXp(xp: number): RoleFamiliarity {
  const safeXp = Math.max(0, Number.isFinite(xp) ? xp : 0);
  if (safeXp >= FAMILIARITY_THRESHOLDS.plus_plus) return 'plus_plus';
  if (safeXp >= FAMILIARITY_THRESHOLDS.plus) return 'plus';
  if (safeXp >= FAMILIARITY_THRESHOLDS.base) return 'base';
  return 'unfamiliar';
}

export function getFamiliarityMatchImpact(
  pack: SimDatapack,
  tier: RoleFamiliarity
): { readonly positioningFactor: number; readonly eventFactor: number } {
  const fp = pack.familiarityParams;
  switch (tier) {
    case 'unfamiliar':
      return {
        positioningFactor: fp.supportSpeedModifierForUnfamiliar,
        eventFactor: 0.9,
      };
    case 'base':
      return {
        positioningFactor: fp.ratioAttackingWorkRateForNovice,
        eventFactor: 0.96,
      };
    case 'plus':
      return {
        positioningFactor: fp.ratioAttackingWorkRateForIntermediate,
        eventFactor: 1.02,
      };
    case 'plus_plus':
      return {
        positioningFactor: 1.0,
        eventFactor: 1.06,
      };
  }
}

export function computeStarRating(
  pack: SimDatapack,
  ovr: number
): StarRatingResult {
  const clampedOvr = Math.round(clamp(ovr, 0, 99));
  const boundaries = pack.careerProgression.starRatingBoundaries;
  for (const b of boundaries) {
    if (clampedOvr >= b.ovrMin && clampedOvr <= b.ovrMax) {
      return {
        stars: b.stars,
        ovrMin: b.ovrMin,
        ovrMax: b.ovrMax,
        clampedOvr,
      };
    }
  }
  const fallback = boundaries[boundaries.length - 1];
  return {
    stars: fallback.stars,
    ovrMin: fallback.ovrMin,
    ovrMax: fallback.ovrMax,
    clampedOvr,
  };
}

export function lookupLevelForXp(
  pack: SimDatapack,
  archetypeId: number,
  totalXp: number
): LevelLookupResult {
  const cp = pack.careerProgression;
  const curveId = cp.archetypeToCurveId.get(archetypeId) ?? 1;
  const steps = cp.levelProgressByCurve.get(curveId);
  if (!steps || steps.length === 0) {
    throw new Error(`Missing level curve for curveId=${curveId}`);
  }

  const capEntry = cp.levelCaps.find(
    (c) => c.archetypeId === archetypeId && c.capTypeId === 0
  );
  const maxLevel = capEntry
    ? Math.min(capEntry.maxValue, steps[steps.length - 1].level)
    : steps[steps.length - 1].level;

  const safeXp = Math.max(0, Number.isFinite(totalXp) ? totalXp : 0);
  let active = steps[0];
  let cumulativeAp = 0;

  for (const step of steps) {
    if (step.level > maxLevel) break;
    if (safeXp >= step.xpRequired) {
      active = step;
      cumulativeAp += step.apEarned;
    } else {
      break;
    }
  }

  const nextStep = steps.find((s) => s.level === active.level + 1 && s.level <= maxLevel);
  const currentLevelXp = active.xpRequired;
  const nextLevelXp = nextStep ? nextStep.xpRequired : currentLevelXp;
  const span = nextLevelXp - currentLevelXp;
  const progressToNextLevel =
    span > 0 ? clamp((safeXp - currentLevelXp) / span, 0, 1) : 1;

  return {
    archetypeId,
    curveId,
    level: active.level,
    maxLevel,
    totalXp: safeXp,
    currentLevelXp,
    nextLevelXp,
    progressToNextLevel,
    cumulativeApEarned: cumulativeAp,
  };
}

export function getAttributeUpgradeCost(
  pack: SimDatapack,
  archetypeId: number,
  attributeId: number,
  currentValue: number
): number {
  const cp = pack.careerProgression;
  const curveId =
    cp.archetypeAttrCurveMap.get(`${archetypeId}:${attributeId}`) ?? 1;
  const curve = cp.upgradeCostsByCurve.get(curveId);
  if (!curve || curve.length === 0) return 1;

  const clampedVal = Math.round(
    clamp(
      currentValue,
      curve[0].attributeValue,
      curve[curve.length - 1].attributeValue
    )
  );
  const found = curve.find((s) => s.attributeValue === clampedVal);
  return found ? found.cost : curve[curve.length - 1].cost;
}

export function selectYouthArchetype(
  pack: SimDatapack,
  posGroupId: number,
  ageYears: number
): YouthArchetypeTemplate {
  const list = pack.careerProgression.youthArchetypes;
  if (list.length === 0) {
    throw new Error('No youth archetypes loaded in datapack');
  }
  let best = list[0];
  let bestDist = Infinity;
  for (const item of list) {
    const posPenalty = Math.abs(item.posGroupId - posGroupId) * 100;
    const agePenalty = Math.abs(item.ageYears - ageYears);
    const dist = posPenalty + agePenalty;
    if (dist < bestDist) {
      bestDist = dist;
      best = item;
    }
  }
  return best;
}

export function selectRegenArchetype(
  pack: SimDatapack,
  posGroupId: number,
  age: number
): RegenArchetypeTemplate {
  const list = pack.careerProgression.regenArchetypes;
  if (list.length === 0) {
    throw new Error('No regen archetypes loaded in datapack');
  }
  let best = list[0];
  let bestDist = Infinity;
  for (const item of list) {
    const posPenalty = Math.abs(item.posGroupId - posGroupId) * 100;
    const agePenalty = Math.abs(item.age - age);
    const dist = posPenalty + agePenalty;
    if (dist < bestDist) {
      bestDist = dist;
      best = item;
    }
  }
  return best;
}

/**
 * Pure, deterministic evolution of tactical role familiarity (unfamiliar -> base -> plus -> plus_plus).
 */
export function stepRoleFamiliarity(
  pack: SimDatapack,
  input: RoleFamiliarityStepInput
): RoleFamiliarityStepResult {
  const role = resolveRole(pack, input.roleId);
  const previousXp = Math.max(
    0,
    Number.isFinite(input.currentFamiliarityXp) ? input.currentFamiliarityXp : 0
  );
  const previousTier = getFamiliarityTierFromXp(previousXp);

  const minutesFactor = clamp(input.minutesPlayed, 0, 5000) * 0.14;
  const ratingMult = clamp((input.averageMatchRating - 5.0) / 2.2, 0.35, 1.45);
  const trainingFactor = clamp(input.trainingWeeks, 0, 52) * 14;
  const positionMult = input.matchesPrimaryPosition ? 1.15 : 0.8;
  const coachMult = 1 + clamp(input.coachTacticalBonus ?? 0, 0, 0.5);

  const xpGained =
    (minutesFactor * ratingMult + trainingFactor) * positionMult * coachMult;
  const nextXp = clamp(previousXp + xpGained, 0, 1200);
  const nextTier = getFamiliarityTierFromXp(nextXp);
  const impact = getFamiliarityMatchImpact(pack, nextTier);

  return {
    roleId: role.id,
    previousTier,
    nextTier,
    previousXp,
    nextXp,
    xpGained,
    promoted:
      FAMILIARITY_THRESHOLDS[nextTier] > FAMILIARITY_THRESHOLDS[previousTier],
    matchPositioningFactor: impact.positioningFactor,
    matchEventFactor: impact.eventFactor,
  };
}

/**
 * Pure, deterministic player progression step combining career_progression.json
 * XP/AP/cost curves, youth/regen templates, growth profiles, U21 potential guard,
 * physical-first veteran decline, role familiarity evolution, and Star Rating.
 */
export function stepPlayerProgression(
  pack: SimDatapack,
  input: PlayerProgressionInput
): PlayerProgressionResult {
  const role = resolveRole(pack, input.roleId);
  const window = GROWTH_PEAK_WINDOWS[input.growthProfile];
  const leagueAvg = input.leagueAverageRating ?? 6.8;
  const normalizedRating =
    6.8 + (clamp(input.averageMatchRating, 4.0, 10.0) - leagueAvg);

  const headroom = Math.max(0, input.potential - input.baselineOvr);
  const isPostPeak = input.age > window.peakEnd;
  const isBeforePeak = input.age < window.peakStart;

  // Baseline archetype template reference for youth/regen cohorts
  const archetypeBaselineOvr =
    input.cohort === 'youth_academy'
      ? Math.round(
          clamp(
            52 +
              (selectYouthArchetype(pack, input.posGroupId, input.age).ageYears -
                14) *
                3.5,
            45,
            72
          )
        )
      : input.cohort === 'regen'
        ? selectRegenArchetype(pack, input.posGroupId, input.age).overall
        : input.baselineOvr;

  const baseAttributes: Record<string, number> = input.attributes
    ? { ...input.attributes }
    : input.cohort === 'youth_academy'
      ? { ...selectYouthArchetype(pack, input.posGroupId, input.age).attributes }
      : input.cohort === 'regen'
        ? { ...selectRegenArchetype(pack, input.posGroupId, input.age).attributes }
        : {
            acceleration: input.baselineOvr,
            sprint_speed: input.baselineOvr,
            agility: input.baselineOvr,
            balance: input.baselineOvr,
            stamina: input.baselineOvr,
            jumping: input.baselineOvr,
            short_passing: input.baselineOvr,
            long_passing: input.baselineOvr,
            vision: input.baselineOvr,
            composure: input.baselineOvr,
            reactions: input.baselineOvr,
            ball_control: input.baselineOvr,
            finishing: input.baselineOvr,
            interceptions: input.baselineOvr,
            defensive_awareness: input.baselineOvr,
          };

  // 1. Role familiarity evolution (accelerated under role_focused plan)
  const effectiveTrainingWeeks =
    input.developmentFocus === 'role_focused'
      ? input.periodWeeks * 1.45
      : input.periodWeeks * 0.85;
  const roleFamiliarity = stepRoleFamiliarity(pack, {
    roleId: role.id,
    currentFamiliarityXp: input.currentRoleFamiliarityXp,
    minutesPlayed: input.minutesPlayed,
    averageMatchRating: normalizedRating,
    trainingWeeks: effectiveTrainingWeeks,
    matchesPrimaryPosition: input.matchesPrimaryPosition,
    coachTacticalBonus: input.coachTacticalBonus,
  });

  // 2. Deterministic XP calculation & cm_level_curve* lookup
  const cohortMult =
    input.cohort === 'youth_academy'
      ? 1.25
      : input.cohort === 'regen'
        ? 1.1
        : 1.0;
  const ageGrowthMult = isBeforePeak
    ? window.earlyMult
    : isPostPeak
      ? 0.25
      : 0.92;
  const minutesWeight = clamp(input.minutesPlayed, 0, 5000) * 68;
  const trainingWeight = clamp(input.periodWeeks, 0, 52) * 1450;
  const ratingFactor = clamp((normalizedRating - 5.2) / 1.8, 0.35, 1.65);
  const focusMult = input.developmentFocus === 'role_focused' ? 1.12 : 1.0;
  const headroomFactor = isPostPeak ? 0.2 : clamp(0.45 + headroom * 0.05, 0.45, 1.45);

  const xpGained = Math.round(
    (minutesWeight * ratingFactor + trainingWeight) *
      cohortMult *
      ageGrowthMult *
      focusMult *
      headroomFactor
  );

  const totalXpBefore = Math.max(0, input.currentXp);
  const totalXpAfter = totalXpBefore + xpGained;
  const lvlBefore = lookupLevelForXp(pack, input.archetypeId, totalXpBefore);
  const lvlAfter = lookupLevelForXp(pack, input.archetypeId, totalXpAfter);
  const apGained = Math.max(
    0,
    lvlAfter.cumulativeApEarned - lvlBefore.cumulativeApEarned
  );

  // 3. Attribute & Baseline OVR updates
  const updatedAttributes: Record<string, number> = { ...baseAttributes };
  let baselineOvrAfter = input.baselineOvr;

  if (!isPostPeak && headroom > 0) {
    const avgAttrCost = getAttributeUpgradeCost(
      pack,
      input.archetypeId,
      1,
      input.baselineOvr
    );
    const rawGrowth =
      (xpGained / 135000 + apGained * (0.12 / Math.max(1, avgAttrCost))) *
      (headroom / Math.max(1, headroom + 4));
    const ovrGain = Math.min(headroom, Math.round(rawGrowth * 10) / 10);
    baselineOvrAfter = clamp(
      Math.round((input.baselineOvr + ovrGain) * 10) / 10,
      1,
      input.potential
    );

    const deltaRounded = Math.max(0, Math.round(baselineOvrAfter - input.baselineOvr));
    if (deltaRounded > 0) {
      for (const k of PHYSICAL_ATTRS) {
        if (updatedAttributes[k] !== undefined) {
          updatedAttributes[k] = clamp(updatedAttributes[k] + deltaRounded, 1, 99);
        }
      }
      const techBonus =
        input.developmentFocus === 'role_focused' ? deltaRounded + 1 : deltaRounded;
      for (const k of TECHNICAL_MENTAL_ATTRS) {
        if (updatedAttributes[k] !== undefined) {
          updatedAttributes[k] = clamp(updatedAttributes[k] + techBonus, 1, 99);
        }
      }
    }
  } else if (isPostPeak) {
    // Physical-first post-peak decline while preserving mental/technical attributes
    const yearsPast = input.age - window.peakEnd;
    const periodScale = clamp(input.periodWeeks / 52, 0.05, 1.0);
    const physDrop = clamp(
      Math.round((0.6 + yearsPast * 0.45) * periodScale * 10) / 10,
      0,
      4
    );
    const physIntDrop = Math.max(1, Math.round(physDrop * 1.4));
    for (const k of PHYSICAL_ATTRS) {
      if (updatedAttributes[k] !== undefined) {
        updatedAttributes[k] = clamp(updatedAttributes[k] - physIntDrop, 25, 99);
      }
    }
    // Mental/technical attributes experience minimal or zero decline
    const techDrop = yearsPast >= 5 && periodScale >= 0.8 ? 1 : 0;
    if (techDrop > 0) {
      for (const k of TECHNICAL_MENTAL_ATTRS) {
        if (updatedAttributes[k] !== undefined) {
          updatedAttributes[k] = clamp(updatedAttributes[k] - techDrop, 30, 99);
        }
      }
    }
    baselineOvrAfter = clamp(
      Math.round((input.baselineOvr - physDrop * 0.6) * 10) / 10,
      40,
      99
    );
  }

  // 4. Dynamic Potential adjustment with U21 protection (age <= 21)
  let potentialAfter = input.potential;
  if (input.periodWeeks >= 12) {
    if (normalizedRating >= 7.3 && input.minutesPlayed >= 600) {
      potentialAfter = clamp(input.potential + 1, 1, 99);
    } else if (normalizedRating < 6.0) {
      const maxDrop = input.age <= 21 ? 1 : 3;
      potentialAfter = clamp(
        input.potential - maxDrop,
        Math.round(baselineOvrAfter),
        99
      );
    }
  }
  // U21 floor safeguard: never collapse below baseline or more than -2 from initial potential
  if (input.age <= 21) {
    potentialAfter = Math.max(
      potentialAfter,
      input.potential - 2,
      Math.round(baselineOvrAfter)
    );
  }

  const starRating = computeStarRating(pack, baselineOvrAfter);

  return {
    cohort: input.cohort,
    baselineOvrBefore: input.baselineOvr,
    baselineOvrAfter,
    ovrDelta: Math.round((baselineOvrAfter - input.baselineOvr) * 10) / 10,
    potentialBefore: input.potential,
    potentialAfter,
    levelBefore: lvlBefore.level,
    levelAfter: lvlAfter.level,
    totalXpBefore,
    totalXpAfter,
    xpGained,
    apGained,
    roleFamiliarity,
    starRating,
    archetypeBaselineOvr,
    updatedAttributes,
  };
}
