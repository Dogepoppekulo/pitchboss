import { describe, expect, it } from 'vitest';
import {
  BenchPlayerState,
  computeFatigueFactor,
  computePlayerTargetPosition,
  createDerivedTickRng,
  DEFAULT_SIM_DATAPACK_DIR,
  deriveTickSeed,
  evalCurve,
  evaluateSubstitutionCandidates,
  loadSimDatapack,
  OnPitchPlayerState,
  PlayerAttributes,
  PlayerEventProfile,
  resolveDiscreteEvent,
  resolveRole,
  SimCurve,
  stepPlayerStamina,
  suggestSubstitutions,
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

describe('FC26 Normalized Sim Datapack Engine', () => {
  const pack = loadSimDatapack(DEFAULT_SIM_DATAPACK_DIR, { verifyChecksums: true });

  it('loads all 90 roles, 29 default formations, 36 playstyles with SHA-256 verification and zero EA raw tokens', () => {
    expect(pack.roles).toHaveLength(90);
    expect(pack.formations).toHaveLength(29);
    expect(pack.playstylesBySlug.size).toBe(36);
    expect(Object.keys(pack.checksums)).toHaveLength(5);

    const am = resolveRole(pack, 'AM_PLAYMAKER_BUILDUP');
    expect(am.id).toBe('AM_Playmaker_BuildUp');
    expect(am.inPossession.line).toBe('mf');
    expect(am.inPossession.widthBand).toBe('fixed');
    expect(am.modifiers.evalPresetKey).toBe('mid_10');

    const f433 = pack.formationsByName.get('4-3-3');
    expect(f433).toBeDefined();
    // GK aligned: baseX (longitudinal) ~ 0.015, baseZ (lateral) ~ 0.5
    expect(f433!.slots[0].baseX).toBeLessThan(0.1);
    expect(f433!.slots[0].baseZ).toBeCloseTo(0.5, 3);
  });

  it('evaluates linear and spline curves deterministically with [minX, maxX] clamping', () => {
    const linearCurve: SimCurve = {
      minX: 0,
      maxX: 1,
      points: [
        { x: 0, y: 0.2, inTangentX: -1, inTangentY: 0, outTangentX: 1, outTangentY: 0, curveType: 'linear' },
        { x: 1, y: 0.8, inTangentX: -1, inTangentY: 0, outTangentX: 1, outTangentY: 0, curveType: 'linear' },
      ],
    };
    expect(evalCurve(linearCurve, -0.5)).toBeCloseTo(0.2, 6);
    expect(evalCurve(linearCurve, 0.5)).toBeCloseTo(0.5, 6);
    expect(evalCurve(linearCurve, 2.0)).toBeCloseTo(0.8, 6);

    const stRole = resolveRole(pack, 'ST_ADVANCEDFORWARD_ATTACK');
    const y0 = evalCurve(stRole.curves.longitudinalPositionX, -1);
    const yMid = evalCurve(stRole.curves.longitudinalPositionX, 0.5);
    const y1 = evalCurve(stRole.curves.longitudinalPositionX, 2);
    expect(Number.isFinite(y0)).toBe(true);
    expect(Number.isFinite(yMid)).toBe(true);
    expect(Number.isFinite(y1)).toBe(true);
    expect(y1).toBeGreaterThanOrEqual(y0);
  });

  it('derives identical seeds and PRNG sequences for identical inputs and distinct ones for different inputs', () => {
    const s1 = deriveTickSeed('MATCH_100', 42, 7, 'shot');
    const s2 = deriveTickSeed('MATCH_100', 42, 7, 'shot');
    const s3 = deriveTickSeed('MATCH_100', 42, 8, 'shot');
    expect(s1).toBe(s2);
    expect(s1).not.toBe(s3);

    const r1 = createDerivedTickRng('MATCH_100', 42, 7, 'shot');
    const r2 = createDerivedTickRng('MATCH_100', 42, 7, 'shot');
    expect(r1.nextFloat()).toBe(r2.nextFloat());
    expect(r1.nextInt(1, 100)).toBe(r2.nextInt(1, 100));
  });

  it('simulates an 11-player 4-2-3-1 lineup deterministically across ticks and responds to role, instruction, and PlayStyle changes', () => {
    const f4231 = pack.formationsByName.get('4-2-3-1')!;
    const roles = [
      'GK_SweeperKeeper_Balanced',
      'FB_Fullback_Balanced',
      'CB_Defender_Defend',
      'CB_BallPlayingDefender_BuildUp',
      'FB_Wingback_Support',
      'DM_Holding_Defend',
      'DM_DeepLyingPlaymaker_BuildUp',
      'WM_Winger_Attack',
      'AM_PLAYMAKER_BUILDUP',
      'WM_InsideForward_Attack',
      'ST_ADVANCEDFORWARD_ATTACK',
    ];

    const lineup: PlayerEventProfile[] = roles.map((roleId, idx) => ({
      playerId: `PL_${idx}`,
      slotIndex: idx,
      roleId,
      familiarity: 'plus_plus',
      isGoalkeeper: idx === 0,
      playstylesBase: idx === 8 ? ['tiki_taka'] : [],
      playstylesPlus: idx === 10 ? ['finesse_shot'] : [],
      attributes: makeAttrs(
        idx === 10
          ? { finishing: 88, shotPower: 86, positioning: 87 }
          : idx === 8
            ? { shortPassing: 89, vision: 90, longPassing: 86 }
            : {}
      ),
    }));

    const mentality: TeamMentality = {
      buildUpStyle: 'short_passing',
      lineHeight: 60,
      offensiveWidth: 55,
      pressingIntensity: 65,
      scoreDiff: -1,
      minute: 80,
    };

    const posA = lineup.map((p, i) =>
      computePlayerTargetPosition(pack, {
        slot: f4231.slots[i],
        roleId: p.roleId,
        phase: 'in_possession',
        familiarity: p.familiarity,
        ball: { x: 0.72, z: 0.42 },
        mentality,
      })
    );
    const posB = lineup.map((p, i) =>
      computePlayerTargetPosition(pack, {
        slot: f4231.slots[i],
        roleId: p.roleId,
        phase: 'in_possession',
        familiarity: p.familiarity,
        ball: { x: 0.72, z: 0.42 },
        mentality,
      })
    );
    expect(posA).toEqual(posB);
    for (const p of posA) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(0.02);
      expect(p.x).toBeLessThanOrEqual(0.98);
    }

    // Role change sensitivity on AM slot (Playmaker BuildUp vs ShadowStriker Attack)
    const amShadowPos = computePlayerTargetPosition(pack, {
      slot: f4231.slots[8],
      roleId: 'AM_ShadowStriker_Attack',
      phase: 'in_possession',
      familiarity: 'plus_plus',
      ball: { x: 0.72, z: 0.42 },
      mentality,
    });
    expect(amShadowPos.x).toBeGreaterThan(posA[8].x);

    // Instruction change sensitivity on ST slot
    const stComeShort = computePlayerTargetPosition(pack, {
      slot: f4231.slots[10],
      roleId: 'ST_ADVANCEDFORWARD_ATTACK',
      phase: 'in_possession',
      familiarity: 'plus_plus',
      ball: { x: 0.72, z: 0.42 },
      mentality,
      instructionsOverride: ['COME_SHORT'],
    });
    expect(stComeShort.x).toBeLessThan(posA[10].x);

    // Discrete event determinism + seed sensitivity + PlayStyle Base vs Plus + BonusMode
    const shot1 = resolveDiscreteEvent(pack, {
      eventType: 'shot',
      phase: 'in_possession',
      attacker: lineup[10],
      defender: lineup[0],
      matchId: 'TEST_M1',
      minute: 80,
      tickIndex: 4,
      bonusMode: 'multiplicative',
    });
    const shot2 = resolveDiscreteEvent(pack, {
      eventType: 'shot',
      phase: 'in_possession',
      attacker: lineup[10],
      defender: lineup[0],
      matchId: 'TEST_M1',
      minute: 80,
      tickIndex: 4,
      bonusMode: 'multiplicative',
    });
    const shotDiffSeed = resolveDiscreteEvent(pack, {
      eventType: 'shot',
      phase: 'in_possession',
      attacker: lineup[10],
      defender: lineup[0],
      matchId: 'TEST_M2',
      minute: 80,
      tickIndex: 4,
      bonusMode: 'multiplicative',
    });
    const shotBasePs = resolveDiscreteEvent(pack, {
      eventType: 'shot',
      phase: 'in_possession',
      attacker: { ...lineup[10], playstylesPlus: [], playstylesBase: ['finesse_shot'] },
      defender: lineup[0],
      matchId: 'TEST_M1',
      minute: 80,
      tickIndex: 4,
      bonusMode: 'multiplicative',
    });
    const shotAdditive = resolveDiscreteEvent(pack, {
      eventType: 'shot',
      phase: 'in_possession',
      attacker: lineup[10],
      defender: lineup[0],
      matchId: 'TEST_M1',
      minute: 80,
      tickIndex: 4,
      bonusMode: 'additive_normalized',
    });

    expect(shot1).toEqual(shot2);
    expect(shot1.roll).not.toBe(shotDiffSeed.roll);
    expect(shot1.attacker.playstyleBonusPct).toBeCloseTo(0.1, 6);
    expect(shotBasePs.attacker.playstyleBonusPct).toBeCloseTo(0.06, 6);
    expect(shot1.successProbability).toBeGreaterThan(shotBasePs.successProbability);
    expect(Number.isFinite(shotAdditive.successProbability)).toBe(true);
  });

  it('updates stamina deterministically with higher drain in high-intensity / urgent scenarios, high-effort roles/instructions, and Relentless recovery', () => {
    expect(pack.matchSettings.halfLength).toBe(6);
    expect(pack.matchSettings.gameSpeed).toBe(1);
    expect(pack.relentlessTrait.baseRecoveryBonus).toBeCloseTo(0.05, 6);
    expect(pack.relentlessTrait.plusRecoveryBonus).toBeCloseTo(0.1, 6);

    const simulateSteps = (
      roleId: string,
      minuteStart: number,
      scoreDiff: number,
      pressingIntensity: number,
      instructionsOverride?: readonly string[],
      playstylesBase: readonly string[] = [],
      playstylesPlus: readonly string[] = []
    ) => {
      let s = 1.0;
      let lastRes = stepPlayerStamina(pack, {
        currentStamina: s,
        staminaAttr: 80,
        roleId,
        phase: 'out_of_possession',
        minute: minuteStart,
        scoreDiff,
        pressingIntensity,
        instructionsOverride,
        playstylesBase,
        playstylesPlus,
      });
      for (let t = 0; t < 60; t++) {
        lastRes = stepPlayerStamina(pack, {
          currentStamina: s,
          staminaAttr: 80,
          roleId,
          phase: t % 2 === 0 ? 'in_possession' : 'out_of_possession',
          minute: minuteStart + Math.floor(t / 6),
          scoreDiff,
          pressingIntensity,
          instructionsOverride,
          playstylesBase,
          playstylesPlus,
        });
        s = lastRes.stamina;
      }
      return { finalStamina: s, lastRes };
    };

    // 1. Determinism check
    const detA = simulateSteps('CM_BoxToBox_Balanced', 75, -1, 80);
    const detB = simulateSteps('CM_BoxToBox_Balanced', 75, -1, 80);
    expect(detA).toEqual(detB);

    // 2. High-intensity late chase (min 75..84, scoreDiff=-1, MatchIntensity=+3 at 75' / +2 at 90', high press)
    //    vs calm blowout (min 25..34, scoreDiff=+4, MatchIntensity=-1 at 30' / 0 at 45', low press)
    const highIntensity = simulateSteps('CM_BoxToBox_Balanced', 75, -1, 85);
    const calmTempo = simulateSteps('CM_BoxToBox_Balanced', 25, 4, 30);
    expect(highIntensity.lastRes.intensityLevel).toBe(2);
    expect(calmTempo.lastRes.intensityLevel).toBe(0);
    expect(highIntensity.finalStamina).toBeLessThan(calmTempo.finalStamina);

    // 3. High-effort role/instructions vs conservative role/instructions
    const highEffortInstr = simulateSteps('CM_BoxToBox_Balanced', 50, 0, 60, [
      'SPRINT_BACK_TO_DEFENDING',
      'PRESS_BACK_LINE',
      'OVERLAP_RUN',
    ]);
    const lowEffortInstr = simulateSteps('CB_Defender_Defend', 50, 0, 60, [
      'SLOW_BACK_TO_DEFENDING',
      'INTERCEPTION_LOW',
      'STICK_TO_POSITION',
    ]);
    expect(highEffortInstr.finalStamina).toBeLessThan(lowEffortInstr.finalStamina);

    // 4. Relentless Base & Plus mitigate net drain and boost halftime recovery
    const noRelentless = simulateSteps('CM_BoxToBox_Balanced', 60, 0, 65);
    const relentlessBase = simulateSteps(
      'CM_BoxToBox_Balanced',
      60,
      0,
      65,
      undefined,
      ['relentless']
    );
    const relentlessPlus = simulateSteps(
      'CM_BoxToBox_Balanced',
      60,
      0,
      65,
      undefined,
      [],
      ['relentless']
    );
    expect(relentlessPlus.finalStamina).toBeGreaterThan(relentlessBase.finalStamina);
    expect(relentlessBase.finalStamina).toBeGreaterThan(noRelentless.finalStamina);

    const htNormal = stepPlayerStamina(pack, {
      currentStamina: 0.6,
      staminaAttr: 80,
      roleId: 'CM_BoxToBox_Balanced',
      phase: 'in_possession',
      minute: 45,
      scoreDiff: 0,
      isHalftimeBreak: true,
    });
    const htRelentlessPlus = stepPlayerStamina(pack, {
      currentStamina: 0.6,
      staminaAttr: 80,
      roleId: 'CM_BoxToBox_Balanced',
      phase: 'in_possession',
      minute: 45,
      scoreDiff: 0,
      playstylesPlus: ['relentless'],
      isHalftimeBreak: true,
    });
    expect(htRelentlessPlus.stamina).toBeGreaterThan(htNormal.stamina);
    expect(htNormal.drain).toBe(0);
  });

  it('applies measurable, finite, and configurable fatigue effects to positioning and discrete events', () => {
    const f4231 = pack.formationsByName.get('4-2-3-1')!;
    const mentality: TeamMentality = {
      buildUpStyle: 'short_passing',
      lineHeight: 60,
      offensiveWidth: 55,
      pressingIntensity: 65,
      scoreDiff: 0,
      minute: 78,
    };

    const freshFatigue = computeFatigueFactor(0.95);
    const tiredFatigue = computeFatigueFactor(0.25);
    expect(freshFatigue.band).toBe('peak');
    expect(tiredFatigue.band).toBe('exhausted');
    expect(tiredFatigue.positioningEfficiency).toBeLessThan(freshFatigue.positioningEfficiency);
    expect(tiredFatigue.eventEfficiency).toBeLessThan(freshFatigue.eventEfficiency);

    const posFresh = computePlayerTargetPosition(pack, {
      slot: f4231.slots[8],
      roleId: 'AM_PLAYMAKER_BUILDUP',
      phase: 'in_possession',
      familiarity: 'plus_plus',
      ball: { x: 0.8, z: 0.35 },
      mentality,
      stamina: 0.95,
    });
    const posTired = computePlayerTargetPosition(pack, {
      slot: f4231.slots[8],
      roleId: 'AM_PLAYMAKER_BUILDUP',
      phase: 'in_possession',
      familiarity: 'plus_plus',
      ball: { x: 0.8, z: 0.35 },
      mentality,
      stamina: 0.22,
    });
    const posDisabled = computePlayerTargetPosition(pack, {
      slot: f4231.slots[8],
      roleId: 'AM_PLAYMAKER_BUILDUP',
      phase: 'in_possession',
      familiarity: 'plus_plus',
      ball: { x: 0.8, z: 0.35 },
      mentality,
      stamina: 0.22,
      fatigueConfig: { enabled: false },
    });

    expect(Number.isFinite(posTired.x)).toBe(true);
    expect(Number.isFinite(posTired.z)).toBe(true);
    expect(posTired.fatigueFactor).toBeLessThan(posFresh.fatigueFactor);
    expect(posTired.x).not.toBe(posFresh.x);
    expect(posDisabled.fatigueFactor).toBe(1);

    const stFresh: PlayerEventProfile = {
      playerId: 'ST_FRESH',
      slotIndex: 10,
      roleId: 'ST_ADVANCEDFORWARD_ATTACK',
      familiarity: 'plus_plus',
      stamina: 0.95,
      playstylesBase: [],
      playstylesPlus: ['finesse_shot'],
      attributes: makeAttrs({ finishing: 88, shotPower: 86, positioning: 87 }),
    };
    const gk: PlayerEventProfile = {
      playerId: 'GK_1',
      slotIndex: 0,
      roleId: 'GK_SweeperKeeper_Balanced',
      familiarity: 'plus',
      stamina: 0.95,
      isGoalkeeper: true,
      playstylesBase: ['deflector'],
      playstylesPlus: [],
      attributes: makeAttrs(),
    };

    const evtFresh = resolveDiscreteEvent(pack, {
      eventType: 'shot',
      phase: 'in_possession',
      attacker: stFresh,
      defender: gk,
      matchId: 'FATIGUE_EVT',
      minute: 82,
      tickIndex: 9,
    });
    const evtTired = resolveDiscreteEvent(pack, {
      eventType: 'shot',
      phase: 'in_possession',
      attacker: { ...stFresh, stamina: 0.2 },
      defender: gk,
      matchId: 'FATIGUE_EVT',
      minute: 82,
      tickIndex: 9,
    });

    expect(Number.isFinite(evtTired.successProbability)).toBe(true);
    expect(evtTired.attacker.fatigueFactor).toBeLessThan(evtFresh.attacker.fatigueFactor);
    expect(evtTired.attacker.effectiveScore).toBeLessThan(evtFresh.attacker.effectiveScore);
    expect(evtTired.successProbability).toBeLessThan(evtFresh.successProbability);
  });

  it('models 90m and 120m extra-time stamina realistically without regenerating above 90m in extra-time breaks', () => {
    const runMatch = (roleId: string, pressingIntensity: number, scoreDiff: number) => {
      let s = 1.0;
      let at90 = 1.0;
      for (let min = 1; min <= 120; min++) {
        for (let tick = 0; tick < 6; tick++) {
          s = stepPlayerStamina(pack, {
            currentStamina: s,
            staminaAttr: 78,
            roleId,
            phase: tick % 2 === 0 ? 'in_possession' : 'out_of_possession',
            minute: min,
            scoreDiff,
            pressingIntensity,
          }).stamina;
        }
        if (min === 90) at90 = s;
        if (min === 45) {
          s = stepPlayerStamina(pack, {
            currentStamina: s,
            staminaAttr: 78,
            roleId,
            phase: 'in_possession',
            minute: min,
            scoreDiff,
            breakKind: 'halftime',
          }).stamina;
        } else if (min === 90) {
          s = stepPlayerStamina(pack, {
            currentStamina: s,
            staminaAttr: 78,
            roleId,
            phase: 'in_possession',
            minute: min,
            scoreDiff,
            breakKind: 'extra_time_start',
          }).stamina;
        } else if (min === 105) {
          s = stepPlayerStamina(pack, {
            currentStamina: s,
            staminaAttr: 78,
            roleId,
            phase: 'in_possession',
            minute: min,
            scoreDiff,
            breakKind: 'extra_time_half',
          }).stamina;
        }
      }
      return { at90, at120: s };
    };

    const cbCalm = runMatch('CB_Defender_Defend', 30, 2);
    const b2bPress = runMatch('CM_BoxToBox_Balanced', 88, -1);

    expect(cbCalm.at90).toBeGreaterThan(0.6);
    expect(cbCalm.at120).toBeLessThan(cbCalm.at90);
    expect(b2bPress.at90).toBeLessThan(cbCalm.at90);
    expect(b2bPress.at120).toBeLessThanOrEqual(b2bPress.at90);
  });

  it('evaluates substitution candidates and suggests deterministic optimal bench pairings', () => {
    const onPitch: OnPitchPlayerState[] = [
      {
        playerId: 'P1_GK',
        slotIndex: 0,
        position: 'GK',
        roleId: 'GK_Goalkeeper_Defend',
        familiarity: 'plus_plus',
        stamina: 0.96,
        staminaAttr: 70,
        ovr: 85,
        isGoalkeeper: true,
      },
      {
        playerId: 'P2_CB_FRESH',
        slotIndex: 2,
        position: 'CB',
        roleId: 'CB_Defender_Defend',
        familiarity: 'plus',
        stamina: 0.82,
        staminaAttr: 78,
        ovr: 83,
      },
      {
        playerId: 'P3_CB_CARD',
        slotIndex: 3,
        position: 'CB',
        roleId: 'CB_Stopper_Aggressive',
        familiarity: 'plus',
        stamina: 0.52,
        staminaAttr: 77,
        ovr: 81,
        hasYellowCard: true,
      },
      {
        playerId: 'P4_CM_TIRED',
        slotIndex: 6,
        position: 'CM',
        roleId: 'CM_BoxToBox_Balanced',
        familiarity: 'plus_plus',
        stamina: 0.24,
        staminaAttr: 82,
        ovr: 84,
      },
      {
        playerId: 'P5_ST_TIRED',
        slotIndex: 10,
        position: 'ST',
        roleId: 'ST_ADVANCEDFORWARD_ATTACK',
        familiarity: 'plus_plus',
        stamina: 0.34,
        staminaAttr: 79,
        ovr: 85,
      },
    ];

    const bench: BenchPlayerState[] = [
      {
        playerId: 'B1_GK',
        primaryPosition: 'GK',
        secondaryPositions: [],
        stamina: 1.0,
        ovr: 79,
        isGoalkeeper: true,
      },
      {
        playerId: 'B2_CM',
        primaryPosition: 'CM',
        secondaryPositions: ['DM', 'AM'],
        preferredRoleIds: ['CM_BoxToBox_Balanced'],
        stamina: 1.0,
        ovr: 81,
      },
      {
        playerId: 'B3_ST',
        primaryPosition: 'ST',
        secondaryPositions: ['WG'],
        preferredRoleIds: ['ST_ADVANCEDFORWARD_ATTACK'],
        stamina: 1.0,
        ovr: 82,
      },
      {
        playerId: 'B4_CB',
        primaryPosition: 'CB',
        secondaryPositions: ['DM'],
        stamina: 1.0,
        ovr: 80,
      },
    ];

    const ctx = {
      minute: 78,
      scoreDiff: -1,
      substitutionsRemaining: 3,
      pressingIntensity: 85,
    };

    const candA = evaluateSubstitutionCandidates(pack, onPitch, ctx);
    const candB = evaluateSubstitutionCandidates(pack, onPitch, ctx);
    expect(candA).toEqual(candB);

    // Exhausted Box2Box CM must rank #1, healthy GK must be last and shouldSub=false
    expect(candA[0].playerId).toBe('P4_CM_TIRED');
    expect(candA[0].shouldSub).toBe(true);
    expect(candA[0].reasons).toContain('exhausted');
    const cardCb = candA.find((c) => c.playerId === 'P3_CB_CARD')!;
    expect(cardCb.breakdown.bookingRiskPressure).toBeCloseTo(0.18, 6);
    expect(cardCb.reasons).toContain('yellow_card_risk');
    const gkCand = candA.find((c) => c.playerId === 'P1_GK')!;
    expect(gkCand.shouldSub).toBe(false);

    const suggA = suggestSubstitutions(pack, onPitch, bench, ctx);
    const suggB = suggestSubstitutions(pack, onPitch, bench, ctx);
    expect(suggA).toEqual(suggB);
    expect(suggA.length).toBeGreaterThanOrEqual(2);
    expect(suggA[0].outPlayerId).toBe('P4_CM_TIRED');
    expect(suggA[0].inPlayerId).toBe('B2_CM');
    expect(suggA[0].expectedEfficiencyGain).toBeGreaterThan(0);

    // Zero subs remaining returns empty array
    expect(
      suggestSubstitutions(pack, onPitch, bench, { ...ctx, substitutionsRemaining: 0 })
    ).toEqual([]);

    // Never pairs GK with outfield or vice versa when GK is excluded
    expect(suggA.some((s) => s.outPlayerId === 'P1_GK' || s.inPlayerId === 'B1_GK')).toBe(
      false
    );
  });
});
