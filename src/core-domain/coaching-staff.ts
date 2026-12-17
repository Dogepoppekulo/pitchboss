import {
  BuildUpStyle,
  Club,
  ClubCoachingStaff,
  ClubManager,
  CoachAttributes,
  CoachDepartment,
  CoachProfile,
  CoachWorkloadStatus,
  ConcreteTacticalVision,
  DefensiveApproach,
  DefensiveLineHeight,
  MatchZone,
  Mentality,
  Player,
  PositionGroup,
  PressingStyle,
  SquadRankLabel,
  TacticalKnowledgeTier,
  TacticalVision,
  TeamTactics,
  TempoStyle,
  WidthStyle,
  getPositionGroup,
} from './types';

export interface TacticalVisionMeta {
  id: TacticalVision;
  label: string;
  legacyLabel?: string;
  description: string;
  buildUpStyle: BuildUpStyle;
  defensiveApproach: DefensiveApproach;
  lineHeight: number;
  mentality: Mentality;
  defensiveLine: DefensiveLineHeight;
  pressing: PressingStyle;
  tempo: TempoStyle;
  width: WidthStyle;
  keyAttributes: string[];
}

export const CONCRETE_TACTICAL_VISIONS: ConcreteTacticalVision[] = [
  'BALANCED',
  'POSSESSION',
  'HIGH_PRESSING',
  'WING_PLAY',
  'COUNTER_ATTACK',
  'PARK_THE_BUS',
  'KICK_AND_RUSH',
];

export const TACTICAL_VISIONS_META: Record<TacticalVision, TacticalVisionMeta> = {
  BALANCED: {
    id: 'BALANCED',
    label: 'Balanced',
    legacyLabel: 'Standard',
    description: 'Compact shape transitioning flexibly across match phases with no rigid constraints.',
    buildUpStyle: 'BALANCED',
    defensiveApproach: 'BALANCED',
    lineHeight: 50,
    mentality: 'Balanced',
    defensiveLine: 'Balanced',
    pressing: 'Balanced',
    tempo: 'Balanced',
    width: 'Balanced',
    keyAttributes: ['Reactions', 'Stamina', 'Short Passing', 'Positioning'],
  },
  POSSESSION: {
    id: 'POSSESSION',
    label: 'Possession',
    legacyLabel: 'Tiki-Taka',
    description: 'Patient short-passing triangles and close support to open lanes between the lines.',
    buildUpStyle: 'SHORT_PASSING',
    defensiveApproach: 'HIGH',
    lineHeight: 68,
    mentality: 'Balanced',
    defensiveLine: 'High',
    pressing: 'High Press',
    tempo: 'Slow',
    width: 'Balanced',
    keyAttributes: ['Short Passing', 'Vision', 'Ball Control', 'Dribbling', 'Composure'],
  },
  HIGH_PRESSING: {
    id: 'HIGH_PRESSING',
    label: 'High Pressing',
    legacyLabel: 'Gegenpressing',
    description: 'Aggressive counter-pressing in the final third to force turnovers near goal.',
    buildUpStyle: 'COUNTER',
    defensiveApproach: 'AGGRESSIVE',
    lineHeight: 88,
    mentality: 'Attacking',
    defensiveLine: 'Very High',
    pressing: 'Gegenpress',
    tempo: 'Fast',
    width: 'Balanced',
    keyAttributes: ['Stamina', 'Aggression', 'Interceptions', 'Acceleration', 'Reactions'],
  },
  WING_PLAY: {
    id: 'WING_PLAY',
    label: 'Wing Play',
    description: 'Stretches pitch width with rapid switches to wide attackers and overlapping fullbacks.',
    buildUpStyle: 'BALANCED',
    defensiveApproach: 'BALANCED',
    lineHeight: 56,
    mentality: 'Attacking',
    defensiveLine: 'Balanced',
    pressing: 'Balanced',
    tempo: 'Fast',
    width: 'Wide',
    keyAttributes: ['Crossing', 'Sprint Speed', 'Dribbling', 'Heading Accuracy'],
  },
  COUNTER_ATTACK: {
    id: 'COUNTER_ATTACK',
    label: 'Counter Attack',
    description: 'Protected mid-low block followed by explosive vertical breaks in transition.',
    buildUpStyle: 'COUNTER',
    defensiveApproach: 'DEEP',
    lineHeight: 30,
    mentality: 'Defensive',
    defensiveLine: 'Deep',
    pressing: 'Low Block',
    tempo: 'Fast',
    width: 'Balanced',
    keyAttributes: ['Sprint Speed', 'Acceleration', 'Long Passing', 'Finishing'],
  },
  PARK_THE_BUS: {
    id: 'PARK_THE_BUS',
    label: 'Park the Bus',
    description: 'Ultra-compact deep block inside own half to deny central space and hold results.',
    buildUpStyle: 'COUNTER',
    defensiveApproach: 'DEEP',
    lineHeight: 16,
    mentality: 'Ultra Defensive',
    defensiveLine: 'Deep',
    pressing: 'Low Block',
    tempo: 'Slow',
    width: 'Narrow',
    keyAttributes: ['Def. Awareness', 'Interceptions', 'Strength', 'Composure'],
  },
  KICK_AND_RUSH: {
    id: 'KICK_AND_RUSH',
    label: 'Kick and Rush',
    description: 'Bypasses midfield with direct long balls to physical forwards for knockdowns and runs.',
    buildUpStyle: 'COUNTER',
    defensiveApproach: 'BALANCED',
    lineHeight: 45,
    mentality: 'Attacking',
    defensiveLine: 'Balanced',
    pressing: 'Balanced',
    tempo: 'Fast',
    width: 'Wide',
    keyAttributes: ['Strength', 'Heading Accuracy', 'Long Passing', 'Sprint Speed'],
  },
  CUSTOM: {
    id: 'CUSTOM',
    label: 'Custom DNA',
    description: 'Free tactical customization; automatically aligns coaches to the nearest archetype with zero downgrade.',
    buildUpStyle: 'BALANCED',
    defensiveApproach: 'BALANCED',
    lineHeight: 52,
    mentality: 'Balanced',
    defensiveLine: 'Balanced',
    pressing: 'Balanced',
    tempo: 'Balanced',
    width: 'Balanced',
    keyAttributes: ['Adaptability', 'Tactical Awareness', 'Composure'],
  },
};

export function positionGroupToDepartment(posGroup: PositionGroup): CoachDepartment {
  return posGroup === 'FWD' ? 'ATT' : posGroup;
}

export function inferBuildUpStyle(tactics: TeamTactics): BuildUpStyle {
  if (tactics.buildUpStyle) return tactics.buildUpStyle;
  if (tactics.tempo === 'Slow') return 'SHORT_PASSING';
  if (tactics.tempo === 'Fast') return 'COUNTER';
  return 'BALANCED';
}

export function inferDefensiveApproach(tactics: TeamTactics): DefensiveApproach {
  if (tactics.defensiveApproach) return tactics.defensiveApproach;
  if (tactics.defensiveLine === 'Very High' || tactics.pressing === 'Gegenpress') return 'AGGRESSIVE';
  if (tactics.defensiveLine === 'High' || tactics.pressing === 'High Press') return 'HIGH';
  if (tactics.defensiveLine === 'Deep' || tactics.pressing === 'Low Block') return 'DEEP';
  return 'BALANCED';
}

export function inferLineHeight(tactics: TeamTactics): number {
  if (typeof tactics.lineHeight === 'number') return Math.max(1, Math.min(100, tactics.lineHeight));
  const approach = inferDefensiveApproach(tactics);
  if (approach === 'DEEP') return 24;
  if (approach === 'HIGH') return 72;
  if (approach === 'AGGRESSIVE') return 92;
  return 50;
}

export function defensiveApproachToLineHeight(approach: DefensiveApproach): number {
  switch (approach) {
    case 'DEEP':
      return 22;
    case 'BALANCED':
      return 48;
    case 'HIGH':
      return 74;
    case 'AGGRESSIVE':
      return 93;
  }
}

export function lineHeightToDefensiveApproach(height: number): DefensiveApproach {
  if (height <= 30) return 'DEEP';
  if (height <= 60) return 'BALANCED';
  if (height <= 90) return 'HIGH';
  return 'AGGRESSIVE';
}

/**
 * Custom Tactic Zero-Downgrade Rule:
 * Maps Custom FC IQ parameters deterministically to the nearest concrete Tactical Vision
 * so coaches retain full tier bonuses and continue earning XP toward Gold.
 */
export function deriveCoachMatchVision(tactics: TeamTactics): ConcreteTacticalVision {
  if (tactics.tacticalVision && tactics.tacticalVision !== 'CUSTOM') {
    return tactics.tacticalVision;
  }
  const buildUp = inferBuildUpStyle(tactics);
  const def = inferDefensiveApproach(tactics);
  const height = inferLineHeight(tactics);

  if (def === 'AGGRESSIVE' || tactics.pressing === 'Gegenpress' || height >= 85) {
    return 'HIGH_PRESSING';
  }
  if (def === 'DEEP' && (tactics.mentality === 'Ultra Defensive' || height <= 20)) {
    return 'PARK_THE_BUS';
  }
  if (buildUp === 'SHORT_PASSING') {
    return 'POSSESSION';
  }
  if (buildUp === 'COUNTER' && def === 'DEEP') {
    return 'COUNTER_ATTACK';
  }
  if (tactics.width === 'Wide' && buildUp === 'COUNTER') {
    return 'KICK_AND_RUSH';
  }
  if (tactics.width === 'Wide') {
    return 'WING_PLAY';
  }
  if (buildUp === 'COUNTER') {
    return 'COUNTER_ATTACK';
  }
  return 'BALANCED';
}

export function applyTacticalVisionPreset(
  tactics: TeamTactics,
  vision: TacticalVision
): TeamTactics {
  if (vision === 'CUSTOM') {
    return syncDerivedCoachVision({
      ...tactics,
      tacticalVision: 'CUSTOM',
    });
  }
  const meta = TACTICAL_VISIONS_META[vision];
  return {
    ...tactics,
    tacticalVision: vision,
    derivedCoachMatchVision: vision,
    buildUpStyle: meta.buildUpStyle,
    defensiveApproach: meta.defensiveApproach,
    lineHeight: meta.lineHeight,
    mentality: meta.mentality,
    defensiveLine: meta.defensiveLine,
    pressing: meta.pressing,
    tempo: meta.tempo,
    width: meta.width,
  };
}

export function syncDerivedCoachVision(tactics: TeamTactics): TeamTactics {
  const buildUpStyle = inferBuildUpStyle(tactics);
  const defensiveApproach = inferDefensiveApproach(tactics);
  const lineHeight = inferLineHeight(tactics);
  const derivedCoachMatchVision = deriveCoachMatchVision({
    ...tactics,
    buildUpStyle,
    defensiveApproach,
    lineHeight,
  });
  return {
    ...tactics,
    tacticalVision: tactics.tacticalVision ?? derivedCoachMatchVision,
    derivedCoachMatchVision,
    buildUpStyle,
    defensiveApproach,
    lineHeight,
    smartTacticShift: tactics.smartTacticShift ?? 'NEUTRAL',
    activeQuickTactics: tactics.activeQuickTactics ?? [],
  };
}

export function isTeamPressEffectiveInZone(zone: MatchZone): boolean {
  // FC 27 tactical invariant: Team Press has zero effect inside own defensive box/third
  return zone !== 'OwnBox' && zone !== 'OwnThird';
}

export interface SmartTacticModifiers {
  effectiveBuildUp: BuildUpStyle;
  effectiveApproach: DefensiveApproach;
  effectiveLineHeight: number;
  attackScale: number;
  defenseScale: number;
  staminaDrainScale: number;
  setPieceDangerMult: number;
  boxPresenceMult: number;
  offsideTrapActive: boolean;
  teamPressActive: boolean;
}

const APPROACH_LADDER: DefensiveApproach[] = ['DEEP', 'BALANCED', 'HIGH', 'AGGRESSIVE'];

export function resolveSmartTacticModifiers(tactics: TeamTactics): SmartTacticModifiers {
  const baseBuildUp = inferBuildUpStyle(tactics);
  const baseApproach = inferDefensiveApproach(tactics);
  const baseHeight = inferLineHeight(tactics);
  const shift = tactics.smartTacticShift ?? 'NEUTRAL';
  const quick = tactics.activeQuickTactics;

  let approachIdx = APPROACH_LADDER.indexOf(baseApproach);
  let effectiveBuildUp = baseBuildUp;
  let lineShift = 0;
  let attackScale = 1.0;
  let defenseScale = 1.0;
  let staminaDrainScale = 1.0;

  if (shift === 'ATTACKING') {
    approachIdx = Math.min(APPROACH_LADDER.length - 1, approachIdx + 1);
    effectiveBuildUp = baseBuildUp === 'SHORT_PASSING' ? 'BALANCED' : 'COUNTER';
    lineShift = 12;
    attackScale = 1.08;
    defenseScale = 0.94;
    staminaDrainScale = 1.12;
  } else if (shift === 'DEFENDING') {
    approachIdx = Math.max(0, approachIdx - 1);
    effectiveBuildUp = baseBuildUp === 'COUNTER' ? 'BALANCED' : 'SHORT_PASSING';
    lineShift = -12;
    attackScale = 0.93;
    defenseScale = 1.08;
    staminaDrainScale = 0.92;
  }

  const effectiveApproach = APPROACH_LADDER[approachIdx] ?? 'BALANCED';
  const effectiveLineHeight = Math.max(1, Math.min(100, baseHeight + lineShift));

  if (effectiveApproach === 'AGGRESSIVE') staminaDrainScale *= 1.12;
  else if (effectiveApproach === 'HIGH') staminaDrainScale *= 1.05;
  else if (effectiveApproach === 'DEEP') {
    defenseScale *= 1.03;
    staminaDrainScale *= 0.94;
  }

  if (!quick || quick.length === 0) {
    return {
      effectiveBuildUp,
      effectiveApproach,
      effectiveLineHeight,
      attackScale,
      defenseScale,
      staminaDrainScale,
      setPieceDangerMult: 1.0,
      boxPresenceMult: 1.0,
      offsideTrapActive: false,
      teamPressActive: false,
    };
  }

  const offsideTrapActive = quick.includes('OFFSIDE_TRAP');
  const teamPressActive = quick.includes('TEAM_PRESS');
  const overloadSetPieces = quick.includes('OVERLOAD_SET_PIECES');
  const getInBox = quick.includes('GET_IN_BOX');

  if (offsideTrapActive) {
    defenseScale *= effectiveLineHeight >= 55 ? 1.025 : 0.985;
  }
  if (teamPressActive) {
    staminaDrainScale *= 1.14;
  }
  if (getInBox) {
    attackScale *= 1.045;
    defenseScale *= 0.965;
  }

  return {
    effectiveBuildUp,
    effectiveApproach,
    effectiveLineHeight,
    attackScale,
    defenseScale,
    staminaDrainScale,
    setPieceDangerMult: overloadSetPieces ? 1.16 : 1.0,
    boxPresenceMult: getInBox ? 1.10 : 1.0,
    offsideTrapActive,
    teamPressActive,
  };
}

export function computeManagerVisionCompatibility(
  managerStyle: ClubManager['tacticalStyle'],
  clubVision: ConcreteTacticalVision
): number {
  const styleToVision: Record<ClubManager['tacticalStyle'], ConcreteTacticalVision> = {
    Possession: 'POSSESSION',
    Gegenpress: 'HIGH_PRESSING',
    'Counter-Attack': 'COUNTER_ATTACK',
    Balanced: 'BALANCED',
    Catenaccio: 'PARK_THE_BUS',
  };
  const mgrVision = styleToVision[managerStyle] ?? 'BALANCED';
  if (mgrVision === clubVision) return 1.0;
  // Park the Bus clubs are more pragmatic in hiring diverse managers
  if (clubVision === 'PARK_THE_BUS') return 0.78;
  // Possession clubs are strict against opposing ultra-direct / bus styles
  if (
    clubVision === 'POSSESSION' &&
    (mgrVision === 'PARK_THE_BUS' || mgrVision === 'KICK_AND_RUSH' || mgrVision === 'COUNTER_ATTACK')
  ) {
    return 0.45;
  }
  if (clubVision === 'HIGH_PRESSING' && mgrVision === 'PARK_THE_BUS') {
    return 0.50;
  }
  if (mgrVision === 'BALANCED' || clubVision === 'BALANCED') return 0.85;
  return 0.68;
}

/** FM-style DDM + Department Coaching Star Rating (1.0 - 5.0 in 0.5 increments). */
export function computeCoachStarRating(attrs: CoachAttributes): number {
  const ddmAvg = (attrs.determination + attrs.discipline + attrs.motivating) / 3;
  const weighted = attrs.departmentCoaching * 0.56 + ddmAvg * 0.44; // 1..20
  const rawStars = 0.8 + (weighted / 20) * 4.2;
  const clamped = Math.max(1.0, Math.min(5.0, Math.round(rawStars * 2) / 2));
  return clamped;
}

export interface DepartmentWorkloadReport {
  department: CoachDepartment;
  coachCount: number;
  playersCount: number;
  capacityPlayers: number;
  loadRatio: number;
  status: CoachWorkloadStatus;
  trainingEfficiencyMult: number;
}

export function evaluateDepartmentWorkload(
  staff: ClubCoachingStaff | undefined,
  department: CoachDepartment,
  playersInDept: number
): DepartmentWorkloadReport {
  const deptCoaches = (staff?.coaches ?? []).filter((c) => c.department === department);
  const capacityPlayers = Math.max(
    4,
    deptCoaches.reduce((sum, c) => sum + c.workloadCapacityPlayers, 0)
  );
  const loadRatio = Math.round((Math.max(1, playersInDept) / capacityPlayers) * 100) / 100;

  let status: CoachWorkloadStatus = 'MEDIUM';
  let trainingEfficiencyMult = 1.0;
  if (deptCoaches.length === 0) {
    status = 'HEAVY';
    trainingEfficiencyMult = 0.65;
  } else if (loadRatio <= 0.75) {
    status = 'LIGHT';
    trainingEfficiencyMult = 1.06;
  } else if (loadRatio <= 1.0) {
    status = 'MEDIUM';
    trainingEfficiencyMult = 1.0;
  } else {
    status = 'HEAVY';
    trainingEfficiencyMult = Math.max(0.55, Math.round((1.0 - (loadRatio - 1.0) * 0.42) * 100) / 100);
  }

  return {
    department,
    coachCount: deptCoaches.length,
    playersCount: playersInDept,
    capacityPlayers,
    loadRatio,
    status,
    trainingEfficiencyMult,
  };
}

export interface HeadCoachPotentialEstimate {
  department: CoachDepartment;
  headCoachName: string | null;
  headCoachStars: number;
  estimatedPotMin: number;
  estimatedPotMax: number;
  exactKnown: boolean;
  accuracyLabel: string;
  squadRank: SquadRankLabel;
}

export function computeDepartmentHeadCoachEstimate(
  staff: ClubCoachingStaff | undefined,
  player: Player,
  squad: Player[]
): HeadCoachPotentialEstimate {
  const dept = positionGroupToDepartment(getPositionGroup(player.primaryPosition));
  const deptCoaches = (staff?.coaches ?? []).filter((c) => c.department === dept);
  const head = deptCoaches.find((c) => c.isHeadCoach) ?? deptCoaches[0];
  const stars = head ? head.starRating : 2.0;

  let potSpread = 6;
  let bias = -2;
  let accuracyLabel = 'Rough Estimate';
  if (stars >= 4.5) {
    potSpread = 0;
    bias = 0;
    accuracyLabel = 'Exact Assessment';
  } else if (stars >= 3.5) {
    potSpread = 2;
    bias = 0;
    accuracyLabel = 'High Accuracy';
  } else if (stars >= 2.5) {
    potSpread = 4;
    bias = -1;
    accuracyLabel = 'Moderate Spread';
  }

  // Deterministic pseudo-offset per player id
  let hash = 0;
  for (let i = 0; i < player.id.length; i++) {
    hash = (hash * 31 + player.id.charCodeAt(i)) | 0;
  }
  const jitter = potSpread > 0 ? ((Math.abs(hash) % (potSpread * 2 + 1)) - potSpread) >> 1 : 0;
  const center = Math.max(player.baselineOvr, Math.min(99, player.potential + bias + jitter));
  const estimatedPotMin = Math.max(player.baselineOvr, center - Math.floor(potSpread / 2));
  const estimatedPotMax = Math.min(99, Math.max(estimatedPotMin, center + Math.ceil(potSpread / 2)));

  // Squad Rank within club
  const sortedSquad = [...squad].sort((a, b) => b.baselineOvr - a.baselineOvr);
  const rankIdx = sortedSquad.findIndex((p) => p.id === player.id);
  const pct = sortedSquad.length > 0 && rankIdx >= 0 ? rankIdx / sortedSquad.length : 0.5;
  let squadRank: SquadRankLabel = 'Rotation';
  if (player.age <= 20 && player.potential - player.baselineOvr >= 10) {
    squadRank = 'Prospect';
  } else if (pct <= 0.14) {
    squadRank = 'Key Starter';
  } else if (pct <= 0.44) {
    squadRank = 'First Team';
  } else if (pct <= 0.72) {
    squadRank = 'Rotation';
  } else {
    squadRank = 'Squad Depth';
  }

  return {
    department: dept,
    headCoachName: head?.name ?? null,
    headCoachStars: stars,
    estimatedPotMin,
    estimatedPotMax,
    exactKnown: potSpread === 0,
    accuracyLabel,
    squadRank,
  };
}

export interface CoachTacticalEffects {
  derivedVision: ConcreteTacticalVision;
  deptAttributeBonus: Record<CoachDepartment, number>; // Bounded 0..1.8 OVR-equivalent match cohesion
  deptWorkload: Record<CoachDepartment, DepartmentWorkloadReport>;
  roleMasterySpeedMult: number; // 1.0..1.55
  retrainSpeedMult: number; // 1.0..1.35
}

export const ZERO_DEPT_BONUS: Record<CoachDepartment, number> = {
  GK: 0,
  DEF: 0,
  MID: 0,
  ATT: 0,
};

const DEFAULT_NO_STAFF_WORKLOAD: Record<CoachDepartment, DepartmentWorkloadReport> = {
  GK: { department: 'GK', coachCount: 0, playersCount: 0, capacityPlayers: 4, loadRatio: 0.75, status: 'MEDIUM', trainingEfficiencyMult: 1.0 },
  DEF: { department: 'DEF', coachCount: 0, playersCount: 0, capacityPlayers: 8, loadRatio: 0.75, status: 'MEDIUM', trainingEfficiencyMult: 1.0 },
  MID: { department: 'MID', coachCount: 0, playersCount: 0, capacityPlayers: 8, loadRatio: 0.75, status: 'MEDIUM', trainingEfficiencyMult: 1.0 },
  ATT: { department: 'ATT', coachCount: 0, playersCount: 0, capacityPlayers: 6, loadRatio: 0.75, status: 'MEDIUM', trainingEfficiencyMult: 1.0 },
};

const KNOWLEDGE_BONUS_SCORE: Record<TacticalKnowledgeTier, number> = {
  BRONZE: 0.35,
  SILVER: 0.75,
  GOLD: 1.25,
};

export function computeCoachTacticalEffects(
  club: Club,
  squad: Player[]
): CoachTacticalEffects {
  const derivedVision = deriveCoachMatchVision(club.tactics);
  const staff = club.coachingStaff;
  if (!staff || staff.coaches.length === 0) {
    return {
      derivedVision,
      deptAttributeBonus: ZERO_DEPT_BONUS,
      deptWorkload: DEFAULT_NO_STAFF_WORKLOAD,
      roleMasterySpeedMult: 1.0,
      retrainSpeedMult: 1.0,
    };
  }

  const deptCounts: Record<CoachDepartment, number> = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  for (const p of squad) {
    const dept = positionGroupToDepartment(getPositionGroup(p.primaryPosition));
    deptCounts[dept] += 1;
  }

  const deptWorkload: Record<CoachDepartment, DepartmentWorkloadReport> = {
    GK: evaluateDepartmentWorkload(staff, 'GK', deptCounts.GK),
    DEF: evaluateDepartmentWorkload(staff, 'DEF', deptCounts.DEF),
    MID: evaluateDepartmentWorkload(staff, 'MID', deptCounts.MID),
    ATT: evaluateDepartmentWorkload(staff, 'ATT', deptCounts.ATT),
  };

  const deptAttributeBonus: Record<CoachDepartment, number> = {
    GK: 0,
    DEF: 0,
    MID: 0,
    ATT: 0,
  };

  let masteryBonusSum = 0;
  const depts: CoachDepartment[] = ['GK', 'DEF', 'MID', 'ATT'];
  for (const dept of depts) {
    const coaches = (staff?.coaches ?? []).filter((c) => c.department === dept);
    if (coaches.length === 0) continue;
    let bestKnowledgeScore = 0;
    let avgStars = 0;
    for (const c of coaches) {
      const tier = c.tacticalKnowledge[derivedVision] ?? 'BRONZE';
      bestKnowledgeScore = Math.max(bestKnowledgeScore, KNOWLEDGE_BONUS_SCORE[tier]);
      avgStars += c.starRating;
    }
    avgStars /= coaches.length;
    const eff = deptWorkload[dept].trainingEfficiencyMult;
    const rawBonus = (bestKnowledgeScore + (avgStars - 2.5) * 0.22) * Math.min(1.05, eff);
    deptAttributeBonus[dept] = Math.round(Math.max(0, Math.min(1.8, rawBonus)) * 100) / 100;
    masteryBonusSum += bestKnowledgeScore * Math.min(1.05, eff);
  }

  return {
    derivedVision,
    deptAttributeBonus,
    deptWorkload,
    roleMasterySpeedMult: Math.round((1.0 + masteryBonusSum * 0.11) * 100) / 100,
    retrainSpeedMult: Math.round((1.0 + masteryBonusSum * 0.07) * 100) / 100,
  };
}

/**
 * Match win Tactical XP progression:
 * Uses derivedCoachMatchVision so even Custom tactics advance coaches Bronze -> Silver -> Gold!
 */
export function awardCoachMatchWinXp(
  staff: ClubCoachingStaff,
  activeVision: ConcreteTacticalVision
): ClubCoachingStaff {
  const nextCoaches = staff.coaches.map((c) => {
    const currentTier = c.tacticalKnowledge[activeVision] ?? 'BRONZE';
    if (currentTier === 'GOLD') return c;
    const prevXp = c.tacticalXp[activeVision] ?? (currentTier === 'SILVER' ? 100 : 0);
    const nextXp = prevXp + 25;
    const nextTier: TacticalKnowledgeTier =
      nextXp >= 260 ? 'GOLD' : nextXp >= 100 ? 'SILVER' : 'BRONZE';
    return {
      ...c,
      tacticalXp: {
        ...c.tacticalXp,
        [activeVision]: nextXp,
      },
      tacticalKnowledge: {
        ...c.tacticalKnowledge,
        [activeVision]: nextTier,
      },
    };
  });
  return { ...staff, coaches: nextCoaches };
}

const COACH_FIRST_NAMES = [
  'Marco', 'Luca', 'Stefano', 'David', 'Carlos', 'Julian', 'Thomas', 'Pierre',
  'Diogo', 'Henrik', 'Sander', 'Miguel', 'Rui', 'Benoit', 'Lukas', 'Matteo',
];
const COACH_LAST_NAMES = [
  'Bellini', 'Conti', 'Moretti', 'Vargas', 'Alonso', 'Schmidt', 'Laurent', 'Silva',
  'Lindqvist', 'De Vries', 'Kowalski', 'Ribeiro', 'Navarro', 'Bauer', 'Dupont', 'Ferrari',
];
const COACH_NATIONS = ['Italy', 'Spain', 'Germany', 'England', 'France', 'Portugal', 'Netherlands', 'Belgium'];

function createCoachProfile(
  id: string,
  dept: CoachDepartment,
  isHeadCoach: boolean,
  targetPrestige: number,
  preferredVision: ConcreteTacticalVision,
  rngFloat: () => number
): CoachProfile {
  const fIdx = Math.floor(rngFloat() * COACH_FIRST_NAMES.length);
  const lIdx = Math.floor(rngFloat() * COACH_LAST_NAMES.length);
  const nIdx = Math.floor(rngFloat() * COACH_NATIONS.length);

  const baseSkill = Math.max(7, Math.min(19, Math.round(5 + (targetPrestige - 45) * 0.25 + (rngFloat() - 0.5) * 5)));
  const clampAttr = (v: number) => Math.max(5, Math.min(20, Math.round(v)));
  const attributes: CoachAttributes = {
    departmentCoaching: clampAttr(baseSkill + (isHeadCoach ? 1 : 0)),
    determination: clampAttr(baseSkill + (rngFloat() - 0.5) * 4),
    discipline: clampAttr(baseSkill + (rngFloat() - 0.5) * 4),
    motivating: clampAttr(baseSkill + (rngFloat() - 0.5) * 4),
  };
  const starRating = computeCoachStarRating(attributes);

  const tierRoll = rngFloat();
  const mainTier: TacticalKnowledgeTier =
    starRating >= 4.0 && tierRoll < 0.55 ? 'GOLD' : starRating >= 2.5 ? 'SILVER' : 'BRONZE';
  const secVision =
    CONCRETE_TACTICAL_VISIONS[Math.floor(rngFloat() * CONCRETE_TACTICAL_VISIONS.length)];

  const weeklySalary = Math.round(1800 + Math.pow(starRating, 2.2) * 1450);
  const hireCost = weeklySalary * 6;
  const workloadCapacityPlayers = dept === 'GK' ? 4 : Math.round(6 + starRating * 0.8);

  return {
    id,
    name: `${COACH_FIRST_NAMES[fIdx]} ${COACH_LAST_NAMES[lIdx]}`,
    nationality: COACH_NATIONS[nIdx],
    age: Math.floor(34 + rngFloat() * 27),
    department: dept,
    isHeadCoach,
    attributes,
    starRating,
    tacticalKnowledge: {
      [preferredVision]: mainTier,
      ...(secVision !== preferredVision ? { [secVision]: 'BRONZE' as TacticalKnowledgeTier } : {}),
    },
    tacticalXp: {
      [preferredVision]: mainTier === 'GOLD' ? 260 : mainTier === 'SILVER' ? 100 : 20,
    },
    weeklySalary,
    hireCost,
    workloadCapacityPlayers,
  };
}

export function createInitialCoachingStaff(
  club: Club,
  rngFloat: () => number
): ClubCoachingStaff {
  const vision = deriveCoachMatchVision(club.tactics);
  const depts: CoachDepartment[] = ['GK', 'DEF', 'MID', 'ATT'];
  const coaches: CoachProfile[] = [];

  depts.forEach((dept, idx) => {
    coaches.push(
      createCoachProfile(
        `coach-${club.id}-${dept}-head`,
        dept,
        true,
        club.prestige,
        vision,
        rngFloat
      )
    );
    // Outfield departments start with an extra assistant coach for medium/elite clubs
    if (dept !== 'GK' && (club.prestige >= 66 || idx % 2 === 1)) {
      coaches.push(
        createCoachProfile(
          `coach-${club.id}-${dept}-asst`,
          dept,
          false,
          Math.max(52, club.prestige - 6),
          vision,
          rngFloat
        )
      );
    }
  });

  return {
    coaches,
    maxSlots: 12,
    facilityTierExpanded: 0,
  };
}

export function generateWeeklyCoachMarket(
  clubPrestige: number,
  leaguePrestige: number,
  weekKey: string,
  rngFloat: () => number
): CoachProfile[] {
  const blendPrestige = Math.round(leaguePrestige * 0.65 + clubPrestige * 0.35);
  const depts: CoachDepartment[] = ['GK', 'DEF', 'MID', 'ATT'];
  const list: CoachProfile[] = [];

  for (let i = 0; i < 14; i++) {
    const dept = depts[i % depts.length];
    const spread = Math.round((rngFloat() - 0.42) * 18);
    const candidatePrestige = Math.max(48, Math.min(96, blendPrestige + spread));
    const prefVision =
      CONCRETE_TACTICAL_VISIONS[Math.floor(rngFloat() * CONCRETE_TACTICAL_VISIONS.length)];
    list.push(
      createCoachProfile(
        `mkt-coach-${weekKey}-${i}`,
        dept,
        false,
        candidatePrestige,
        prefVision,
        rngFloat
      )
    );
  }

  return list.sort((a, b) => b.starRating - a.starRating || a.weeklySalary - b.weeklySalary);
}

export function getBoardStaffExpansionInfo(staff: ClubCoachingStaff): {
  canExpand: boolean;
  nextMaxSlots: number;
  cost: number;
} {
  if (staff.maxSlots >= 20) {
    return { canExpand: false, nextMaxSlots: 20, cost: 0 };
  }
  const nextMaxSlots = Math.min(20, staff.maxSlots + 4);
  const cost = staff.maxSlots < 16 ? 3_500_000 : 7_000_000;
  return { canExpand: true, nextMaxSlots, cost };
}
