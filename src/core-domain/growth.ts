import {
  aggregatePlanWeightsToSixCategories,
  getDevelopmentPlanForPlayer,
  TECHNICAL_STAR_UPGRADE_CONFIG,
} from './development-plans';
import { maybeUnlockPlayStylePlus } from './playstyles';
import {
  getDatapackPlaystyleRequirement,
  getDatapackProgressionCurveFactor,
} from './datapack-runtime';
import {
  AcwrZone,
  AutoIntensityTier,
  DevelopmentPlanConfig,
  GrowthProfile,
  MatchFitnessTier,
  Player,
  PlayerAttributes,
} from './types';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getMatchFitnessTier(player: Player): MatchFitnessTier {
  if (player.injuredWeeks > 0 || (player.injuredDays ?? 0) > 0 || player.fitness < 58) {
    return 'Unfit';
  }
  if (player.fitness >= 88 && player.sharpness >= 78) {
    return 'Peak';
  }
  if (player.fitness >= 74) {
    return 'Fit';
  }
  return 'Tired';
}

export function computeFormEma(recentRatings: number[]): number {
  const windowRatings = recentRatings.slice(-8);
  if (windowRatings.length === 0) return 6.6;
  const n = Math.max(5, Math.min(8, windowRatings.length));
  const alpha = 2 / (n + 1);
  let ema = 6.6;
  for (const r of windowRatings) {
    ema = alpha * r + (1 - alpha) * ema;
  }
  return Math.round(ema * 100) / 100;
}

export function computeBaselineOvrFromAttributes(
  posGroup: 'GK' | 'DEF' | 'MID' | 'FWD',
  attrs: PlayerAttributes
): number {
  let weighted = 0;
  if (posGroup === 'GK') {
    weighted =
      attrs.defending * 0.42 +
      attrs.physical * 0.24 +
      attrs.passing * 0.18 +
      attrs.pace * 0.16;
  } else if (posGroup === 'DEF') {
    weighted =
      attrs.defending * 0.4 +
      attrs.physical * 0.24 +
      attrs.pace * 0.16 +
      attrs.passing * 0.12 +
      attrs.dribbling * 0.08;
  } else if (posGroup === 'MID') {
    weighted =
      attrs.passing * 0.34 +
      attrs.dribbling * 0.28 +
      attrs.defending * 0.14 +
      attrs.pace * 0.12 +
      attrs.physical * 0.12;
  } else {
    weighted =
      attrs.shooting * 0.36 +
      attrs.pace * 0.22 +
      attrs.dribbling * 0.22 +
      attrs.passing * 0.1 +
      attrs.physical * 0.1;
  }
  return clamp(Math.round(weighted), 45, 96);
}

export interface DynamicOvrBreakdown {
  total: number;
  formDelta: number;
  moraleDelta: number;
  fitnessDelta: number;
  injuryPenalty: number;
  formEma: number;
  fitnessTier: MatchFitnessTier;
}

/**
 * Computes individual drivers of Dynamic OVR:
 * Form (6-8 match EMA), Morale, Match Fitness tier, and Injury status.
 */
export function computeDynamicOvrBreakdown(player: Player): DynamicOvrBreakdown {
  const formEma = computeFormEma(player.recentRatings);
  const headroom = Math.max(0, player.potential - player.baselineOvr);
  const youthBoost = headroom >= 8 && formEma > 6.6 ? 1.15 : 1.0;

  const rawForm = (formEma - 6.6) * 2.0 * youthBoost;
  const rawMorale = (player.morale - 65) / 18;

  const fitnessTier = getMatchFitnessTier(player);
  const fitnessDelta =
    fitnessTier === 'Peak' ? 1 : fitnessTier === 'Fit' ? 0 : fitnessTier === 'Tired' ? -1 : -2;

  const isInjured = player.injuredWeeks > 0 || (player.injuredDays ?? 0) > 0;
  const injuryPenalty = isInjured ? 2 : 0;

  const total = clamp(Math.round(rawForm + rawMorale + fitnessDelta - injuryPenalty), -5, 5);
  return {
    total,
    formDelta: Math.round(rawForm),
    moraleDelta: Math.round(rawMorale),
    fitnessDelta: fitnessDelta - injuryPenalty,
    injuryPenalty,
    formEma,
    fitnessTier,
  };
}

/**
 * Dynamic OVR modifier updated from EMA of recent ratings (6-8 match window),
 * Morale, Match Fitness tier, and Injury status.
 * Strictly separated from baselineOvr and bounded [-5, +5].
 */
export function computeDynamicOvrMod(player: Player): number {
  return computeDynamicOvrBreakdown(player).total;
}

export function getDisplayOvr(player: Player): number {
  return clamp(player.baselineOvr + player.dynamicOvrMod, 40, 99);
}

export function getGrowthProfilePeakWindow(profile: GrowthProfile): { peakStart: number; peakEnd: number } {
  switch (profile) {
    case 'Explosive Start':
      return { peakStart: 22, peakEnd: 27 };
    case 'Meteoric Peak':
      return { peakStart: 22, peakEnd: 30 };
    case 'Consistent Performer':
      return { peakStart: 22, peakEnd: 34 };
    case 'Complete Technician':
      return { peakStart: 27, peakEnd: 34 };
    case 'Late Bloomer':
      return { peakStart: 30, peakEnd: 34 };
    case 'Default':
    default:
      return { peakStart: 27, peakEnd: 30 };
  }
}

function getGrowthCurveFactor(profile: GrowthProfile, age: number): number {
  switch (profile) {
    case 'Explosive Start':
      if (age <= 21) return 1.55;
      if (age <= 27) return 0.15;
      if (age <= 30) return -0.4;
      if (age <= 33) return -0.75;
      return -1.05;

    case 'Meteoric Peak':
      if (age <= 21) return 1.5;
      if (age <= 25) return 0.25;
      if (age <= 30) return 0.05;
      if (age <= 33) return -0.45;
      return -0.95;

    case 'Consistent Performer':
      if (age <= 21) return 0.95;
      if (age <= 27) return 0.42;
      if (age <= 34) return 0.1;
      if (age <= 36) return -0.35;
      return -0.75;

    case 'Complete Technician':
      if (age <= 23) return 0.68;
      if (age <= 26) return 1.15;
      if (age <= 31) return 0.45;
      if (age <= 34) return 0.16;
      return -0.60;

    case 'Late Bloomer':
      if (age <= 23) return 0.55;
      if (age <= 29) return 1.25;
      if (age <= 32) return 0.65;
      if (age <= 34) return 0.30;
      if (age <= 36) return -0.45;
      return -0.80;

    case 'Default':
    default:
      if (age <= 22) return 1.05;
      if (age <= 26) return 0.55;
      if (age <= 30) return 0.08;
      if (age <= 33) return -0.45;
      return -0.95;
  }
}

export interface MonthlyDevelopmentOptions {
  acwrZone?: AcwrZone;
  autoIntensityTier?: AutoIntensityTier;
  u21MonthlyMinutes?: number;
  plan?: DevelopmentPlanConfig;
  coachWorkloadMult?: number;
  isRetrainingPosition?: boolean;
  isTrainingTechnicalStar?: boolean;
}

export function getTrainingWeightAlpha(age: number): number {
  if (age <= 17) return 0.75;
  if (age <= 21) return 0.35;
  return 0.2;
}

/**
 * Monthly development update across all 6 Growth Profiles, age-differentiated
 * training vs competitive minutes weights (15-17: 75% training, 18-21: 65% match minutes,
 * 22+: 80% match performance), ACWR workload multipliers, and PlayStyle+ unlock checks.
 */
export function applyMonthlyDevelopment(
  player: Player,
  trainingFacilityLevel: number,
  posGroup: 'GK' | 'DEF' | 'MID' | 'FWD',
  options?: MonthlyDevelopmentOptions
): Player {
  const recentMinutes = player.recentMinutes.slice(-8);
  const totalSeniorMins = recentMinutes.reduce((acc, m) => acc + m, 0);
  // U21 reserve leagues grant ~40% XP compared to senior competitive football
  const effectiveU21Mins = (options?.u21MonthlyMinutes ?? 0) * 0.4;
  const totalEffectiveMins = totalSeniorMins + effectiveU21Mins;

  const formEma = computeFormEma(player.recentRatings);
  const ratingFactor = clamp(0.82 + (formEma - 6.4) * 0.25, 0.72, 1.30);
  const facilityMultiplier = 0.85 + trainingFacilityLevel * 0.045;

  const acwrZone = options?.acwrZone ?? player.workload?.acwrZone ?? 'SWEET_SPOT';
  const autoTier = options?.autoIntensityTier ?? player.workload?.autoIntensityTier ?? 'NORMAL';
  const acwrTrainingMult =
    acwrZone === 'SWEET_SPOT'
      ? 1.05
      : acwrZone === 'UNDERTRAINING'
        ? 0.78
        : acwrZone === 'CAUTION'
          ? 0.92
          : 0.65;
  const intensityTrainingMult =
    autoTier === 'DOUBLE'
      ? 1.42
      : autoTier === 'NORMAL'
        ? 1.0
        : autoTier === 'HALF'
          ? 0.72
          : autoTier === 'RECOVERY'
            ? 0.5
            : 0.18;

  const alphaTrain = getTrainingWeightAlpha(player.age);
  const rawTrainFactor = clamp(facilityMultiplier * acwrTrainingMult * intensityTrainingMult, 0.25, 1.75);
  const rawMatchFactor = clamp(0.20 + (totalEffectiveMins / 420) * 1.15, 0.16, 1.45);
  const combinedStimulusFactor =
    alphaTrain * rawTrainFactor + (1 - alphaTrain) * rawMatchFactor;
  const curve = getGrowthCurveFactor(player.growthProfile, player.age);

  // U21 Potential Protection mid-season; seasonal Dynamic Potential handles full pot moves
  let nextPotential = player.potential;
  if (player.age <= 20) {
    if (formEma >= 7.55 && player.recentRatings.length >= 4 && totalSeniorMins >= 240 && nextPotential < 95) {
      nextPotential = Math.min(95, nextPotential + 1);
    }
    nextPotential = Math.max(nextPotential, player.potential);
  }

  const plan = options?.plan ?? getDevelopmentPlanForPlayer(player);
  const coachWorkloadMult = clamp(options?.coachWorkloadMult ?? 1.0, 0.5, 1.15);
  const isRetraining =
    options?.isRetrainingPosition ?? Boolean(player.trainingFocus?.secondaryPosTraining);
  const isTrainingTechStar =
    options?.isTrainingTechnicalStar ?? Boolean(player.trainingFocus?.technicalStarTraining);

  const retrainMult = isRetraining ? plan.retrainXpMultiplier : 1.0;
  const techStarMult = isTrainingTechStar
    ? TECHNICAL_STAR_UPGRADE_CONFIG.attributeXpMultiplierWhileActive
    : 1.0;

  const effectiveHeadroom = Math.max(0, nextPotential - player.baselineOvr);
  let delta = 0;
  let nextProgress = player.growthProgress ?? 0;

  if (curve > 0 && effectiveHeadroom > 0) {
    const headroomFactor = 0.4 + 0.6 * clamp(effectiveHeadroom / 20, 0.1, 1.5);
    const dpCurveFactor = getDatapackProgressionCurveFactor(
      player.age,
      player.baselineOvr,
      nextPotential
    );
    const monthlyXp =
      curve *
      combinedStimulusFactor *
      ratingFactor *
      headroomFactor *
      0.86 *
      plan.growthRateModifier *
      coachWorkloadMult *
      retrainMult *
      techStarMult *
      dpCurveFactor;
    const acc = Math.max(0, nextProgress) + monthlyXp;
    delta = Math.min(2, effectiveHeadroom, Math.floor(acc));
    nextProgress = Math.round((acc - delta) * 100) / 100;
  } else if (curve < 0) {
    // Goalkeepers age more gracefully; Role plans cut veteran decline by ~45-50%
    const { peakEnd } = getGrowthProfilePeakWindow(player.growthProfile);
    const gkGrace = posGroup === 'GK' ? 0.68 : 1.0;
    const preLateEliteGuard =
      player.baselineOvr >= 85 && player.age <= peakEnd + 2 ? 0.45 : 1.0;
    const baseDecline =
      Math.abs(curve) *
      gkGrace *
      plan.ageDeclineModifier *
      preLateEliteGuard *
      (player.age >= 36 ? 0.46 : 0.28);
    const cappedMonthlyDecline =
      player.baselineOvr >= 85 && player.age <= peakEnd + 2
        ? Math.min(0.18, baseDecline)
        : baseDecline;
    const acc = Math.min(0, nextProgress) - cappedMonthlyDecline;
    if (acc <= -1) {
      delta = -1;
      nextProgress = Math.round((acc + 1) * 100) / 100;
    } else {
      delta = 0;
      nextProgress = Math.round(acc * 100) / 100;
    }
  }

  const nextAttrs: PlayerAttributes = { ...player.attributes };
  const extraFocus = player.trainingFocus?.additionalFocus;
  const planCatWeights = aggregatePlanWeightsToSixCategories(plan);
  if (delta > 0) {
    if (player.age <= 17) {
      // FM26 U18 rule: prioritize physical athletic base first
      nextAttrs.pace = clamp(nextAttrs.pace + delta, 35, 97);
      nextAttrs.physical = clamp(nextAttrs.physical + delta, 35, 97);
    }
    const attrKeys = Object.keys(planCatWeights) as (keyof PlayerAttributes)[];
    for (const k of attrKeys) {
      const w = planCatWeights[k];
      if (w >= 0.20) {
        nextAttrs[k] = clamp(nextAttrs[k] + delta, 35, 97);
      } else if (w >= 0.12) {
        nextAttrs[k] = clamp(nextAttrs[k] + 1, 35, 97);
      }
    }

    if (extraFocus === 'QUICKNESS') {
      nextAttrs.pace = clamp(nextAttrs.pace + 1, 35, 97);
    } else if (extraFocus === 'STAMINA_STRENGTH') {
      nextAttrs.physical = clamp(nextAttrs.physical + 1, 35, 97);
    } else if (extraFocus === 'FINISHING_SHOOTING') {
      nextAttrs.shooting = clamp(nextAttrs.shooting + 1, 35, 97);
    } else if (extraFocus === 'PASSING_VISION') {
      nextAttrs.passing = clamp(nextAttrs.passing + 1, 35, 97);
    } else if (extraFocus === 'BALL_CONTROL') {
      nextAttrs.dribbling = clamp(nextAttrs.dribbling + 1, 35, 97);
    } else if (extraFocus === 'DEFENSIVE_POSITIONING' || extraFocus === 'GOALKEEPING') {
      nextAttrs.defending = clamp(nextAttrs.defending + 1, 35, 97);
    }
  } else if (delta < 0) {
    // Physical-first decline post-peak: preserve passing/dribbling/shooting until age 36+
    nextAttrs.pace = clamp(nextAttrs.pace + delta * 2, 32, 97);
    nextAttrs.physical = clamp(nextAttrs.physical + delta, 32, 97);
    if (player.age >= 36 && posGroup !== 'GK') {
      nextAttrs.dribbling = clamp(nextAttrs.dribbling - 1, 35, 97);
    }
  }

  const nextBaseline = clamp(
    player.baselineOvr + delta,
    45,
    Math.max(player.baselineOvr, nextPotential)
  );
  const igs =
    nextAttrs.pace +
    nextAttrs.shooting +
    nextAttrs.passing +
    nextAttrs.dribbling +
    nextAttrs.defending +
    nextAttrs.physical;

  const updated: Player = {
    ...player,
    baselineOvr: nextBaseline,
    potential: nextPotential,
    growthProgress: nextProgress,
    formEma,
    attributes: nextAttrs,
    playStyles: maybeUnlockPlayStylePlus(player.playStyles, nextBaseline).map((ps) => {
      if (ps.level === 'Plus') return ps;
      const req = getDatapackPlaystyleRequirement(ps.id);
      if (nextBaseline >= req + 4 && player.recentRatings.slice(-5).every((r) => r >= 7.2)) {
        return { ...ps, level: 'Plus' as const };
      }
      return ps;
    }),
    igs: Math.round(igs * 4.7),
  };

  return {
    ...updated,
    dynamicOvrMod: computeDynamicOvrMod(updated),
  };
}

/**
 * End-of-season Dynamic Potential recalculation for ALL clubs (User + AI Deeper Simulation).
 * Normalizes player match ratings against the league average so lower-tier Road-to-Glory
 * squads are never unfairly penalized, and caps U21 drops at max -2 per season.
 */
export function applySeasonalDynamicPotential(
  player: Player,
  leagueAvgRating: number,
  teamFinishRatio: number // 0 (bottom) .. 1 (champion)
): Player {
  const posGroup =
    player.primaryPosition === 'GK'
      ? 'GK'
      : player.primaryPosition === 'CB' ||
          player.primaryPosition === 'LB' ||
          player.primaryPosition === 'RB' ||
          player.primaryPosition === 'LWB' ||
          player.primaryPosition === 'RWB'
        ? 'DEF'
        : player.primaryPosition === 'ST' ||
            player.primaryPosition === 'LW' ||
            player.primaryPosition === 'RW'
          ? 'FWD'
          : 'MID';

  const { peakEnd } = getGrowthProfilePeakWindow(player.growthProfile);
  const dynamicCeilingAge = posGroup === 'GK' ? peakEnd + 2 : peakEnd;

  // Dynamic potential stops pushing upward past peak window
  if (player.age > dynamicCeilingAge) {
    return player;
  }

  const apps = player.seasonStats.appearances;
  const mins = player.seasonStats.minutes;
  const avgRating = apps > 0 ? player.seasonStats.avgRating : 6.4;
  const normRating = avgRating - (leagueAvgRating > 0 ? leagueAvgRating : 6.6);
  const contrib =
    posGroup === 'GK' || posGroup === 'DEF'
      ? player.seasonStats.cleanSheets * 0.14
      : (player.seasonStats.goals + player.seasonStats.assists) * 0.08;

  // 4 Signals: Playtime proportional to SquadRolePromised, Normalized Performance, Morale, Team Health
  const expectedMinsByRole: Record<Player['squadRolePromised'], number> = {
    Crucial: 2200,
    Important: 1700,
    Rotation: 1150,
    Sporadic: 650,
    Prospect: 550,
  };
  const expectedMins = expectedMinsByRole[player.squadRolePromised] ?? 1800;
  const playtimeSignal = clamp(mins / expectedMins, 0, 1.2);
  const perfScore = normRating + contrib * 0.22;
  const positiveSignals =
    (playtimeSignal >= 0.48 ? 1 : 0) +
    (perfScore >= 0.14 ? 1 : 0) +
    (player.morale >= 68 ? 1 : 0) +
    (teamFinishRatio >= 0.45 && player.fitness >= 65 ? 1 : 0);

  let potDelta = 0;
  if (positiveSignals >= 4 && perfScore >= 0.42 && player.age <= 25) {
    potDelta = 2;
  } else if (positiveSignals >= 3 && perfScore >= 0.16) {
    potDelta = 1;
  } else if (apps >= 5 && playtimeSignal < 0.25 && perfScore < -0.15) {
    potDelta = -2;
  } else if (apps >= 6 && perfScore < -0.35) {
    potDelta = -1;
  } else if (apps <= 2 && player.age >= 22 && player.age <= 26) {
    potDelta = -1;
  }

  // Burnout guard: heavy minutes without rest slightly slows peak growth
  if (player.age <= 20 && mins > 3600 && player.fitness < 64) {
    potDelta = Math.min(potDelta, 0);
  }

  // U21 Safeguard: regular young players max -2 drop, zero drop on decent normalized rating
  if (player.age <= 21) {
    if (apps >= 8 && normRating >= -0.2) {
      potDelta = Math.max(0, potDelta);
    } else {
      potDelta = Math.max(-2, potDelta);
    }
  }

  const minAllowedPot = Math.max(player.baselineOvr, player.age <= 21 ? player.potential - 2 : 55);
  const nextPotential = clamp(player.potential + potDelta, minAllowedPot, 95);

  return {
    ...player,
    potential: nextPotential,
  };
}

/**
 * Fixes FC27 premature star retirement (stars retiring after 1-2 seasons at age 32).
 * High-OVR stars generally play into ages 35-38.
 */
export function shouldPlayerRetire(player: Player, rngValue: number): boolean {
  if (player.age < 33) return false;
  if (player.age >= 39) return true;

  let prob = 0;
  if (player.age === 33) prob = player.baselineOvr >= 80 ? 0.02 : 0.08;
  else if (player.age === 34) prob = player.baselineOvr >= 80 ? 0.05 : 0.16;
  else if (player.age === 35) prob = player.baselineOvr >= 82 ? 0.12 : 0.28;
  else if (player.age === 36) prob = 0.35;
  else if (player.age === 37) prob = 0.55;
  else if (player.age === 38) prob = 0.78;

  return rngValue < prob;
}
