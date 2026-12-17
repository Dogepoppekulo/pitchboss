import { resolveRole } from './loader';
import { clamp, evalCurve } from './math';
import { computeFatigueFactor } from './stamina';
import {
  BuildUpStyle,
  PitchLine,
  PossessionPhase,
  PositioningInput,
  RoleFamiliarity,
  SimDatapack,
  SupportZoneSpec,
  TargetPositionResult,
  WidthBand,
} from './types';

function getFamiliarityExecution(
  pack: SimDatapack,
  familiarity: RoleFamiliarity,
  phase: PossessionPhase
): number {
  const fp = pack.familiarityParams;
  if (phase === 'in_possession') {
    switch (familiarity) {
      case 'unfamiliar':
        return fp.supportSpeedModifierForUnfamiliar;
      case 'base':
        return fp.ratioAttackingWorkRateForNovice;
      case 'plus':
        return fp.ratioAttackingWorkRateForIntermediate;
      case 'plus_plus':
        return 1.0;
    }
  }
  switch (familiarity) {
    case 'unfamiliar':
      return fp.markSpeedModifierForUnfamiliar;
    case 'base':
      return fp.ratioDefensiveWorkRateForNovice;
    case 'plus':
      return fp.ratioDefensiveWorkRateForIntermediate;
    case 'plus_plus':
      return 1.0;
  }
}

function getBuildUpStyleKey(style: BuildUpStyle): string {
  switch (style) {
    case 'short_passing':
      return 'style0';
    case 'balanced':
      return 'style1';
    case 'counter':
      return 'style2';
  }
}

function getUrgencyFactor(
  pack: SimDatapack,
  minute: number,
  scoreDiff: number
): number {
  // MatchIntensity matrix + FC27 late-game urgency (minute >= 75 when trailing)
  const clampedDiff = clamp(Math.round(scoreDiff), -4, 4);
  const row = pack.matchIntensityMatrix.find((r) => r.scoreDiff === clampedDiff);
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
  const matrixVal = row ? row.byMinute[bucket] : 0;
  if (minute >= 75 && scoreDiff < 0) {
    const lateSurge = ((minute - 75) / 15) * Math.min(2, Math.abs(scoreDiff)) * 0.5;
    return clamp(lateSurge + Math.abs(matrixVal) * 0.15, 0, 1);
  }
  return matrixVal > 0 ? clamp(matrixVal * 0.1, 0, 0.25) : 0;
}

function computeWidthScale(widthBand: WidthBand, offensiveWidth: number): number {
  const teamScale = 0.75 + (clamp(offensiveWidth, 0, 100) / 100) * 0.5;
  switch (widthBand) {
    case 'centre':
      return 0.65 * teamScale;
    case 'narrow':
      return 0.8 * teamScale;
    case 'fixed':
      return 0.95 * teamScale;
    case 'semi_wide':
      return 1.08 * teamScale;
    case 'wide':
      return 1.2 * teamScale;
  }
}

function computeSupportDelta(
  zone: SupportZoneSpec,
  baseZ: number,
  ballX: number,
  ballZ: number,
  phase: PossessionPhase
): { dx: number; dz: number } {
  if (phase !== 'in_possession' || zone.areaKind === 'default') {
    return { dx: 0, dz: 0 };
  }

  const sameSide = (baseZ - 0.5) * (ballZ - 0.5) >= 0;
  const lateralRate = sameSide
    ? zone.lateralOffsetThisSide
    : zone.lateralOffsetOtherSide;
  const dz = (ballZ - baseZ) * lateralRate * 0.22;

  // Longitudinal step-up/down toward ball line
  const dxStepUp =
    zone.upperLineStepUpCount > 0 ? zone.upperLineStepUpRate * 0.05 : 0;
  const dxStepDown =
    zone.lowerLineStepDownCount > 0 ? zone.lowerLineStepDownRate * 0.04 : 0;
  const ballRelative = ballX - 0.5;
  const dx = ballRelative >= 0 ? dxStepUp : -dxStepDown;

  return { dx, dz };
}

function computeInstructionOffsets(
  instructions: readonly string[],
  baseZ: number,
  phase: PossessionPhase
): { dx: number; dz: number } {
  let dx = 0;
  let dz = 0;
  const sideSign = baseZ >= 0.5 ? 1 : -1;

  for (const instr of instructions) {
    switch (instr) {
      case 'STAY_FORWARD':
        dx += phase === 'in_possession' ? 0.06 : 0.04;
        break;
      case 'GET_IN_BEHIND':
        if (phase === 'in_possession') dx += 0.07;
        break;
      case 'STAY_BACK_WHILE_ATTACKING':
        if (phase === 'in_possession') dx -= 0.06;
        break;
      case 'COME_BACK_ON_DEFENSE':
        if (phase === 'out_of_possession') dx -= 0.07;
        break;
      case 'DROP_BACK_BETWEEN_DEFENDERS':
      case 'DROP_BACK_TO_SUPPORT':
        dx -= 0.05;
        break;
      case 'COME_SHORT':
      case 'DEEP_LYING_PLAYMAKER':
      case 'FALSE_9':
        if (phase === 'in_possession') dx -= 0.04;
        break;
      case 'GET_FORWARD':
      case 'JOIN_THE_ATTACK':
      case 'MOVE_UP_TO_FIRST_LINE_FOR_SUPPORT':
        if (phase === 'in_possession') dx += 0.05;
        break;
      case 'STAY_WIDE':
      case 'DRIFT_WIDE':
      case 'OVERLAP_RUN':
        dz += sideSign * 0.05;
        break;
      case 'CUT_INSIDE':
      case 'INVERTED_RUN':
      case 'UNDERLAP_RUN':
      case 'STAY_CENTRAL':
        dz -= sideSign * 0.055;
        break;
      case 'STAY_HALF_WIDE':
        dz += sideSign * 0.025;
        break;
      case 'FREE_ROAM':
        dx += 0.015;
        break;
      default:
        break;
    }
  }
  return { dx: clamp(dx, -0.14, 0.14), dz: clamp(dz, -0.14, 0.14) };
}

/**
 * Computes the deterministic target (x, z) coordinates for a slot/player in [0..1] pitch space.
 * X = longitudinal [0 = own goal .. 1 = opp goal], Z = lateral [0 = left .. 1 = right].
 */
export function computePlayerTargetPosition(
  pack: SimDatapack,
  input: PositioningInput
): TargetPositionResult {
  const assignedRole = resolveRole(pack, input.roleId);
  const effectiveRoleId =
    input.phase === 'in_possession'
      ? assignedRole.inPossession.effectiveRoleId
      : assignedRole.outOfPossession.effectiveRoleId;
  const effectiveRole = resolveRole(pack, effectiveRoleId);

  const famExec = getFamiliarityExecution(pack, input.familiarity, input.phase);
  const fatiguePos =
    input.stamina !== undefined
      ? computeFatigueFactor(input.stamina, input.fatigueConfig).positioningEfficiency
      : 1.0;
  const execScale = famExec * fatiguePos;
  const ballX = clamp(input.ball.x, 0, 1);
  const ballZ = clamp(input.ball.z, 0, 1);

  const curveX = evalCurve(effectiveRole.curves.longitudinalPositionX, ballX);
  const curveOffsetZ = evalCurve(effectiveRole.curves.lateralOffsetRateZ, ballX);

  const lineBlend =
    input.phase === 'in_possession'
      ? effectiveRole.inPossession.lineMoveRate * execScale
      : 0.45 * execScale;

  // In possession blends slot.baseX with role's longitudinal curve; out of possession anchors closer to slot.baseX
  let x =
    input.phase === 'in_possession'
      ? input.slot.baseX * (1 - lineBlend) + curveX * lineBlend
      : input.slot.baseX * (1 - lineBlend * 0.45) +
        (curveX * 0.72 + ballX * 0.15) * (lineBlend * 0.45);

  const widthScale = computeWidthScale(
    effectiveRole.inPossession.widthBand,
    input.mentality.offensiveWidth
  );
  const lateralPull =
    (ballZ - input.slot.baseZ) *
    curveOffsetZ *
    effectiveRole.inPossession.columnMoveRate *
    0.18 *
    execScale;
  let z = 0.5 + (input.slot.baseZ - 0.5) * widthScale + lateralPull;

  const zone = input.useSecondarySupport
    ? effectiveRole.supportZones.secondary
    : effectiveRole.supportZones.primary;
  const supportDelta = computeSupportDelta(
    zone,
    input.slot.baseZ,
    ballX,
    ballZ,
    input.phase
  );
  x += supportDelta.dx * execScale;
  z += supportDelta.dz * execScale;

  // Mentality + normPosOffsetCurves + late-game urgency
  const styleKey = getBuildUpStyleKey(input.mentality.buildUpStyle);
  const lineKey: PitchLine = effectiveRole.inPossession.line;
  const modeCurves =
    input.phase === 'in_possession'
      ? pack.normPosOffsetCurves.attacking
      : pack.normPosOffsetCurves.defensive;
  const styleCurve = modeCurves[styleKey]?.[lineKey];
  const styleOffset = styleCurve ? evalCurve(styleCurve, ballX) : 0;

  const lineHeightOffset =
    ((clamp(input.mentality.lineHeight, 0, 100) - 50) / 50) *
    (input.phase === 'out_of_possession' ? 0.08 : 0.05);
  const urgencyFactor = getUrgencyFactor(
    pack,
    input.mentality.minute,
    input.mentality.scoreDiff
  );
  const urgencyPush =
    effectiveRole.position === 'GK'
      ? 0
      : urgencyFactor * (input.phase === 'in_possession' ? 0.07 : 0.05);
  const mentalityDeltaX = styleOffset * 0.5 + lineHeightOffset + urgencyPush;
  x += mentalityDeltaX;

  const activeInstructions =
    input.instructionsOverride ?? effectiveRole.instructions;
  const instrDelta = computeInstructionOffsets(
    activeInstructions,
    input.slot.baseZ,
    input.phase
  );
  x += instrDelta.dx * execScale;
  z += instrDelta.dz * execScale;

  const maxX = effectiveRole.position === 'GK' ? 0.22 : 0.98;
  x = clamp(x, 0.02, maxX);
  z = clamp(z, 0.03, 0.97);

  return {
    x,
    z,
    effectiveRoleId: effectiveRole.id,
    familiarityExecution: famExec,
    fatigueFactor: fatiguePos,
    curveX,
    curveOffsetZ,
    supportDeltaX: supportDelta.dx * execScale,
    supportDeltaZ: supportDelta.dz * execScale,
    instructionDeltaX: instrDelta.dx * execScale,
    instructionDeltaZ: instrDelta.dz * execScale,
    mentalityDeltaX,
    urgencyFactor,
  };
}
