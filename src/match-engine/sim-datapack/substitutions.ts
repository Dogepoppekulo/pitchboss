import { resolveRole } from './loader';
import { clamp } from './math';
import {
  computeFatigueFactor,
  extractWorkRateEffort,
  getMatchIntensityLevel,
  INSTRUCTION_ENERGY_COSTS,
} from './stamina';
import {
  BenchPlayerState,
  OnPitchPlayerState,
  PositionFitTier,
  SimDatapack,
  SubstitutionCandidateScore,
  SubstitutionContext,
  SubstitutionSuggestion,
} from './types';

type PosDept = 'gk' | 'def' | 'mid' | 'att';

const AGGRESSIVE_INSTRUCTIONS = new Set([
  'INTERCEPTION_AGGRESSIVE',
  'MAN_MARK',
  'STEP_UP',
  'PRESS_BACK_LINE',
]);

function getPositionDepartment(pos: string): PosDept {
  const p = pos.trim().toUpperCase();
  if (p === 'GK') return 'gk';
  if (p === 'CB' || p === 'FB' || p === 'LB' || p === 'RB' || p === 'LWB' || p === 'RWB') {
    return 'def';
  }
  if (p === 'WG' || p === 'LW' || p === 'RW' || p === 'ST' || p === 'CF') {
    return 'att';
  }
  return 'mid';
}

function getPositionFit(
  bench: BenchPlayerState,
  targetPosition: string,
  targetIsGk: boolean
): { tier: PositionFitTier; score: number } {
  const benchIsGk = Boolean(bench.isGoalkeeper) || getPositionDepartment(bench.primaryPosition) === 'gk';
  if (benchIsGk !== targetIsGk) {
    return { tier: 'out_of_position', score: 0 };
  }

  const targetUpper = targetPosition.trim().toUpperCase();
  if (bench.primaryPosition.trim().toUpperCase() === targetUpper) {
    return { tier: 'primary', score: 1.0 };
  }
  if (bench.secondaryPositions.some((p) => p.trim().toUpperCase() === targetUpper)) {
    return { tier: 'secondary', score: 0.94 };
  }
  const targetDept = getPositionDepartment(targetUpper);
  const benchDept = getPositionDepartment(bench.primaryPosition);
  if (
    benchDept === targetDept ||
    bench.secondaryPositions.some((p) => getPositionDepartment(p) === targetDept)
  ) {
    return { tier: 'department', score: 0.78 };
  }
  return { tier: 'out_of_position', score: 0.45 };
}

/**
 * Pure, deterministic evaluation of all on-pitch players as substitution candidates
 * based on remaining stamina, fatigue factor, role/instruction workload, scoreline/minute
 * urgency, and booking risk.
 */
export function evaluateSubstitutionCandidates(
  pack: SimDatapack,
  onPitch: readonly OnPitchPlayerState[],
  context: SubstitutionContext
): SubstitutionCandidateScore[] {
  const intensityLevel = getMatchIntensityLevel(pack, context.minute, context.scoreDiff);
  const isExtraTime = Boolean(context.isExtraTime) || context.minute > 90;
  const pressScale = clamp(context.pressingIntensity ?? 50, 0, 100) / 100;

  const results: SubstitutionCandidateScore[] = onPitch.map((player) => {
    const fatigue = computeFatigueFactor(player.stamina, context.fatigueConfig);
    const role = resolveRole(pack, player.roleId);
    const effectiveRole = resolveRole(pack, role.inPossession.effectiveRoleId);

    const attEffort = extractWorkRateEffort(effectiveRole.inPossession.attackingWorkRateRange);
    const defEffort = extractWorkRateEffort(effectiveRole.outOfPossession.defensiveWorkRateRange);
    const avgWorkRate = (attEffort + defEffort) / 2;

    const activeInstructions = player.instructionsOverride ?? effectiveRole.instructions;
    let instrEnergy = 0;
    let hasAggressiveInstr = false;
    for (const instr of activeInstructions) {
      instrEnergy += INSTRUCTION_ENERGY_COSTS[instr] ?? 0;
      if (AGGRESSIVE_INSTRUCTIONS.has(instr)) hasAggressiveInstr = true;
    }

    const fatiguePressure =
      (1 - fatigue.efficiency) * 1.45 +
      (player.stamina < 0.45 ? (0.45 - player.stamina) * 0.7 : 0) +
      (player.stamina < 0.28 ? 0.15 : 0);

    const roleLoadPressure =
      (avgWorkRate * 0.12 + clamp(instrEnergy, 0, 0.45) * 0.25 + pressScale * 0.06) *
      (1 - clamp(player.stamina, 0, 1));

    const minuteBase =
      context.minute < 46
        ? 0
        : isExtraTime
          ? 0.22
          : clamp((context.minute - 46) / 39, 0, 1) * 0.18;
    const minuteUrgencyPressure = minuteBase + Math.max(0, intensityLevel) * 0.02;

    const dept = getPositionDepartment(player.position || role.position);
    let tacticalNeedPressure = 0;
    if (context.minute >= 60 && context.scoreDiff < 0 && (dept === 'att' || dept === 'mid')) {
      tacticalNeedPressure = 0.1 + (1 - clamp(player.stamina, 0, 1)) * 0.1;
    } else if (context.minute >= 70 && context.scoreDiff === 1 && (dept === 'def' || dept === 'mid')) {
      tacticalNeedPressure = 0.08 + (1 - clamp(player.stamina, 0, 1)) * 0.08;
    }

    const bookingRiskPressure = player.hasYellowCard
      ? dept === 'def' || role.position === 'DM' || hasAggressiveInstr
        ? 0.18
        : 0.08
      : 0;

    const isGk = Boolean(player.isGoalkeeper) || role.position === 'GK';
    const rawSum =
      fatiguePressure +
      roleLoadPressure +
      minuteUrgencyPressure +
      tacticalNeedPressure +
      bookingRiskPressure;
    const urgencyScore = clamp(isGk && player.stamina >= 0.25 ? rawSum * 0.1 : rawSum, 0, 1.5);

    const shouldSub =
      !(isGk && player.stamina >= 0.25) &&
      (urgencyScore >= 0.38 ||
        (context.minute >= 55 && player.stamina <= 0.3) ||
        (isExtraTime && player.stamina <= 0.4));

    const reasons: string[] = [];
    if (fatigue.band === 'exhausted') reasons.push('exhausted');
    else if (fatigue.band === 'tired') reasons.push('tired');
    if (avgWorkRate >= 0.75 || instrEnergy >= 0.15) reasons.push('high_role_workload');
    if (context.minute >= 70 && intensityLevel >= 2) reasons.push('late_match_urgency');
    if (context.minute >= 60 && context.scoreDiff < 0 && (dept === 'att' || dept === 'mid')) {
      reasons.push('tactical_chase_fresh_legs');
    } else if (context.minute >= 70 && context.scoreDiff === 1 && (dept === 'def' || dept === 'mid')) {
      reasons.push('defend_narrow_lead');
    }
    if (bookingRiskPressure >= 0.18) reasons.push('yellow_card_risk');

    return {
      playerId: player.playerId,
      slotIndex: player.slotIndex,
      roleId: role.id,
      stamina: player.stamina,
      fatigueFactor: fatigue.efficiency,
      fatigueBand: fatigue.band,
      urgencyScore,
      shouldSub,
      reasons,
      breakdown: {
        fatiguePressure,
        roleLoadPressure,
        minuteUrgencyPressure,
        tacticalNeedPressure,
        bookingRiskPressure,
      },
    };
  });

  results.sort(
    (a, b) =>
      b.urgencyScore - a.urgencyScore ||
      a.stamina - b.stamina ||
      a.slotIndex - b.slotIndex ||
      a.playerId.localeCompare(b.playerId)
  );
  return results;
}

/**
 * Pure, deterministic substitution suggestion matcher pairing top on-pitch
 * candidates with optimal unused bench players.
 */
export function suggestSubstitutions(
  pack: SimDatapack,
  onPitch: readonly OnPitchPlayerState[],
  bench: readonly BenchPlayerState[],
  context: SubstitutionContext
): SubstitutionSuggestion[] {
  if (context.substitutionsRemaining <= 0 || bench.length === 0 || onPitch.length === 0) {
    return [];
  }

  const maxCount = Math.min(
    context.substitutionsRemaining,
    context.maxSuggestions ?? 3,
    bench.length
  );
  const candidates = evaluateSubstitutionCandidates(pack, onPitch, context);
  const pitchById = new Map(onPitch.map((p) => [p.playerId, p]));

  const eligible = candidates.filter(
    (c) =>
      c.shouldSub ||
      (context.minute >= 68 &&
        context.scoreDiff < 0 &&
        !pitchById.get(c.playerId)?.isGoalkeeper &&
        c.urgencyScore >= 0.26)
  );

  const usedBenchIds = new Set<string>();
  const suggestions: SubstitutionSuggestion[] = [];

  for (const cand of eligible) {
    if (suggestions.length >= maxCount) break;
    const outPlayer = pitchById.get(cand.playerId);
    if (!outPlayer) continue;

    const outRole = resolveRole(pack, outPlayer.roleId);
    const targetPos = outPlayer.position || outRole.position;
    const outIsGk = Boolean(outPlayer.isGoalkeeper) || outRole.position === 'GK';
    const outFatigue = computeFatigueFactor(outPlayer.stamina, context.fatigueConfig);
    const outEffectiveOvr = outPlayer.ovr * outFatigue.eventEfficiency;

    let bestPick: {
      bench: BenchPlayerState;
      fit: { tier: PositionFitTier; score: number };
      priorityScore: number;
      effGain: number;
    } | null = null;

    for (const sub of bench) {
      if (usedBenchIds.has(sub.playerId)) continue;
      const fit = getPositionFit(sub, targetPos, outIsGk);
      if (fit.score < 0.78) continue;

      const subFatigue = computeFatigueFactor(sub.stamina, context.fatigueConfig);
      const subEffectiveOvr = sub.ovr * subFatigue.eventEfficiency * fit.score;
      const effGain = subEffectiveOvr - outEffectiveOvr;

      const canSubDespiteSmallDrop =
        cand.stamina <= 0.28 || cand.breakdown.bookingRiskPressure >= 0.18;
      if (effGain <= -4 && !canSubDespiteSmallDrop) continue;

      const roleAffinityBonus = sub.preferredRoleIds?.some(
        (rid) => rid.trim().toUpperCase() === outRole.id.toUpperCase()
      )
        ? 0.08
        : 0;

      const priorityScore =
        cand.urgencyScore * 0.55 +
        fit.score * 0.3 +
        clamp(effGain / 18, -0.25, 0.35) +
        roleAffinityBonus;

      if (
        !bestPick ||
        priorityScore > bestPick.priorityScore ||
        (priorityScore === bestPick.priorityScore &&
          (sub.ovr > bestPick.bench.ovr ||
            (sub.ovr === bestPick.bench.ovr &&
              sub.playerId.localeCompare(bestPick.bench.playerId) < 0)))
      ) {
        bestPick = { bench: sub, fit, priorityScore, effGain };
      }
    }

    if (bestPick) {
      usedBenchIds.add(bestPick.bench.playerId);
      suggestions.push({
        outPlayerId: cand.playerId,
        inPlayerId: bestPick.bench.playerId,
        slotIndex: cand.slotIndex,
        targetRoleId: outRole.id,
        priorityScore: bestPick.priorityScore,
        expectedEfficiencyGain: bestPick.effGain,
        positionFit: bestPick.fit.tier,
        reasons: cand.reasons,
      });
    }
  }

  return suggestions;
}
