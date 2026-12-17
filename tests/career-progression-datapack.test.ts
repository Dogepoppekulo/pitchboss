import { describe, expect, it } from 'vitest';
import {
  computeStarRating,
  FAMILIARITY_THRESHOLDS,
  getAttributeUpgradeCost,
  getFamiliarityTierFromXp,
  lookupLevelForXp,
  selectRegenArchetype,
  selectYouthArchetype,
  stepPlayerProgression,
  stepRoleFamiliarity,
} from '../src/career-engine/datapack-progression';
import {
  computePlayerTargetPosition,
  DEFAULT_SIM_DATAPACK_DIR,
  loadSimDatapack,
  PlayerAttributes,
  PlayerEventProfile,
  resolveDiscreteEvent,
  TeamMentality,
} from '../src/match-engine/sim-datapack';

function makeAttrs(overrides: Partial<PlayerAttributes> = {}): PlayerAttributes {
  return {
    acceleration: 78,
    sprintSpeed: 79,
    agility: 77,
    balance: 76,
    strength: 75,
    stamina: 82,
    reactions: 80,
    composure: 79,
    vision: 78,
    positioning: 77,
    ballControl: 80,
    dribbling: 79,
    shortPassing: 81,
    longPassing: 77,
    finishing: 75,
    shotPower: 78,
    longShots: 74,
    interceptions: 74,
    defensiveAwareness: 73,
    standingTackle: 72,
    aggression: 75,
    gkDiving: 82,
    gkHandling: 80,
    gkPositioning: 83,
    gkReflexes: 84,
    ...overrides,
  };
}

describe('Blocco 2 — Career Progression, Role Familiarity & Star Ratings', () => {
  const pack = loadSimDatapack(DEFAULT_SIM_DATAPACK_DIR, { verifyChecksums: true });

  it('exposes complete career_progression.json structures in SimDatapack', () => {
    const cp = pack.careerProgression;
    expect(cp.archetypeToCurveId.size).toBe(13);
    expect(cp.levelProgressByCurve.get(1)?.length).toBe(50);
    expect(cp.levelProgressByCurve.get(2)?.length).toBe(50);
    expect(cp.upgradeCostsByCurve.size).toBe(5);
    expect(cp.archetypeAttrCurveMap.size).toBe(468);
    expect(cp.levelCaps.length).toBe(52);
    expect(cp.youthArchetypes.length).toBe(72);
    expect(cp.regenArchetypes.length).toBe(66);
    expect(cp.starRatingBoundaries.length).toBe(11);

    // Youth & regen template lookup
    const youth = selectYouthArchetype(pack, 0, 15.5);
    expect(youth.attributes.curve).toBeGreaterThan(0);
    const regen = selectRegenArchetype(pack, 10, 18);
    expect(regen.overall).toBeGreaterThanOrEqual(49);

    // Level & upgrade cost lookup
    const lvl1 = lookupLevelForXp(pack, 9, 0);
    const lvl26 = lookupLevelForXp(pack, 9, 192800);
    expect(lvl1.level).toBe(1);
    expect(lvl26.level).toBe(26);
    expect(getAttributeUpgradeCost(pack, 1, 1, 75)).toBeGreaterThanOrEqual(1);
  });

  it('maps OVR to exact Star Rating across all 11 starratingboundaries', () => {
    const cases: Array<[number, number]> = [
      [0, 0.0],
      [59, 0.5],
      [60, 1.0],
      [63, 1.5],
      [65, 2.0],
      [67, 2.5],
      [69, 3.0],
      [71, 3.5],
      [75, 4.0],
      [79, 4.5],
      [83, 5.0],
      [95, 5.0],
    ];
    for (const [ovr, expectedStars] of cases) {
      expect(computeStarRating(pack, ovr).stars).toBe(expectedStars);
    }
  });

  it('is 100% deterministic and scales progression by minutes, rating, development focus, and cohort', () => {
    const baseInput = {
      cohort: 'first_team' as const,
      age: 19,
      baselineOvr: 72,
      potential: 88,
      archetypeId: 10,
      posGroupId: 7,
      roleId: 'AM_PLAYMAKER_BUILDUP',
      growthProfile: 'explosive_start' as const,
      developmentFocus: 'role_focused' as const,
      minutesPlayed: 1800,
      averageMatchRating: 7.5,
      periodWeeks: 20,
      currentXp: 12000,
      currentRoleFamiliarityXp: 110,
      matchesPrimaryPosition: true,
      coachTacticalBonus: 0.15,
    };

    const runA = stepPlayerProgression(pack, baseInput);
    const runB = stepPlayerProgression(pack, baseInput);
    expect(runA).toEqual(runB);
    expect(runA.ovrDelta).toBeGreaterThan(0);
    expect(runA.baselineOvrAfter).toBeLessThanOrEqual(baseInput.potential);
    expect(runA.levelAfter).toBeGreaterThan(runA.levelBefore);

    // Higher minutes + better rating beats benchwarmer
    const benchwarmer = stepPlayerProgression(pack, {
      ...baseInput,
      minutesPlayed: 120,
      averageMatchRating: 6.1,
    });
    expect(runA.xpGained).toBeGreaterThan(benchwarmer.xpGained);
    expect(runA.baselineOvrAfter).toBeGreaterThan(benchwarmer.baselineOvrAfter);

    // Role-focused accelerates familiarity faster than balanced
    const balanced = stepPlayerProgression(pack, {
      ...baseInput,
      developmentFocus: 'balanced',
    });
    expect(runA.roleFamiliarity.xpGained).toBeGreaterThan(
      balanced.roleFamiliarity.xpGained
    );

    // Youth Academy & Regen cohorts work cleanly
    const youthRes = stepPlayerProgression(pack, {
      ...baseInput,
      cohort: 'youth_academy',
      age: 16,
      baselineOvr: 60,
      potential: 90,
    });
    const regenRes = stepPlayerProgression(pack, {
      ...baseInput,
      cohort: 'regen',
      age: 18,
      baselineOvr: 64,
      potential: 89,
    });
    expect(youthRes.baselineOvrAfter).toBeGreaterThan(60);
    expect(regenRes.baselineOvrAfter).toBeGreaterThan(64);
  });

  it('protects U21 potential under poor ratings and applies physical-first decline for post-peak veterans', () => {
    const u21Poor = stepPlayerProgression(pack, {
      cohort: 'first_team',
      age: 19,
      baselineOvr: 70,
      potential: 88,
      archetypeId: 13,
      posGroupId: 10,
      roleId: 'ST_ADVANCEDFORWARD_ATTACK',
      growthProfile: 'default',
      developmentFocus: 'balanced',
      minutesPlayed: 900,
      averageMatchRating: 5.2,
      periodWeeks: 36,
      currentXp: 5000,
      currentRoleFamiliarityXp: 100,
      matchesPrimaryPosition: true,
    });
    expect(u21Poor.potentialAfter).toBeGreaterThanOrEqual(86);

    const veteran = stepPlayerProgression(pack, {
      cohort: 'first_team',
      age: 34,
      baselineOvr: 84,
      potential: 84,
      archetypeId: 9,
      posGroupId: 6,
      roleId: 'CM_BoxToBox_Balanced',
      growthProfile: 'explosive_start', // peak ends at 27
      developmentFocus: 'balanced',
      minutesPlayed: 1500,
      averageMatchRating: 7.0,
      periodWeeks: 40,
      currentXp: 400000,
      currentRoleFamiliarityXp: 480,
      matchesPrimaryPosition: true,
      attributes: {
        acceleration: 78,
        sprint_speed: 77,
        stamina: 80,
        agility: 76,
        short_passing: 87,
        vision: 88,
        composure: 89,
      },
    });

    expect(veteran.baselineOvrAfter).toBeLessThan(veteran.baselineOvrBefore);
    // Physical attributes decline noticeably while mental/technical stay preserved
    expect(veteran.updatedAttributes.acceleration).toBeLessThan(78);
    expect(veteran.updatedAttributes.sprint_speed).toBeLessThan(77);
    expect(veteran.updatedAttributes.composure).toBe(89);
    expect(veteran.updatedAttributes.vision).toBe(88);
  });

  it('evolves role familiarity (unfamiliar -> base -> plus -> plus_plus) and improves match-engine effectiveness', () => {
    expect(getFamiliarityTierFromXp(0)).toBe('unfamiliar');
    expect(getFamiliarityTierFromXp(FAMILIARITY_THRESHOLDS.base)).toBe('base');
    expect(getFamiliarityTierFromXp(FAMILIARITY_THRESHOLDS.plus)).toBe('plus');
    expect(getFamiliarityTierFromXp(FAMILIARITY_THRESHOLDS.plus_plus)).toBe('plus_plus');

    let xp = 50;
    const step1 = stepRoleFamiliarity(pack, {
      roleId: 'AM_PLAYMAKER_BUILDUP',
      currentFamiliarityXp: xp,
      minutesPlayed: 450,
      averageMatchRating: 7.4,
      trainingWeeks: 4,
      matchesPrimaryPosition: true,
    });
    expect(step1.previousTier).toBe('unfamiliar');
    expect(step1.nextTier).toBe('base');
    expect(step1.promoted).toBe(true);
    xp = step1.nextXp;

    const step2 = stepRoleFamiliarity(pack, {
      roleId: 'AM_PLAYMAKER_BUILDUP',
      currentFamiliarityXp: xp,
      minutesPlayed: 450,
      averageMatchRating: 7.4,
      trainingWeeks: 4,
      matchesPrimaryPosition: true,
    });
    expect(step2.nextTier).toBe('plus');

    const step3 = stepRoleFamiliarity(pack, {
      roleId: 'AM_PLAYMAKER_BUILDUP',
      currentFamiliarityXp: step2.nextXp,
      minutesPlayed: 1100,
      averageMatchRating: 7.8,
      trainingWeeks: 10,
      matchesPrimaryPosition: true,
    });
    expect(step3.nextTier).toBe('plus_plus');
    expect(step3.matchEventFactor).toBeGreaterThan(step1.matchEventFactor);

    // Connect familiarity tier to match engine positioning & event resolution
    const f4231 = pack.formationsByName.get('4-2-3-1')!;
    const mentality: TeamMentality = {
      buildUpStyle: 'short_passing',
      lineHeight: 60,
      offensiveWidth: 55,
      pressingIntensity: 65,
      scoreDiff: 0,
      minute: 60,
    };

    const posBase = computePlayerTargetPosition(pack, {
      slot: f4231.slots[8],
      roleId: 'AM_PLAYMAKER_BUILDUP',
      phase: 'in_possession',
      familiarity: step1.nextTier,
      ball: { x: 0.72, z: 0.4 },
      mentality,
    });
    const posPlusPlus = computePlayerTargetPosition(pack, {
      slot: f4231.slots[8],
      roleId: 'AM_PLAYMAKER_BUILDUP',
      phase: 'in_possession',
      familiarity: step3.nextTier,
      ball: { x: 0.72, z: 0.4 },
      mentality,
    });
    expect(posPlusPlus.familiarityExecution).toBeGreaterThan(
      posBase.familiarityExecution
    );

    const amProfile: PlayerEventProfile = {
      playerId: 'AM_1',
      slotIndex: 8,
      roleId: 'AM_PLAYMAKER_BUILDUP',
      familiarity: step1.nextTier,
      attributes: makeAttrs({ vision: 88, shortPassing: 87 }),
      playstylesBase: ['tiki_taka'],
      playstylesPlus: [],
    };
    const dmProfile: PlayerEventProfile = {
      playerId: 'DM_1',
      slotIndex: 5,
      roleId: 'DM_Holding_Defend',
      familiarity: 'plus',
      attributes: makeAttrs(),
      playstylesBase: [],
      playstylesPlus: [],
    };

    const evtBase = resolveDiscreteEvent(pack, {
      eventType: 'pass',
      phase: 'in_possession',
      attacker: amProfile,
      defender: dmProfile,
      matchId: 'PROG_FAM_1',
      minute: 60,
      tickIndex: 2,
    });
    const evtPlusPlus = resolveDiscreteEvent(pack, {
      eventType: 'pass',
      phase: 'in_possession',
      attacker: { ...amProfile, familiarity: step3.nextTier },
      defender: dmProfile,
      matchId: 'PROG_FAM_1',
      minute: 60,
      tickIndex: 2,
    });
    expect(evtPlusPlus.attacker.effectiveScore).toBeGreaterThan(
      evtBase.attacker.effectiveScore
    );
    expect(evtPlusPlus.successProbability).toBeGreaterThan(
      evtBase.successProbability
    );
  });
});
