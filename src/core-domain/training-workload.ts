import {
  AcwrZone,
  AutoIntensityMatrix,
  AutoIntensityTier,
  ClubTrainingConfig,
  CollectiveScheduleMode,
  Player,
  PlayerTrainingFocus,
  PlayerWorkloadState,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rngInt(rngFloat: () => number, min: number, max: number): number {
  return Math.floor(rngFloat() * (max - min + 1)) + min;
}

function hashPlayerProneness(playerId: string): number {
  let h = 2166136261;
  for (let i = 0; i < playerId.length; i++) {
    h ^= playerId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const frac = (h >>> 0) / 4294967295;
  return Math.round((0.12 + frac * 0.30) * 100) / 100;
}

export const DEFAULT_AUTO_INTENSITY_MATRIX: AutoIntensityMatrix = {
  below50: 'NO_PITCH_GYM',
  from50To64: 'RECOVERY',
  from65To79: 'HALF',
  from80To91: 'NORMAL',
  from92Up: 'DOUBLE',
};

export function createDefaultClubTrainingConfig(): ClubTrainingConfig {
  return {
    scheduleMode: 'AUTO',
    autoIntensityMatrix: { ...DEFAULT_AUTO_INTENSITY_MATRIX },
    doubleIntensityU21Auto: true,
  };
}

export function createInitialPlayerWorkload(player: Player): PlayerWorkloadState {
  return {
    energy: player.fitness,
    sharpness: player.sharpness,
    ewmaAcute7d: 320,
    ewmaChronic28d: 320,
    acwr: 1.0,
    acwrZone: 'SWEET_SPOT',
    lastDailySrpe: 320,
    injuryProneness: hashPlayerProneness(player.id),
    relapseWindowDays: 0,
    autoIntensityTier: 'NORMAL',
  };
}

export function createInitialPlayerTrainingFocus(player: Player): PlayerTrainingFocus {
  return {
    inPossessionRole: player.preferredRoles[0]?.role ?? 'Box-to-Box',
    outOfPossessionFocus: 'Press',
    additionalFocus: player.age <= 19 ? 'QUICKNESS' : 'NONE',
    developmentPlanId: 'BALANCED',
    technicalStarTraining: null,
    secondaryPosTraining: null,
  };
}

export function resolveCollectiveSchedule(
  mode: CollectiveScheduleMode,
  matchesInNext7Days: number
): 'ZERO_MATCH_WEEK' | 'ONE_MATCH_WEEK' | 'TWO_MATCH_WEEK' {
  if (mode !== 'AUTO') return mode;
  if (matchesInNext7Days >= 2) return 'TWO_MATCH_WEEK';
  if (matchesInNext7Days === 1) return 'ONE_MATCH_WEEK';
  return 'ZERO_MATCH_WEEK';
}

export function getAcwrZone(acwr: number): AcwrZone {
  if (acwr < 0.8) return 'UNDERTRAINING';
  if (acwr <= 1.3) return 'SWEET_SPOT';
  if (acwr <= 1.5) return 'CAUTION';
  return 'DANGER_ZONE';
}

export function getAcwrInjuryMultiplier(acwr: number): number {
  if (acwr < 0.8) return 1.15;
  if (acwr <= 1.3) return 1.0;
  if (acwr <= 1.5) return 1.65;
  return clamp(2.8 + (acwr - 1.5) * 2.4, 2.8, 4.0);
}

export function getAutoIntensityMultiplier(tier: AutoIntensityTier): number {
  switch (tier) {
    case 'NO_PITCH_GYM':
      return 0.0;
    case 'RECOVERY':
      return 0.5;
    case 'HALF':
      return 0.7;
    case 'NORMAL':
      return 1.0;
    case 'DOUBLE':
      return 1.45;
  }
}

export function resolveAutoIntensityTier(
  player: Player,
  energy: number,
  currentAcwr: number,
  matrix: AutoIntensityMatrix,
  doubleIntensityU21Auto: boolean
): AutoIntensityTier {
  if (player.injuredWeeks > 0 || (player.injuredDays ?? 0) > 0) {
    return 'NO_PITCH_GYM';
  }
  let tier: AutoIntensityTier;
  if (energy < 50) tier = matrix.below50;
  else if (energy < 65) tier = matrix.from50To64;
  else if (energy < 80) tier = matrix.from65To79;
  else if (energy < 92) tier = matrix.from80To91;
  else tier = matrix.from92Up;

  if (tier === 'DOUBLE') {
    if (currentAcwr > 1.25 || (doubleIntensityU21Auto && player.age > 21 && energy < 95)) {
      return 'NORMAL';
    }
  }
  return tier;
}

export interface DailyWorkloadStepResult {
  player: Player;
  triggeredMuscularInjury?: {
    injuryType: string;
    injuredDays: number;
    injuredWeeks: number;
    acwr: number;
    acwrZone: AcwrZone;
  };
}

const MUSCULAR_INJURY_TYPES = [
  'Hamstring Tightness',
  'Calf Strain',
  'Groin Strain',
  'Quadriceps Overload',
] as const;

/**
 * Advances daily sRPE, EWMA (lambda_a = 2/(7+1), lambda_c = 2/(28+1)), ACWR zones,
 * sharpness/energy recovery, 28-day secondary position mastery, and multifactorial
 * muscular injury risk (Impellizzeri et al. anti-determinism invariant).
 */
export function stepDailyPlayerWorkload(
  player: Player,
  params: {
    schedule: 'ZERO_MATCH_WEEK' | 'ONE_MATCH_WEEK' | 'TWO_MATCH_WEEK';
    matrix: AutoIntensityMatrix;
    doubleIntensityU21Auto: boolean;
    matchMinutesToday?: number;
    isMatchDay?: boolean;
    skipRecoveryStep?: boolean;
    rngFloat: () => number;
  }
): DailyWorkloadStepResult {
  const prevWl = player.workload ?? createInitialPlayerWorkload(player);
  const matchMins = params.matchMinutesToday ?? 0;
  const isInjured = player.injuredWeeks > 0 || (player.injuredDays ?? 0) > 0;

  let remDays = player.injuredDays ?? player.injuredWeeks * 7;
  let nextWeeks = player.injuredWeeks;
  let injuryType = player.injuryType;
  let injuryCategory = player.injuryCategory;
  let relapseWindowDays = Math.max(0, prevWl.relapseWindowDays - 1);

  if (isInjured && !params.skipRecoveryStep) {
    remDays = Math.max(0, remDays - 1);
    nextWeeks = remDays === 0 ? 0 : Math.ceil(remDays / 7);
    if (remDays === 0) {
      injuryType = undefined;
      injuryCategory = undefined;
      relapseWindowDays = 14;
    }
  }

  const tier = resolveAutoIntensityTier(
    player,
    player.fitness,
    prevWl.acwr,
    params.matrix,
    params.doubleIntensityU21Auto
  );
  const intensityMult = getAutoIntensityMultiplier(tier);

  const scheduleBaseSrpe =
    params.schedule === 'ZERO_MATCH_WEEK'
      ? 400
      : params.schedule === 'ONE_MATCH_WEEK'
        ? 320
        : 215;

  const trainingSrpe =
    isInjured || params.isMatchDay || matchMins > 0
      ? 0
      : scheduleBaseSrpe * intensityMult;
  const matchSrpe = matchMins * 8.5;
  const dailySrpe = Math.round(trainingSrpe + matchSrpe);

  // EWMA with lambda_a = 2/(7+1) = 0.25 and lambda_c = 2/(28+1)
  const lambdaA = 2 / (7 + 1);
  const lambdaC = 2 / (28 + 1);
  const nextAcute =
    Math.round((dailySrpe * lambdaA + prevWl.ewmaAcute7d * (1 - lambdaA)) * 10) / 10;
  const nextChronic =
    Math.round((dailySrpe * lambdaC + prevWl.ewmaChronic28d * (1 - lambdaC)) * 10) / 10;
  const nextAcwr = Math.round((nextAcute / Math.max(120, nextChronic)) * 100) / 100;
  const acwrZone = getAcwrZone(nextAcwr);

  // Energy recovery vs exertion
  let nextEnergy = player.fitness;
  if (!params.skipRecoveryStep) {
    if (isInjured) {
      nextEnergy = clamp(nextEnergy + 2.5, 42, 100);
    } else if (matchMins === 0) {
      const recoveryBonus =
        tier === 'NO_PITCH_GYM'
          ? 14
          : tier === 'RECOVERY'
            ? 9
            : tier === 'HALF'
              ? 6.5
              : tier === 'NORMAL'
                ? 4.2
                : 1.5;
      const overloadPenalty =
        acwrZone === 'DANGER_ZONE' ? 2.4 : acwrZone === 'CAUTION' ? 0.9 : 0;
      nextEnergy = clamp(nextEnergy + recoveryBonus - overloadPenalty, 42, 100);
    }
  }

  // Sharpness progression driven by ACWR zone, Double intensity & match minutes
  let nextSharpness = player.sharpness;
  if (isInjured) {
    nextSharpness = clamp(nextSharpness - 0.7, 45, 100);
  } else if (matchMins > 0) {
    nextSharpness = clamp(nextSharpness + (matchMins >= 45 ? 3.5 : 1.8), 45, 100);
  } else if (acwrZone === 'UNDERTRAINING' || tier === 'NO_PITCH_GYM') {
    nextSharpness = clamp(nextSharpness - 0.22, 45, 100);
  } else if (acwrZone === 'SWEET_SPOT') {
    const step = tier === 'DOUBLE' ? 1.4 : 0.6;
    nextSharpness = clamp(
      nextSharpness < 91 ? nextSharpness + step : nextSharpness,
      45,
      100
    );
  } else if (acwrZone === 'DANGER_ZONE') {
    nextSharpness = clamp(nextSharpness - 0.35, 45, 100);
  }

  // Advance 28-day Secondary Position Training when active & >= HALF intensity
  let nextFocus = player.trainingFocus;
  let nextSecondaryPositions = player.secondaryPositions;
  if (
    !isInjured &&
    nextFocus?.secondaryPosTraining &&
    tier !== 'NO_PITCH_GYM' &&
    tier !== 'RECOVERY'
  ) {
    const completed = nextFocus.secondaryPosTraining.daysCompleted + 1;
    const target = nextFocus.secondaryPosTraining.targetDays || 28;
    if (completed >= target) {
      const targetPos = nextFocus.secondaryPosTraining.targetPosition;
      if (
        targetPos !== player.primaryPosition &&
        !nextSecondaryPositions.includes(targetPos) &&
        nextSecondaryPositions.length < 6
      ) {
        nextSecondaryPositions = [...nextSecondaryPositions, targetPos];
      }
      nextFocus = { ...nextFocus, secondaryPosTraining: null };
    } else {
      nextFocus = {
        ...nextFocus,
        secondaryPosTraining: {
          ...nextFocus.secondaryPosTraining,
          daysCompleted: completed,
        },
      };
    }
  }

  // Multifactorial Muscular Injury Risk (Impellizzeri anti-determinism)
  let triggeredMuscularInjury: DailyWorkloadStepResult['triggeredMuscularInjury'];
  if (!isInjured && (trainingSrpe > 0 || matchMins > 0)) {
    const acwrMult = getAcwrInjuryMultiplier(nextAcwr);
    const energyPenalty = nextEnergy < 55 ? 2.15 : nextEnergy < 66 ? 1.4 : 1.0;
    const ageMult = player.age >= 32 ? 1.32 : player.age <= 20 ? 0.85 : 1.0;
    const pronenessMult = 0.6 + prevWl.injuryProneness; // [0.72..1.02]
    const relapseMult = relapseWindowDays > 0 ? 1.75 : 1.0;
    const baseDailyProb = matchMins > 0 ? 0.018 : 0.0052;

    const pMuscular = clamp(
      baseDailyProb * acwrMult * energyPenalty * pronenessMult * ageMult * relapseMult,
      0,
      0.10
    );

    if (params.rngFloat() < pMuscular) {
      const injDays =
        nextAcwr > 1.5
          ? rngInt(params.rngFloat, 14, 28)
          : rngInt(params.rngFloat, 10, 20);
      const injWeeks = Math.ceil(injDays / 7);
      const injType =
        MUSCULAR_INJURY_TYPES[
          Math.floor(params.rngFloat() * MUSCULAR_INJURY_TYPES.length)
        ];
      remDays = injDays;
      nextWeeks = injWeeks;
      injuryType = injType;
      injuryCategory = 'Muscular';
      relapseWindowDays = injDays + 14;
      triggeredMuscularInjury = {
        injuryType: injType,
        injuredDays: injDays,
        injuredWeeks: injWeeks,
        acwr: nextAcwr,
        acwrZone,
      };
    }
  }

  return {
    triggeredMuscularInjury,
    player: {
      ...player,
      fitness: Math.round(nextEnergy * 10) / 10,
      sharpness: Math.round(nextSharpness * 10) / 10,
      injuredDays: remDays,
      injuredWeeks: nextWeeks,
      injuryType,
      injuryCategory,
      secondaryPositions: nextSecondaryPositions,
      trainingFocus: nextFocus,
      workload: {
        ...prevWl,
        energy: Math.round(nextEnergy * 10) / 10,
        sharpness: Math.round(nextSharpness * 10) / 10,
        ewmaAcute7d: nextAcute,
        ewmaChronic28d: nextChronic,
        acwr: nextAcwr,
        acwrZone,
        lastDailySrpe: dailySrpe,
        relapseWindowDays,
        autoIntensityTier: tier,
      },
    },
  };
}
