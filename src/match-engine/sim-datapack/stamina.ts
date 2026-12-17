import { resolveRole } from './loader';
import { clamp } from './math';
import {
  FatigueBand,
  FatigueConfig,
  FatigueFactorResult,
  MatchBreakKind,
  SimDatapack,
  StaminaStepInput,
  StaminaStepResult,
} from './types';

export const STAMINA_MIN = 0.05;
export const STAMINA_MAX = 1.0;

const BASE_TICK_DRAIN = 0.00105;

/**
 * Energy cost multipliers per tactical instruction extracted from tactical_roles.json.
 * Positive values increase per-tick energy expenditure; negative values conserve energy.
 */
export const INSTRUCTION_ENERGY_COSTS: Readonly<Record<string, number>> = {
  // High-drain pressing, sprinting, and box-to-box instructions
  SPRINT_BACK_TO_DEFENDING: 0.14,
  PRESS_BACK_LINE: 0.12,
  INTERCEPTION_AGGRESSIVE: 0.11,
  MAN_MARK: 0.10,
  COME_BACK_ON_DEFENSE: 0.09,
  JOIN_THE_ATTACK: 0.09,
  GET_FORWARD: 0.08,
  MOVE_UP_TO_FIRST_LINE_FOR_SUPPORT: 0.08,
  OVERLAP_RUN: 0.08,
  UNDERLAP_RUN: 0.08,
  GET_IN_BEHIND: 0.07,
  INVERTED_RUN: 0.07,
  GET_INTO_THE_BOX_FOR_CROSS: 0.06,
  RUN_INTO_NEAR_ZONE: 0.06,
  STEP_UP: 0.05,
  FREE_ROAM: 0.05,
  CUT_PASSING_LANES: 0.04,
  ALWAYS_COVER_CENTER: 0.04,
  DRIFT_WIDE: 0.04,
  SUPPORT_WIDE: 0.04,
  SLOW_SPRINT_BACK_TO_DEFENDING: 0.04,

  // Energy-conserving / positional-anchor instructions
  SLOW_BACK_TO_DEFENDING: -0.06,
  INTERCEPTION_LOW: -0.05,
  STICK_TO_POSITION: -0.05,
  STAY_AT_LINE: -0.04,
  STAY_BACK_WHILE_ATTACKING: -0.04,
  STAY_FORWARD: -0.03,
  STAY_CENTRAL: -0.02,
  STAY_WIDE: -0.02,
  STAY_ON_EDGE_OF_BOX_FOR_CROSS: -0.02,
  GK_RUSH_NEVER: -0.03,
};

export function getMatchIntensityLevel(
  pack: SimDatapack,
  minute: number,
  scoreDiff: number
): number {
  const clampedDiff = clamp(Math.round(scoreDiff), -4, 4);
  const row = pack.matchIntensityMatrix.find((r) => r.scoreDiff === clampedDiff);
  if (!row) return 0;

  const bucket: 15 | 30 | 45 | 60 | 75 | 90 | 120 =
    minute <= 15
      ? 15
      : minute <= 30
        ? 30
        : minute <= 45
          ? 45
          : minute <= 60
            ? 60
            : minute <= 75
              ? 75
              : minute <= 90
                ? 90
                : 120;

  return row.byMinute[bucket];
}

/**
 * Extracts the normalized effort rate from EA's [range[0], range[1]] work-rate tuple.
 * In FC 26 tactical_roles.json, workRateRange[1] encodes the true effort tier
 * (0.0, 0.3, 0.5, 0.8, 1.0).
 */
export function extractWorkRateEffort(
  workRateRange: readonly [number, number]
): number {
  return clamp(workRateRange[1], 0, 1);
}

/**
 * Pure, deterministic per-tick stamina update driven by MatchIntensity,
 * fifaGameSettings tempo, role work_rate_range, role_modifiers, active instructions,
 * and the Relentless trait recovery bonus.
 */
export function stepPlayerStamina(
  pack: SimDatapack,
  input: StaminaStepInput
): StaminaStepResult {
  const assignedRole = resolveRole(pack, input.roleId);
  const effectiveRoleId =
    input.phase === 'in_possession'
      ? assignedRole.inPossession.effectiveRoleId
      : assignedRole.outOfPossession.effectiveRoleId;
  const effectiveRole = resolveRole(pack, effectiveRoleId);

  const intensityLevel = getMatchIntensityLevel(
    pack,
    input.minute,
    input.scoreDiff
  );
  const urgencyBoost =
    input.minute >= 75 && input.scoreDiff < 0
      ? clamp(
          ((input.minute - 75) / 15) * Math.min(2, Math.abs(input.scoreDiff)) * 0.09,
          0,
          0.18
        )
      : 0;
  const intensityMultiplier = clamp(
    1.0 + intensityLevel * 0.14 + urgencyBoost,
    0.82,
    1.6
  );

  const settingsTempoFactor = clamp(
    (0.92 + pack.matchSettings.gameSpeed * 0.08) *
      (0.4 * pack.matchSettings.buildupSpeedFactor +
        0.35 * pack.matchSettings.runFrequencyFactor +
        0.25 * pack.matchSettings.tackleAggressionFactor),
    0.75,
    1.35
  );

  const attEffort = extractWorkRateEffort(
    effectiveRole.inPossession.attackingWorkRateRange
  );
  const defEffort = extractWorkRateEffort(
    effectiveRole.outOfPossession.defensiveWorkRateRange
  );
  const workRateEffort =
    input.phase === 'in_possession'
      ? attEffort * 0.75 + defEffort * 0.25
      : defEffort * 0.75 + attEffort * 0.25;
  const workRateMultiplier = 0.65 + workRateEffort * 0.65;

  const roleMobilityFactor =
    0.8 +
    (effectiveRole.modifiers.mobilityBias - 0.9) * 0.75 +
    (effectiveRole.modifiers.widthBias - 0.9) * 0.25;

  const activeInstructions =
    input.instructionsOverride ?? effectiveRole.instructions;
  let instrRawDelta = 0;
  for (const instr of activeInstructions) {
    instrRawDelta += INSTRUCTION_ENERGY_COSTS[instr] ?? 0;
  }
  const instructionEffortDelta = clamp(instrRawDelta, -0.25, 0.45);

  const pressingMultiplier =
    0.8 + (clamp(input.pressingIntensity ?? 50, 0, 100) / 100) * 0.45;
  const staminaAttrNorm = clamp(input.staminaAttr, 1, 99) / 99;
  const staminaResistance = 1.22 - staminaAttrNorm * 0.44;

  const gkScale =
    input.isGoalkeeper || effectiveRole.position === 'GK' ? 0.28 : 1.0;
  const tickScale = clamp(input.tickDurationSeconds ?? 10, 0.5, 600) / 10;

  const effectiveBreak: MatchBreakKind =
    input.breakKind ?? (input.isHalftimeBreak ? 'halftime' : 'none');

  const extraTimeMultiplier =
    input.minute > 105 ? 1.18 : input.minute > 90 ? 1.12 : 1.0;

  const drain =
    effectiveBreak !== 'none'
      ? 0
      : BASE_TICK_DRAIN *
        tickScale *
        intensityMultiplier *
        settingsTempoFactor *
        workRateMultiplier *
        roleMobilityFactor *
        (1 + instructionEffortDelta) *
        pressingMultiplier *
        staminaResistance *
        gkScale *
        extraTimeMultiplier;

  const hasRelentlessPlus =
    input.playstylesPlus?.includes('relentless') ?? false;
  const hasRelentlessBase =
    !hasRelentlessPlus &&
    (input.playstylesBase?.includes('relentless') ?? false);
  const relentlessBonus = hasRelentlessPlus
    ? pack.relentlessTrait.plusRecoveryBonus
    : hasRelentlessBase
      ? pack.relentlessTrait.baseRecoveryBonus
      : 0;

  const breakRecoveryScale =
    effectiveBreak === 'halftime'
      ? 1.0
      : effectiveBreak === 'extra_time_start'
        ? 0.35
        : effectiveBreak === 'extra_time_half'
          ? 0.15
          : 0;

  const recovery =
    effectiveBreak !== 'none'
      ? (0.1 + relentlessBonus * 0.6) *
        (0.85 + clamp(input.staminaAttr, 1, 99) / 300) *
        breakRecoveryScale
      : BASE_TICK_DRAIN *
        tickScale *
        (0.08 + relentlessBonus * 1.6) *
        (1.15 - workRateEffort * 0.35);

  const prev = clamp(input.currentStamina, STAMINA_MIN, STAMINA_MAX);
  const nextStamina = clamp(prev - drain + recovery, STAMINA_MIN, STAMINA_MAX);

  return {
    stamina: nextStamina,
    delta: nextStamina - prev,
    drain,
    recovery,
    intensityLevel,
    intensityMultiplier,
    workRateEffort,
    instructionEffortDelta,
    roleMobilityFactor,
    relentlessBonus,
  };
}

/**
 * Pure efficiency/fatigue curve mapping current stamina [0.05..1.0] into
 * deterministic positioning and event-execution efficiency multipliers.
 */
export function computeFatigueFactor(
  stamina: number,
  config?: FatigueConfig
): FatigueFactorResult {
  if (config?.enabled === false) {
    return {
      efficiency: 1,
      positioningEfficiency: 1,
      eventEfficiency: 1,
      fatigueRatio: 0,
      band: 'peak',
    };
  }

  const s = clamp(stamina, STAMINA_MIN, STAMINA_MAX);
  const knee = clamp(config?.kneeThreshold ?? 0.7, 0.25, 0.95);
  const minEff = clamp(config?.minEfficiency ?? 0.62, 0.35, 0.95);

  let efficiency: number;
  if (s >= knee) {
    efficiency = 0.97 + 0.03 * ((s - knee) / Math.max(1e-6, 1 - knee));
  } else {
    const u = (knee - s) / Math.max(1e-6, knee - STAMINA_MIN);
    efficiency = 0.97 - (0.97 - minEff) * (0.65 * u + 0.35 * u * u);
  }
  efficiency = clamp(efficiency, minEff, 1);

  const posWeight = clamp(config?.positioningWeight ?? 1.0, 0, 1.5);
  const evtWeight = clamp(config?.eventWeight ?? 0.85, 0, 1.5);
  const positioningEfficiency = clamp(1 - (1 - efficiency) * posWeight, minEff, 1);
  const eventEfficiency = clamp(1 - (1 - efficiency) * evtWeight, minEff, 1);

  const band: FatigueBand =
    s >= 0.75
      ? 'peak'
      : s >= 0.5
        ? 'fit'
        : s >= 0.28
          ? 'tired'
          : 'exhausted';

  return {
    efficiency,
    positioningEfficiency,
    eventEfficiency,
    fatigueRatio: 1 - efficiency,
    band,
  };
}
