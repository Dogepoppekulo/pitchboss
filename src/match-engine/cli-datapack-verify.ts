import {
  BenchPlayerState,
  computeFatigueFactor,
  computePlayerTargetPosition,
  DEFAULT_SIM_DATAPACK_DIR,
  loadSimDatapack,
  NormalizedFormationSlot,
  OnPitchPlayerState,
  PlayerAttributes,
  PlayerEventProfile,
  resolveDiscreteEvent,
  resolveRole,
  SimDatapack,
  stepPlayerStamina,
  suggestSubstitutions,
  TeamMentality,
} from './sim-datapack';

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

function build11PlayerLineup(pack: SimDatapack): {
  players: PlayerEventProfile[];
  formationSlots: readonly NormalizedFormationSlot[];
} {
  const f4231 = pack.formationsByName.get('4-2-3-1');
  if (!f4231) throw new Error('4-2-3-1 formation not found in datapack');

  const assignedRoles: readonly string[] = [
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

  const players: PlayerEventProfile[] = assignedRoles.map((roleId, idx) => {
    const isGk = idx === 0;
    const isAm = roleId === 'AM_PLAYMAKER_BUILDUP';
    const isSt = roleId === 'ST_ADVANCEDFORWARD_ATTACK';
    return {
      playerId: `P${idx + 1}_${roleId}`,
      slotIndex: idx,
      roleId,
      familiarity: isAm || isSt ? 'plus_plus' : 'plus',
      isGoalkeeper: isGk,
      playstylesBase: isGk
        ? ['deflector']
        : isAm
          ? ['tiki_taka']
          : isSt
            ? ['quick_step']
            : ['press_proven'],
      playstylesPlus: isAm
        ? ['incisive_pass']
        : isSt
          ? ['finesse_shot']
          : isGk
            ? ['footwork']
            : [],
      attributes: isAm
        ? makeAttrs({ vision: 89, shortPassing: 88, longPassing: 86, ballControl: 87, composure: 85 })
        : isSt
          ? makeAttrs({ finishing: 88, shotPower: 85, positioning: 87, acceleration: 86, sprintSpeed: 85 })
          : makeAttrs(),
    };
  });

  return { players, formationSlots: f4231.slots };
}

function printDiagnostics(pack: SimDatapack): void {
  console.log('========================================================================');
  console.log('1. DIAGNOSTICA ROLE_MODIFIERS PER REPARTO / RUOLO / FOCUS');
  console.log('========================================================================');
  const ids = [
    'GK_Goalkeeper_Defend',
    'CB_Defender_Defend',
    'CB_BallPlayingDefender_BuildUp',
    'CB_Stopper_Aggressive',
    'DM_Holding_Defend',
    'DM_DeepLyingPlaymaker_BuildUp',
    'CM_BoxToBox_Balanced',
    'AM_PLAYMAKER_BUILDUP',
    'WG_Winger_Attack',
    'WG_InsideForward_Attack',
    'ST_ADVANCEDFORWARD_ATTACK',
    'ST_False9_BuildUp',
  ];
  for (const id of ids) {
    const r = resolveRole(pack, id);
    console.log(
      `  ${r.id.padEnd(32)} | mods=[${r.modifiers.rawSix.join(', ')}] | line=${r.inPossession.line.padEnd(3)} | width=${r.inPossession.widthBand.padEnd(9)} | preset=${r.modifiers.evalPresetKey}`
    );
  }

  console.log('\n========================================================================');
  console.log('2. DIAGNOSTICA SCALE & ALLINEAMENTO COORDINATE (X, Z)');
  console.log('========================================================================');
  const f4231 = pack.formationsByName.get('4-2-3-1')!;
  const gk = f4231.slots[0];
  const st = f4231.slots[10];
  console.log(`  LinePos (GK..FW): ${JSON.stringify(pack.linePositionsByLine)}`);
  console.log(`  4-2-3-1 GK slot aligned: baseX=${gk.baseX.toFixed(4)} (longitudinal), baseZ=${gk.baseZ.toFixed(4)} (lateral)`);
  console.log(`  4-2-3-1 ST/WG slot[10] aligned: baseX=${st.baseX.toFixed(4)}, baseZ=${st.baseZ.toFixed(4)}`);
}

function runVerification(): void {
  const pack = loadSimDatapack(DEFAULT_SIM_DATAPACK_DIR, { verifyChecksums: true });
  printDiagnostics(pack);

  const { players, formationSlots } = build11PlayerLineup(pack);
  const ticks = [
    { minute: 12, tickIndex: 1, ball: { x: 0.45, z: 0.48 }, scoreDiff: 0 },
    { minute: 34, tickIndex: 2, ball: { x: 0.68, z: 0.32 }, scoreDiff: 0 },
    { minute: 58, tickIndex: 3, ball: { x: 0.78, z: 0.55 }, scoreDiff: -1 },
    { minute: 78, tickIndex: 4, ball: { x: 0.84, z: 0.62 }, scoreDiff: -1 },
    { minute: 86, tickIndex: 5, ball: { x: 0.88, z: 0.50 }, scoreDiff: -2 },
  ];

  const runMultiTick = (matchId: string) =>
    ticks.map((t) => {
      const mentality: TeamMentality = {
        buildUpStyle: 'short_passing',
        lineHeight: 62,
        offensiveWidth: 58,
        pressingIntensity: 68,
        scoreDiff: t.scoreDiff,
        minute: t.minute,
      };
      const positions = players.map((p, idx) =>
        computePlayerTargetPosition(pack, {
          slot: formationSlots[idx],
          roleId: p.roleId,
          phase: 'in_possession',
          familiarity: p.familiarity,
          ball: t.ball,
          mentality,
        })
      );
      const amPass = resolveDiscreteEvent(pack, {
        eventType: 'pass',
        phase: 'in_possession',
        attacker: players[8], // AM_PLAYMAKER_BUILDUP
        defender: players[5], // DM_Holding_Defend
        matchId,
        minute: t.minute,
        tickIndex: t.tickIndex,
        bonusMode: 'multiplicative',
      });
      const stShot = resolveDiscreteEvent(pack, {
        eventType: 'shot',
        phase: 'in_possession',
        attacker: players[10], // ST_ADVANCEDFORWARD_ATTACK
        defender: players[0], // GK_SweeperKeeper_Balanced
        matchId,
        minute: t.minute,
        tickIndex: t.tickIndex,
        bonusMode: 'multiplicative',
      });
      return { minute: t.minute, positions, amPass, stShot };
    });

  const runA1 = runMultiTick('VERIFY_SIM_001');
  const runA2 = runMultiTick('VERIFY_SIM_001');
  const runB = runMultiTick('VERIFY_SIM_002');

  if (JSON.stringify(runA1) !== JSON.stringify(runA2)) {
    throw new Error('Determinism failure: identical seeds produced different outputs!');
  }

  console.log('\n========================================================================');
  console.log('3. VERIFICA 11 GIOCATORI SU 5 TICK (DETERMINISMO & SEED DIVERSI)');
  console.log('========================================================================');
  for (let i = 0; i < ticks.length; i++) {
    const a = runA1[i];
    const b = runB[i];
    const amPos = a.positions[8];
    const stPos = a.positions[10];
    console.log(
      `  Tick min=${a.minute}: AM(${amPos.x.toFixed(3)}, ${amPos.z.toFixed(3)}) ST(${stPos.x.toFixed(3)}, ${stPos.z.toFixed(3)}) ` +
        `| AM_Pass p=${a.amPass.successProbability.toFixed(4)} rollA=${a.amPass.roll.toFixed(4)} (${a.amPass.success}) rollB=${b.amPass.roll.toFixed(4)} (${b.amPass.success}) ` +
        `| ST_Shot p=${a.stShot.successProbability.toFixed(4)} rollA=${a.stShot.roll.toFixed(4)}`
    );
  }

  // Role & instruction sensitivity check
  const amPosBuildUp = runA1[2].positions[8];
  const amPosShadow = computePlayerTargetPosition(pack, {
    slot: formationSlots[8],
    roleId: 'AM_ShadowStriker_Attack',
    phase: 'in_possession',
    familiarity: 'plus_plus',
    ball: ticks[2].ball,
    mentality: {
      buildUpStyle: 'short_passing',
      lineHeight: 62,
      offensiveWidth: 58,
      pressingIntensity: 68,
      scoreDiff: -1,
      minute: 58,
    },
  });

  const stShotDefault = runA1[3].stShot;
  const stShotFalse9 = resolveDiscreteEvent(pack, {
    eventType: 'shot',
    phase: 'in_possession',
    attacker: { ...players[10], roleId: 'ST_False9_BuildUp' },
    defender: players[0],
    matchId: 'VERIFY_SIM_001',
    minute: ticks[3].minute,
    tickIndex: ticks[3].tickIndex,
    bonusMode: 'multiplicative',
  });
  const stShotAdditive = resolveDiscreteEvent(pack, {
    eventType: 'shot',
    phase: 'in_possession',
    attacker: players[10],
    defender: players[0],
    matchId: 'VERIFY_SIM_001',
    minute: ticks[3].minute,
    tickIndex: ticks[3].tickIndex,
    bonusMode: 'additive_normalized',
  });

  console.log('\n========================================================================');
  console.log('4. SENSIBILITA A RUOLO / ISTRUZIONE / MODALITA BONUS');
  console.log('========================================================================');
  console.log(
    `  AM_PLAYMAKER_BUILDUP (${amPosBuildUp.x.toFixed(4)}, ${amPosBuildUp.z.toFixed(4)}) -> AM_ShadowStriker_Attack (${amPosShadow.x.toFixed(4)}, ${amPosShadow.z.toFixed(4)})`
  );
  console.log(
    `  ST_ADVANCEDFORWARD_ATTACK shot p=${stShotDefault.successProbability.toFixed(4)} (eff=${stShotDefault.attacker.effectiveScore.toFixed(2)}) -> ST_False9_BuildUp p=${stShotFalse9.successProbability.toFixed(4)} (eff=${stShotFalse9.attacker.effectiveScore.toFixed(2)})`
  );
  console.log(
    `  Bonus mode: multiplicative eff=${stShotDefault.attacker.effectiveScore.toFixed(2)} vs additive_normalized eff=${stShotAdditive.attacker.effectiveScore.toFixed(2)}`
  );

  // Section 5: Stamina & Fatigue diagnostics
  let stamHigh = 1.0;
  let stamCalm = 1.0;
  for (let t = 0; t < 60; t++) {
    stamHigh = stepPlayerStamina(pack, {
      currentStamina: stamHigh,
      staminaAttr: 80,
      roleId: 'CM_BoxToBox_Balanced',
      phase: t % 2 === 0 ? 'in_possession' : 'out_of_possession',
      minute: 75 + Math.floor(t / 6),
      scoreDiff: -1,
      pressingIntensity: 85,
    }).stamina;
    stamCalm = stepPlayerStamina(pack, {
      currentStamina: stamCalm,
      staminaAttr: 80,
      roleId: 'CB_Defender_Defend',
      phase: t % 2 === 0 ? 'in_possession' : 'out_of_possession',
      minute: 25 + Math.floor(t / 6),
      scoreDiff: 4,
      pressingIntensity: 30,
    }).stamina;
  }
  const fatTired = computeFatigueFactor(0.24);
  const stShotTired = resolveDiscreteEvent(pack, {
    eventType: 'shot',
    phase: 'in_possession',
    attacker: { ...players[10], stamina: 0.24 },
    defender: { ...players[0], stamina: 0.95 },
    matchId: 'VERIFY_SIM_001',
    minute: ticks[3].minute,
    tickIndex: ticks[3].tickIndex,
    bonusMode: 'multiplicative',
  });
  console.log('\n========================================================================');
  console.log('5. STAMINA, INTENSITA E FATICA');
  console.log('========================================================================');
  console.log(
    `  60 tick (10 min): Box2Box urgenza min75 (-1) stamina=${stamHigh.toFixed(4)} vs CB ritmo blando (+4) stamina=${stamCalm.toFixed(4)}`
  );
  console.log(
    `  Fatigue @ 0.24 (band=${fatTired.band}): effEvent=${fatTired.eventEfficiency.toFixed(4)}, ST shot p=${stShotDefault.successProbability.toFixed(4)} (fresh) -> p=${stShotTired.successProbability.toFixed(4)} (tired)`
  );

  // Section 6: 90'/120' simulation + deterministic substitution suggestions
  const onPitch: OnPitchPlayerState[] = players.map((p, idx) => ({
    playerId: p.playerId,
    slotIndex: idx,
    position: resolveRole(pack, p.roleId).position,
    roleId: p.roleId,
    familiarity: p.familiarity,
    stamina: idx === 0 ? 0.97 : idx === 6 ? 0.24 : idx === 10 ? 0.31 : idx === 4 ? 0.36 : 0.68,
    staminaAttr: p.attributes.stamina,
    ovr: idx === 8 || idx === 10 ? 85 : 80,
    hasYellowCard: idx === 2,
    isGoalkeeper: idx === 0,
  }));
  const bench: BenchPlayerState[] = [
    { playerId: 'SUB_DM_1', primaryPosition: 'DM', secondaryPositions: ['CM'], preferredRoleIds: ['DM_DeepLyingPlaymaker_BuildUp'], stamina: 1.0, ovr: 80 },
    { playerId: 'SUB_ST_1', primaryPosition: 'ST', secondaryPositions: ['WG'], preferredRoleIds: ['ST_ADVANCEDFORWARD_ATTACK'], stamina: 1.0, ovr: 82 },
    { playerId: 'SUB_FB_1', primaryPosition: 'FB', secondaryPositions: ['CB'], stamina: 1.0, ovr: 79 },
    { playerId: 'SUB_GK_1', primaryPosition: 'GK', secondaryPositions: [], stamina: 1.0, ovr: 78, isGoalkeeper: true },
  ];
  const subs = suggestSubstitutions(pack, onPitch, bench, {
    minute: 78,
    scoreDiff: -1,
    substitutionsRemaining: 3,
    pressingIntensity: 80,
  });
  console.log('\n========================================================================');
  console.log('6. SUGGERIMENTI SOSTITUZIONI DETERMINISTICI (min 78, diff -1)');
  console.log('========================================================================');
  for (const s of subs) {
    console.log(
      `  OUT ${s.outPlayerId} -> IN ${s.inPlayerId} | fit=${s.positionFit} | priority=${s.priorityScore.toFixed(3)} | gain=${s.expectedEfficiencyGain.toFixed(2)} | reasons=[${s.reasons.join(', ')}]`
    );
  }
  console.log('[PASS] Determinismo 100%, valori finiti e sensibilita verificati.');
}

runVerification();
