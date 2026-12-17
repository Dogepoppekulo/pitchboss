import { resolveRole } from './loader';
import { clamp, createDerivedTickRng, deriveTickSeed, evalCurve } from './math';
import { computeFatigueFactor } from './stamina';
import {
  BonusCombinationMode,
  EventParticipantBreakdown,
  EventResolutionInput,
  EventResolutionResult,
  FatigueConfig,
  NormalizedTacticalRole,
  PlayerAttributes,
  PlayerEventProfile,
  PossessionPhase,
  RoleFamiliarity,
  SimDatapack,
  SimEventType,
} from './types';

function computeBaseAttributeScore(
  eventType: SimEventType,
  isAttacker: boolean,
  attrs: PlayerAttributes,
  isGk?: boolean
): number {
  if (isAttacker) {
    switch (eventType) {
      case 'pass':
        return (
          attrs.shortPassing * 0.3 +
          attrs.longPassing * 0.2 +
          attrs.vision * 0.22 +
          attrs.composure * 0.15 +
          attrs.ballControl * 0.13
        );
      case 'duel':
        return (
          attrs.dribbling * 0.26 +
          attrs.agility * 0.2 +
          attrs.balance * 0.18 +
          attrs.strength * 0.18 +
          attrs.ballControl * 0.18
        );
      case 'shot':
        return (
          attrs.finishing * 0.34 +
          attrs.shotPower * 0.22 +
          attrs.longShots * 0.16 +
          attrs.composure * 0.15 +
          attrs.positioning * 0.13
        );
    }
  }

  // Defender / Goalkeeper
  if (eventType === 'shot' && isGk) {
    const reflexes = attrs.gkReflexes ?? attrs.reactions;
    const diving = attrs.gkDiving ?? attrs.agility;
    const positioning = attrs.gkPositioning ?? attrs.positioning;
    const handling = attrs.gkHandling ?? attrs.ballControl;
    return (
      reflexes * 0.32 +
      diving * 0.28 +
      positioning * 0.24 +
      handling * 0.16
    );
  }

  switch (eventType) {
    case 'pass':
      return (
        attrs.interceptions * 0.38 +
        attrs.defensiveAwareness * 0.28 +
        attrs.reactions * 0.2 +
        attrs.acceleration * 0.14
      );
    case 'duel':
      return (
        attrs.standingTackle * 0.3 +
        attrs.strength * 0.22 +
        attrs.defensiveAwareness * 0.22 +
        attrs.aggression * 0.14 +
        attrs.reactions * 0.12
      );
    case 'shot':
      return (
        attrs.defensiveAwareness * 0.32 +
        attrs.interceptions * 0.28 +
        attrs.reactions * 0.22 +
        attrs.strength * 0.18
      );
  }
}

function getFamiliarityFactor(fam: RoleFamiliarity): number {
  switch (fam) {
    case 'unfamiliar':
      return 0.9;
    case 'base':
      return 0.96;
    case 'plus':
      return 1.02;
    case 'plus_plus':
      return 1.06;
  }
}

function computeRoleMultiplier(
  pack: SimDatapack,
  role: NormalizedTacticalRole,
  eventType: SimEventType,
  isAttacker: boolean,
  familiarity: RoleFamiliarity
): number {
  const m = role.modifiers;
  const w11 = pack.evalMultiplier11v11.statsGroupWeight;
  // Blend the relevant role bias with the 11v11 statsGroupWeight scale
  let rawBias = 1.0;
  if (isAttacker) {
    if (eventType === 'pass') {
      rawBias = m.progressionBias * 0.65 + m.supportBias * 0.35;
    } else if (eventType === 'duel') {
      rawBias = m.mobilityBias * 0.55 + m.widthBias * 0.25 + m.attackBias * 0.2;
    } else {
      rawBias = m.attackBias * 0.75 + m.mobilityBias * 0.25;
    }
  } else {
    if (eventType === 'pass') {
      rawBias = m.defenseBias * 0.55 + m.mobilityBias * 0.45;
    } else if (eventType === 'duel') {
      rawBias = m.defenseBias * 0.65 + m.supportBias * 0.35;
    } else {
      rawBias = m.defenseBias * 0.8 + m.supportBias * 0.2;
    }
  }

  const evalWeight = w11[isAttacker ? 0 : 1] ?? 1.0;
  const scaledBias = 1 + (rawBias - 1) * (0.45 + evalWeight * 0.2);
  return scaledBias * getFamiliarityFactor(familiarity);
}

function computeInstructionMultiplier(
  instructions: readonly string[],
  eventType: SimEventType,
  isAttacker: boolean
): number {
  let delta = 0;
  for (const instr of instructions) {
    if (isAttacker) {
      if (eventType === 'pass') {
        if (
          instr === 'DEEP_LYING_PLAYMAKER' ||
          instr === 'COME_SHORT' ||
          instr === 'FREE_ROAM'
        ) {
          delta += 0.03;
        }
        if (instr === 'STAY_FORWARD') delta -= 0.015;
      } else if (eventType === 'duel') {
        if (
          instr === 'TARGET_MAN' ||
          instr === 'OVERLAP_RUN' ||
          instr === 'UNDERLAP_RUN' ||
          instr === 'CUT_INSIDE'
        ) {
          delta += 0.03;
        }
      } else if (eventType === 'shot') {
        if (
          instr === 'GET_IN_BEHIND' ||
          instr === 'STAY_FORWARD' ||
          instr === 'GET_INTO_THE_BOX_FOR_CROSS'
        ) {
          delta += 0.04;
        }
        if (instr === 'DROP_BACK_TO_SUPPORT') delta -= 0.02;
      }
    } else {
      if (instr === 'INTERCEPTION_AGGRESSIVE' || instr === 'MAN_MARK') {
        delta += eventType === 'pass' || eventType === 'duel' ? 0.04 : 0.02;
      } else if (instr === 'INTERCEPTION_LOW') {
        if (eventType === 'pass') delta -= 0.02;
      } else if (instr === 'STAY_BACK_WHILE_ATTACKING' || instr === 'STEP_UP') {
        delta += 0.025;
      } else if (instr === 'GK_RUSH_SWEEPER' && eventType === 'shot') {
        delta += 0.03;
      }
    }
  }
  return clamp(1 + delta, 0.88, 1.15);
}

function getPositionBonusPct(
  pack: SimDatapack,
  role: NormalizedTacticalRole,
  tier: number
): number {
  const row = pack.positionBonuses.find((r) => r.tier === tier);
  if (!row) return 0;
  const line = role.inPossession.line;
  const raw =
    line === 'gk'
      ? row.gk
      : line === 'df'
        ? row.def
        : line === 'fw'
          ? row.att
          : row.mid;
  return raw / 100;
}

const MATCHING_PLAYSTYLES: Record<SimEventType, { att: Set<string>; def: Set<string> }> = {
  pass: {
    att: new Set([
      'incisive_pass',
      'pinged_pass',
      'long_ball_pass',
      'tiki_taka',
      'whipped_pass',
      'trivela',
      'dead_ball',
    ]),
    def: new Set(['intercept', 'anticipate', 'block']),
  },
  duel: {
    att: new Set([
      'first_touch',
      'press_proven',
      'rapid',
      'technical',
      'trickster',
      'quick_step',
      'flair',
      'aerial',
      'relentless',
    ]),
    def: new Set(['bruiser', 'anticipate', 'jockey', 'slide_tackle', 'aerial', 'relentless']),
  },
  shot: {
    att: new Set([
      'finesse_shot',
      'chip_shot',
      'power_shot',
      'power_header',
      'acrobatic',
      'trivela',
      'low_driven_shot',
      'gamechanger',
    ]),
    def: new Set(['block', 'footwork', 'far_reach', 'deflector', 'rush_out', 'cross_claimer']),
  },
};

function computePlayStyleBonus(
  pack: SimDatapack,
  profile: PlayerEventProfile,
  eventType: SimEventType,
  isAttacker: boolean,
  shotDistanceNorm: number
): { bonusPct: number; applied: string[] } {
  const matching = isAttacker
    ? MATCHING_PLAYSTYLES[eventType].att
    : MATCHING_PLAYSTYLES[eventType].def;

  let bonusPct = 0;
  const applied: string[] = [];

  for (const slug of profile.playstylesPlus) {
    if (!matching.has(slug)) continue;
    const ps = pack.playstylesBySlug.get(slug);
    if (!ps) continue;
    bonusPct += ps.plusBonusPct;
    applied.push(`${slug}+`);
  }

  for (const slug of profile.playstylesBase) {
    if (!matching.has(slug) || profile.playstylesPlus.includes(slug)) continue;
    const ps = pack.playstylesBySlug.get(slug);
    if (!ps) continue;
    bonusPct += ps.baseBonusPct;
    applied.push(slug);
  }

  // Evaluate GK FloatCurve bonus if goalkeeper has GK PlayStyles on a shot event
  if (!isAttacker && eventType === 'shot' && profile.isGoalkeeper) {
    const gkCurveMap = pack.gkPlaystyleCurves;
    for (const slug of profile.playstylesPlus) {
      const c = gkCurveMap[slug]?.plus?.['score_bonus'] ?? gkCurveMap[slug]?.plus?.['scalar'];
      if (c) bonusPct += evalCurve(c, shotDistanceNorm) * 0.04;
    }
    for (const slug of profile.playstylesBase) {
      if (profile.playstylesPlus.includes(slug)) continue;
      const c = gkCurveMap[slug]?.base?.['score_bonus'] ?? gkCurveMap[slug]?.base?.['scalar'];
      if (c) bonusPct += evalCurve(c, shotDistanceNorm) * 0.04;
    }
  }

  return { bonusPct: clamp(bonusPct, 0, 0.25), applied };
}

function evaluateParticipant(
  pack: SimDatapack,
  profile: PlayerEventProfile,
  eventType: SimEventType,
  phase: PossessionPhase,
  isAttacker: boolean,
  bonusMode: BonusCombinationMode,
  positionBonusTier: number,
  shotDistanceNorm: number,
  fatigueConfig?: FatigueConfig
): EventParticipantBreakdown {
  const assignedRole = resolveRole(pack, profile.roleId);
  const effectiveRoleId =
    phase === 'in_possession'
      ? assignedRole.inPossession.effectiveRoleId
      : assignedRole.outOfPossession.effectiveRoleId;
  const role = resolveRole(pack, effectiveRoleId);

  const baseAttrScore = computeBaseAttributeScore(
    eventType,
    isAttacker,
    profile.attributes,
    profile.isGoalkeeper
  );
  const roleMultiplier = computeRoleMultiplier(
    pack,
    role,
    eventType,
    isAttacker,
    profile.familiarity
  );
  const instructions = profile.instructionsOverride ?? role.instructions;
  const instructionMultiplier = computeInstructionMultiplier(
    instructions,
    eventType,
    isAttacker
  );
  const positionBonusPct = getPositionBonusPct(pack, role, positionBonusTier);
  const { bonusPct: playstyleBonusPct, applied } = computePlayStyleBonus(
    pack,
    profile,
    eventType,
    isAttacker,
    shotDistanceNorm
  );

  const fatigueFactor =
    profile.stamina !== undefined
      ? computeFatigueFactor(profile.stamina, fatigueConfig).eventEfficiency
      : 1.0;

  // Explicit bonus combination choice:
  // - 'multiplicative': base * roleMultiplier * instructionMultiplier * (1 + posBonus) * (1 + playstyleBonus) * fatigueFactor
  // - 'additive_normalized': base * (1 + clamp((roleMultiplier - 1) + (instructionMultiplier - 1) + posBonus + playstyleBonus, -0.40, 0.45)) * fatigueFactor
  const rawCombinedScore =
    bonusMode === 'multiplicative'
      ? baseAttrScore *
        roleMultiplier *
        instructionMultiplier *
        (1 + positionBonusPct) *
        (1 + playstyleBonusPct)
      : baseAttrScore *
        (1 +
          clamp(
            roleMultiplier -
              1 +
              (instructionMultiplier - 1) +
              positionBonusPct +
              playstyleBonusPct,
            -0.4,
            0.45
          ));
  const effectiveScore = rawCombinedScore * fatigueFactor;

  return {
    playerId: profile.playerId,
    roleId: role.id,
    baseAttrScore,
    roleMultiplier,
    instructionMultiplier,
    positionBonusPct,
    playstyleBonusPct,
    fatigueFactor,
    effectiveScore,
    appliedPlaystyles: applied,
  };
}

/**
 * Pure, deterministic discrete event resolution (pass / duel / shot).
 */
export function resolveDiscreteEvent(
  pack: SimDatapack,
  input: EventResolutionInput
): EventResolutionResult {
  const bonusMode: BonusCombinationMode = input.bonusMode ?? 'multiplicative';
  const positionBonusTier = input.positionBonusTier ?? 0;
  const shotDistanceNorm = clamp(input.shotDistanceNorm ?? 0.35, 0, 1);
  const salt = input.eventSalt ?? `${input.eventType}:${input.attacker.playerId}:${input.defender.playerId}`;

  const attacker = evaluateParticipant(
    pack,
    input.attacker,
    input.eventType,
    input.phase,
    true,
    bonusMode,
    positionBonusTier,
    shotDistanceNorm,
    input.fatigueConfig
  );
  const defender = evaluateParticipant(
    pack,
    input.defender,
    input.eventType,
    input.phase,
    false,
    bonusMode,
    positionBonusTier,
    shotDistanceNorm,
    input.fatigueConfig
  );

  const diff = attacker.effectiveScore - defender.effectiveScore;
  const logistic = 1 / (1 + Math.exp(-diff / 14));
  const successProbability = clamp(logistic, 0.03, 0.97);

  const seed = deriveTickSeed(input.matchId, input.minute, input.tickIndex, salt);
  const rng = createDerivedTickRng(input.matchId, input.minute, input.tickIndex, salt);
  const roll = rng.nextFloat();

  return {
    eventType: input.eventType,
    bonusMode,
    seed,
    roll,
    successProbability,
    success: roll < successProbability,
    attacker,
    defender,
  };
}
