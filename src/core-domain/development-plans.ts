import {
  DevelopmentPlanConfig,
  Player,
  PlayerAttributes,
  PlayerRole,
  Position,
  PositionGroup,
  getPositionGroup,
} from './types';

export const TECHNICAL_STAR_UPGRADE_CONFIG = {
  enabledSeparately: true,
  maxDeltaFromNative: 2,
  attributeXpMultiplierWhileActive: 0.20,
  xpCostPerStarLevel: {
    2: 1000,
    3: 2500,
    4: 6000,
    5: 14000,
  } as Record<2 | 3 | 4 | 5, number>,
};

const UNIVERSAL_CORE_BASE: Record<string, number> = {
  stamina: 0.05,
  agility: 0.05,
  balance: 0.04,
  reactions: 0.05,
  composure: 0.05,
  short_passing: 0.05,
  penalties: 0.02,
  fk_accuracy: 0.02,
}; // Sum = 0.33

type DetailAttrKey =
  | 'stamina'
  | 'agility'
  | 'balance'
  | 'reactions'
  | 'composure'
  | 'short_passing'
  | 'acceleration'
  | 'sprint_speed'
  | 'jumping'
  | 'strength'
  | 'aggression'
  | 'finishing'
  | 'shot_power'
  | 'long_shots'
  | 'att_position'
  | 'volleys'
  | 'penalties'
  | 'vision'
  | 'crossing'
  | 'long_passing'
  | 'fk_accuracy'
  | 'curve'
  | 'dribbling'
  | 'ball_control'
  | 'interceptions'
  | 'heading_accuracy'
  | 'defensive_awareness'
  | 'stand_tackle'
  | 'slide_tackle'
  | 'gk_diving'
  | 'gk_handling'
  | 'gk_kicking'
  | 'gk_positioning'
  | 'gk_reflexes';

const DETAIL_TO_SIX_CAT: Record<DetailAttrKey, keyof PlayerAttributes> = {
  acceleration: 'pace',
  sprint_speed: 'pace',
  finishing: 'shooting',
  shot_power: 'shooting',
  long_shots: 'shooting',
  att_position: 'shooting',
  volleys: 'shooting',
  penalties: 'shooting',
  short_passing: 'passing',
  long_passing: 'passing',
  vision: 'passing',
  crossing: 'passing',
  fk_accuracy: 'passing',
  curve: 'passing',
  dribbling: 'dribbling',
  ball_control: 'dribbling',
  agility: 'dribbling',
  balance: 'dribbling',
  reactions: 'dribbling',
  composure: 'passing',
  interceptions: 'defending',
  heading_accuracy: 'defending',
  defensive_awareness: 'defending',
  stand_tackle: 'defending',
  slide_tackle: 'defending',
  gk_diving: 'defending',
  gk_handling: 'defending',
  gk_positioning: 'defending',
  gk_reflexes: 'defending',
  gk_kicking: 'passing',
  stamina: 'physical',
  strength: 'physical',
  jumping: 'physical',
  aggression: 'physical',
};

function buildPlan(
  id: string,
  label: string,
  role: PlayerRole | 'Balanced',
  positionGroup: PositionGroup | 'ALL',
  tacticalWeightsRaw: Record<string, number>,
  isBalanced = false
): DevelopmentPlanConfig {
  const coreEntries = Object.entries(UNIVERSAL_CORE_BASE);
  const roleEntries = Object.entries(tacticalWeightsRaw).filter(
    ([k, v]) => v > 0 && !(k in UNIVERSAL_CORE_BASE)
  );
  const roleSumRaw = roleEntries.reduce((s, [, v]) => s + v, 0);
  const targetRoleSum = 1 - coreEntries.reduce((s, [, v]) => s + v, 0);

  const tacticalRole: Record<string, number> = {};
  let running = 0;
  roleEntries.forEach(([k, v], idx) => {
    const val =
      idx === roleEntries.length - 1
        ? Math.round((targetRoleSum - running) * 10000) / 10000
        : Math.round(((v / Math.max(0.0001, roleSumRaw)) * targetRoleSum) * 10000) / 10000;
    running += val;
    tacticalRole[k] = val;
  });

  return {
    id,
    label,
    role,
    positionGroup,
    growthRateModifier: isBalanced ? 1.0 : 1.35,
    ageDeclineModifier: isBalanced ? 0.85 : 0.55,
    allowAutoWfSmUpgrade: false,
    positionRetrainDays: 28,
    retrainXpMultiplier: 0.80,
    attributeWeights: {
      universalCore: { ...UNIVERSAL_CORE_BASE },
      tacticalRole,
    },
  };
}

interface RolePlanSpec {
  role: PlayerRole;
  group: PositionGroup;
  weights: Record<string, number>;
}

const ROLE_PLAN_SPECS: RolePlanSpec[] = [
  // GK
  {
    role: 'Goalkeeper',
    group: 'GK',
    weights: {
      gk_diving: 0.14,
      gk_handling: 0.14,
      gk_positioning: 0.14,
      gk_reflexes: 0.14,
      gk_kicking: 0.08,
      jumping: 0.06,
      strength: 0.05,
      vision: 0.04,
      long_passing: 0.06,
      ball_control: 0.04,
    },
  },
  {
    role: 'Sweeper Keeper',
    group: 'GK',
    weights: {
      gk_diving: 0.11,
      gk_handling: 0.10,
      gk_positioning: 0.11,
      gk_reflexes: 0.12,
      gk_kicking: 0.12,
      acceleration: 0.06,
      sprint_speed: 0.05,
      vision: 0.07,
      long_passing: 0.09,
      ball_control: 0.06,
    },
  },
  // DEF
  {
    role: 'Defender',
    group: 'DEF',
    weights: {
      defensive_awareness: 0.14,
      stand_tackle: 0.13,
      slide_tackle: 0.08,
      interceptions: 0.11,
      heading_accuracy: 0.09,
      strength: 0.10,
      jumping: 0.08,
      aggression: 0.07,
      sprint_speed: 0.06,
      long_passing: 0.05,
    },
  },
  {
    role: 'Ball-Playing Defender',
    group: 'DEF',
    weights: {
      defensive_awareness: 0.11,
      stand_tackle: 0.10,
      interceptions: 0.10,
      long_passing: 0.12,
      vision: 0.09,
      ball_control: 0.09,
      dribbling: 0.06,
      strength: 0.07,
      heading_accuracy: 0.07,
      sprint_speed: 0.06,
    },
  },
  {
    role: 'Stopper',
    group: 'DEF',
    weights: {
      defensive_awareness: 0.11,
      stand_tackle: 0.13,
      slide_tackle: 0.10,
      aggression: 0.13,
      strength: 0.12,
      interceptions: 0.10,
      jumping: 0.08,
      heading_accuracy: 0.08,
      acceleration: 0.05,
      sprint_speed: 0.04,
    },
  },
  {
    role: 'Fullback',
    group: 'DEF',
    weights: {
      defensive_awareness: 0.11,
      stand_tackle: 0.11,
      slide_tackle: 0.08,
      interceptions: 0.10,
      acceleration: 0.08,
      sprint_speed: 0.09,
      crossing: 0.08,
      ball_control: 0.07,
      long_passing: 0.06,
      strength: 0.05,
    },
  },
  {
    role: 'Falseback',
    group: 'DEF',
    weights: {
      defensive_awareness: 0.09,
      interceptions: 0.10,
      stand_tackle: 0.09,
      vision: 0.11,
      long_passing: 0.10,
      ball_control: 0.11,
      dribbling: 0.08,
      acceleration: 0.07,
      sprint_speed: 0.06,
      crossing: 0.05,
    },
  },
  {
    role: 'Wingback',
    group: 'DEF',
    weights: {
      acceleration: 0.10,
      sprint_speed: 0.11,
      crossing: 0.12,
      dribbling: 0.09,
      ball_control: 0.08,
      stand_tackle: 0.08,
      interceptions: 0.08,
      defensive_awareness: 0.07,
      att_position: 0.06,
      curve: 0.05,
    },
  },
  {
    role: 'Attacking Wingback',
    group: 'DEF',
    weights: {
      acceleration: 0.12,
      sprint_speed: 0.12,
      crossing: 0.13,
      dribbling: 0.11,
      ball_control: 0.09,
      att_position: 0.08,
      vision: 0.07,
      finishing: 0.05,
      stand_tackle: 0.06,
      curve: 0.05,
    },
  },
  // MID
  {
    role: 'Holding',
    group: 'MID',
    weights: {
      interceptions: 0.14,
      defensive_awareness: 0.13,
      stand_tackle: 0.12,
      strength: 0.09,
      aggression: 0.08,
      long_passing: 0.09,
      ball_control: 0.08,
      vision: 0.07,
      sprint_speed: 0.05,
      heading_accuracy: 0.05,
    },
  },
  {
    role: 'Deep-Lying Playmaker',
    group: 'MID',
    weights: {
      vision: 0.14,
      long_passing: 0.14,
      ball_control: 0.10,
      interceptions: 0.10,
      defensive_awareness: 0.08,
      dribbling: 0.08,
      stand_tackle: 0.06,
      fk_accuracy: 0.05,
      curve: 0.05,
      long_shots: 0.05,
    },
  },
  {
    role: 'Box-to-Box',
    group: 'MID',
    weights: {
      acceleration: 0.08,
      sprint_speed: 0.08,
      att_position: 0.08,
      finishing: 0.07,
      long_passing: 0.08,
      ball_control: 0.09,
      dribbling: 0.08,
      interceptions: 0.09,
      stand_tackle: 0.09,
      strength: 0.07,
    },
  },
  {
    role: 'Box Crasher',
    group: 'MID',
    weights: {
      att_position: 0.13,
      finishing: 0.12,
      shot_power: 0.09,
      heading_accuracy: 0.08,
      jumping: 0.08,
      acceleration: 0.09,
      sprint_speed: 0.08,
      ball_control: 0.08,
      strength: 0.06,
      volleys: 0.05,
    },
  },
  {
    role: 'Playmaker',
    group: 'MID',
    weights: {
      vision: 0.15,
      ball_control: 0.12,
      dribbling: 0.11,
      long_passing: 0.10,
      att_position: 0.08,
      finishing: 0.07,
      long_shots: 0.07,
      curve: 0.06,
      fk_accuracy: 0.05,
      acceleration: 0.05,
    },
  },
  {
    role: 'Shadow Striker',
    group: 'MID',
    weights: {
      att_position: 0.13,
      finishing: 0.13,
      shot_power: 0.10,
      acceleration: 0.10,
      sprint_speed: 0.08,
      dribbling: 0.09,
      ball_control: 0.09,
      vision: 0.07,
      long_shots: 0.06,
      penalties: 0.04,
    },
  },
  {
    role: 'Half-Winger',
    group: 'MID',
    weights: {
      crossing: 0.11,
      dribbling: 0.11,
      ball_control: 0.10,
      vision: 0.10,
      acceleration: 0.09,
      sprint_speed: 0.08,
      att_position: 0.08,
      curve: 0.07,
      long_passing: 0.06,
      finishing: 0.06,
    },
  },
  // FWD
  {
    role: 'Winger',
    group: 'FWD',
    weights: {
      acceleration: 0.13,
      sprint_speed: 0.13,
      dribbling: 0.12,
      ball_control: 0.10,
      crossing: 0.12,
      curve: 0.07,
      vision: 0.07,
      att_position: 0.06,
      finishing: 0.05,
      fk_accuracy: 0.03,
    },
  },
  {
    role: 'Inside Forward',
    group: 'FWD',
    weights: {
      acceleration: 0.12,
      sprint_speed: 0.11,
      dribbling: 0.12,
      finishing: 0.13,
      shot_power: 0.09,
      att_position: 0.10,
      ball_control: 0.09,
      curve: 0.06,
      long_shots: 0.06,
      penalties: 0.03,
    },
  },
  {
    role: 'Wide Playmaker',
    group: 'FWD',
    weights: {
      vision: 0.14,
      ball_control: 0.12,
      dribbling: 0.11,
      crossing: 0.10,
      long_passing: 0.10,
      curve: 0.08,
      acceleration: 0.08,
      att_position: 0.07,
      finishing: 0.05,
      fk_accuracy: 0.04,
    },
  },
  {
    role: 'Advanced Forward',
    group: 'FWD',
    weights: {
      finishing: 0.14,
      att_position: 0.13,
      acceleration: 0.11,
      sprint_speed: 0.11,
      shot_power: 0.10,
      dribbling: 0.09,
      ball_control: 0.09,
      strength: 0.06,
      heading_accuracy: 0.05,
      penalties: 0.04,
    },
  },
  {
    role: 'Poacher',
    group: 'FWD',
    weights: {
      finishing: 0.16,
      att_position: 0.16,
      shot_power: 0.10,
      volleys: 0.09,
      heading_accuracy: 0.09,
      acceleration: 0.09,
      ball_control: 0.08,
      penalties: 0.06,
      jumping: 0.05,
      strength: 0.05,
    },
  },
  {
    role: 'False 9',
    group: 'FWD',
    weights: {
      vision: 0.13,
      ball_control: 0.12,
      dribbling: 0.12,
      att_position: 0.10,
      finishing: 0.10,
      long_passing: 0.09,
      long_shots: 0.07,
      curve: 0.06,
      acceleration: 0.07,
      penalties: 0.04,
    },
  },
  {
    role: 'Target Forward',
    group: 'FWD',
    weights: {
      strength: 0.15,
      heading_accuracy: 0.14,
      jumping: 0.12,
      finishing: 0.12,
      shot_power: 0.11,
      att_position: 0.10,
      ball_control: 0.09,
      volleys: 0.06,
      aggression: 0.06,
      penalties: 0.04,
    },
  },
];

export function roleToPlanId(role: PlayerRole): string {
  return `PLAN_${role.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`;
}

export const DEVELOPMENT_PLAN_CATALOG: Record<string, DevelopmentPlanConfig> = (() => {
  const catalog: Record<string, DevelopmentPlanConfig> = {
    BALANCED: buildPlan(
      'BALANCED',
      'Balanced Progression',
      'Balanced',
      'ALL',
      {
        acceleration: 0.07,
        sprint_speed: 0.07,
        finishing: 0.07,
        vision: 0.07,
        long_passing: 0.07,
        ball_control: 0.08,
        dribbling: 0.07,
        interceptions: 0.06,
        defensive_awareness: 0.06,
        strength: 0.06,
      },
      true
    ),
  };
  for (const spec of ROLE_PLAN_SPECS) {
    const id = roleToPlanId(spec.role);
    catalog[id] = buildPlan(id, spec.role, spec.role, spec.group, spec.weights, false);
  }
  return catalog;
})();

export function validateDevelopmentPlanCatalog(): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  for (const plan of Object.values(DEVELOPMENT_PLAN_CATALOG)) {
    if (plan.allowAutoWfSmUpgrade !== false) {
      errors.push(`${plan.id}: allowAutoWfSmUpgrade must be false`);
    }
    const coreEntries = Object.entries(plan.attributeWeights.universalCore);
    const roleEntries = Object.entries(plan.attributeWeights.tacticalRole);
    const allEntries = [...coreEntries, ...roleEntries];
    if (allEntries.length < 15 || allEntries.length > 18) {
      errors.push(`${plan.id}: expected 15-18 attribute weights, got ${allEntries.length}`);
    }
    for (const reqKey of Object.keys(UNIVERSAL_CORE_BASE)) {
      if (!((plan.attributeWeights.universalCore[reqKey] ?? 0) > 0)) {
        errors.push(`${plan.id}: missing universal core key "${reqKey}"`);
      }
    }
    let sum = 0;
    for (const [k, w] of allEntries) {
      if (!(w > 0)) {
        errors.push(`${plan.id}: zero or negative dead-slot weight on "${k}"`);
      }
      sum += w;
    }
    if (Math.abs(sum - 1.0) > 1e-4) {
      errors.push(`${plan.id}: weight sum ${sum.toFixed(5)} != 1.0`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function getDevelopmentPlanById(id?: string): DevelopmentPlanConfig {
  if (id && DEVELOPMENT_PLAN_CATALOG[id]) {
    return DEVELOPMENT_PLAN_CATALOG[id];
  }
  return DEVELOPMENT_PLAN_CATALOG.BALANCED;
}

export function getDevelopmentPlansForPosition(pos: Position): DevelopmentPlanConfig[] {
  const group = getPositionGroup(pos);
  const plans = Object.values(DEVELOPMENT_PLAN_CATALOG).filter(
    (p) => p.id === 'BALANCED' || p.positionGroup === group
  );
  return plans;
}

export function getDevelopmentPlanForPlayer(player: Player): DevelopmentPlanConfig {
  const planId = player.trainingFocus?.developmentPlanId;
  if (planId && DEVELOPMENT_PLAN_CATALOG[planId]) {
    return DEVELOPMENT_PLAN_CATALOG[planId];
  }
  return DEVELOPMENT_PLAN_CATALOG.BALANCED;
}

const PLAN_SIX_CAT_CACHE: Record<string, Record<keyof PlayerAttributes, number>> = {};

export function aggregatePlanWeightsToSixCategories(
  plan: DevelopmentPlanConfig
): Record<keyof PlayerAttributes, number> {
  const cached = PLAN_SIX_CAT_CACHE[plan.id];
  if (cached) return cached;

  const buckets: Record<keyof PlayerAttributes, number> = {
    pace: 0,
    shooting: 0,
    passing: 0,
    dribbling: 0,
    defending: 0,
    physical: 0,
  };
  const allEntries = [
    ...Object.entries(plan.attributeWeights.universalCore),
    ...Object.entries(plan.attributeWeights.tacticalRole),
  ];
  let total = 0;
  for (const [attrKey, weight] of allEntries) {
    const cat = DETAIL_TO_SIX_CAT[attrKey as DetailAttrKey] ?? 'passing';
    buckets[cat] += weight;
    total += weight;
  }
  if (total > 0) {
    (Object.keys(buckets) as (keyof PlayerAttributes)[]).forEach((k) => {
      buckets[k] = Math.round((buckets[k] / total) * 10000) / 10000;
    });
  }
  PLAN_SIX_CAT_CACHE[plan.id] = buckets;
  return buckets;
}

export function canStartTechnicalStarTraining(
  player: Player,
  target: 'WEAK_FOOT' | 'SKILL_MOVES'
): { ok: boolean; reason?: string; requiredXp?: number } {
  const current = target === 'WEAK_FOOT' ? player.weakFoot : player.skillMoves;
  const native =
    target === 'WEAK_FOOT'
      ? (player.nativeWeakFoot ?? player.weakFoot)
      : (player.nativeSkillMoves ?? player.skillMoves);
  if (current >= 5) {
    return { ok: false, reason: 'Already at maximum 5-star rating.' };
  }
  if (current - native >= TECHNICAL_STAR_UPGRADE_CONFIG.maxDeltaFromNative) {
    return {
      ok: false,
      reason: `Capped at +${TECHNICAL_STAR_UPGRADE_CONFIG.maxDeltaFromNative} stars above native baseline (${native}★).`,
    };
  }
  const nextLevel = (current + 1) as 2 | 3 | 4 | 5;
  const requiredXp = TECHNICAL_STAR_UPGRADE_CONFIG.xpCostPerStarLevel[nextLevel] ?? 14000;
  return { ok: true, requiredXp };
}

export function advancePlayerTechnicalStarTraining(player: Player, weeklyXpGain: number): Player {
  const training = player.trainingFocus?.technicalStarTraining;
  if (!training || weeklyXpGain <= 0) return player;

  const nativeWf = player.nativeWeakFoot ?? player.weakFoot;
  const nativeSm = player.nativeSkillMoves ?? player.skillMoves;
  const currentVal = training.target === 'WEAK_FOOT' ? player.weakFoot : player.skillMoves;
  const nativeVal = training.target === 'WEAK_FOOT' ? nativeWf : nativeSm;

  if (
    currentVal >= 5 ||
    currentVal - nativeVal >= TECHNICAL_STAR_UPGRADE_CONFIG.maxDeltaFromNative
  ) {
    return {
      ...player,
      nativeWeakFoot: nativeWf,
      nativeSkillMoves: nativeSm,
      trainingFocus: player.trainingFocus
        ? { ...player.trainingFocus, technicalStarTraining: null }
        : player.trainingFocus,
    };
  }

  const nextXp = training.currentXp + weeklyXpGain;
  if (nextXp >= training.requiredXp) {
    const upgraded = Math.min(5, currentVal + 1) as 1 | 2 | 3 | 4 | 5;
    return {
      ...player,
      weakFoot: training.target === 'WEAK_FOOT' ? upgraded : player.weakFoot,
      skillMoves: training.target === 'SKILL_MOVES' ? upgraded : player.skillMoves,
      nativeWeakFoot: nativeWf,
      nativeSkillMoves: nativeSm,
      trainingFocus: player.trainingFocus
        ? { ...player.trainingFocus, technicalStarTraining: null }
        : player.trainingFocus,
    };
  }

  return {
    ...player,
    nativeWeakFoot: nativeWf,
    nativeSkillMoves: nativeSm,
    trainingFocus: player.trainingFocus
      ? {
          ...player.trainingFocus,
          technicalStarTraining: { ...training, currentXp: Math.round(nextXp) },
        }
      : player.trainingFocus,
  };
}

/**
 * Orthogonal Role Mastery (+ / ++): unlocks from match minutes & tactical coaching
 * regardless of whether the player uses a Balanced or specialized Development Plan.
 */
export function advancePlayerRoleMastery(
  player: Player,
  role: PlayerRole,
  xpGain: number
): Player {
  if (xpGain <= 0) return player;
  const existingMap = player.roleMasteryXp ?? {};
  const nextXp = Math.round((existingMap[role] ?? 0) + xpGain);

  const existingRoleIdx = player.preferredRoles.findIndex((r) => r.role === role);
  let nextRoles = [...player.preferredRoles];
  const targetAffinity =
    nextXp >= 260 ? 'Role++' : nextXp >= 100 ? 'Role+' : 'Familiar';

  if (existingRoleIdx >= 0) {
    const cur = nextRoles[existingRoleIdx].affinity;
    const rank = { Familiar: 0, 'Role+': 1, 'Role++': 2 };
    if (rank[targetAffinity] > rank[cur]) {
      nextRoles[existingRoleIdx] = { role, affinity: targetAffinity };
    }
  } else if (nextXp >= 60) {
    nextRoles.push({ role, affinity: targetAffinity });
  }

  return {
    ...player,
    roleMasteryXp: {
      ...existingMap,
      [role]: nextXp,
    },
    preferredRoles: nextRoles,
  };
}
