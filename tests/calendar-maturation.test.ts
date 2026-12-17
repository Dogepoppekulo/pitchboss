import { describe, expect, it } from 'vitest';
import {
  CalendarMaturationState,
  ScoutAssignmentState,
  TransferNegotiationThread,
  advanceCalendarWithMaturation,
  stepFitnessAndMedicalTick,
  stepNegotiationsTick,
  stepScoutingTick,
} from '../src/core-domain/calendar-maturation';
import {
  createCalendarRng,
  createInitialCalendarClock,
} from '../src/core-domain/calendar-sim';
import { Player } from '../src/core-domain/types';

function makeTestPlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'p-1',
    firstName: 'Kenan',
    lastName: 'Yildiz',
    age: 21,
    nationality: 'Turkey',
    heightCm: 185,
    weightKg: 77,
    preferredFoot: 'Right',
    weakFoot: 4,
    skillMoves: 4,
    bodyType: 'Lean',
    accelerate: 'Controlled Explosive',
    baselineOvr: 82,
    dynamicOvrMod: 0,
    potential: 89,
    growthProfile: 'Explosive Start',
    growthProgress: 0.4,
    recentRatings: [7.4, 7.2, 7.6, 7.1, 7.5],
    recentMinutes: [90, 85, 90, 78, 90],
    primaryPosition: 'LW',
    secondaryPositions: ['CAM', 'ST'],
    preferredRoles: [{ role: 'Inside Forward', affinity: '++' }],
    attributes: {
      crossing: 78,
      finishing: 81,
      headingAccuracy: 65,
      shortPassing: 82,
      volleys: 76,
      dribbling: 87,
      curve: 80,
      fkAccuracy: 74,
      longPassing: 75,
      ballControl: 86,
      acceleration: 85,
      sprintSpeed: 84,
      agility: 86,
      reactions: 80,
      balance: 82,
      shotPower: 82,
      jumping: 70,
      stamina: 79,
      strength: 70,
      longShots: 80,
      aggression: 64,
      interceptions: 45,
      positioning: 81,
      vision: 82,
      penalties: 75,
      composure: 81,
      defensiveAwareness: 42,
      standingTackle: 44,
      slidingTackle: 40,
      gkDiving: 10,
      gkHandling: 10,
      gkKicking: 10,
      gkPositioning: 10,
      gkReflexes: 10,
    },
    igs: 2050,
    playStyles: [],
    personality: 'Professional',
    temper: 'Calm',
    morale: 80,
    fitness: 72,
    sharpness: 80,
    injuredWeeks: 0,
    injuredDays: 0,
    yellowCardsSeason: 0,
    suspendedMatches: 0,
    clubId: 'club-user',
    wageWeekly: 65_000,
    contractYearsLeft: 4,
    releaseClause: null,
    squadRolePromised: 'Important',
    xtv: 42_000_000,
    seasonStats: {
      appearances: 10,
      minutes: 850,
      goals: 5,
      assists: 4,
      cleanSheets: 0,
      yellowCards: 1,
      redCards: 0,
      ratingSum: 74,
      avgRating: 7.4,
    },
    ...overrides,
  } as Player;
}

describe('FC 27 Calendar Maturation (Step 2)', () => {
  it('progresses multi-stage negotiations (interest -> permission -> offer -> signed), rival hijack, deadline urgency & expiry', () => {
    const baseThread: TransferNegotiationThread = {
      id: 'neg-1',
      playerId: 'p-target',
      playerName: 'N. Williams',
      counterpartyClubId: 'club-bilbao',
      counterpartyClubName: 'Athletic Club',
      direction: 'BUY',
      stage: 'INITIAL_INTEREST',
      askingPrice: 40_000_000,
      currentOffer: 44_000_000,
      deadlineDate: '2026-08-25',
      ticksInStage: 0,
      stageDurationTicks: 1,
      hijackChance: 0,
      patience: 100,
    };

    let clock = createInitialCalendarClock(1, '2026-08-10');
    const rng = createCalendarRng(101);

    // 1. INITIAL_INTEREST -> CLUB_PERMISSION
    clock = { ...clock, currentDate: '2026-08-11', stepCounter: 1 };
    let res = stepNegotiationsTick([baseThread], clock, rng, false);
    expect(res.negotiations[0].stage).toBe('CLUB_PERMISSION');
    expect(res.events[0]?.type).toBe('TRANSFER_NEGOTIATION_STAGE');

    // 2. CLUB_PERMISSION -> OFFER_COUNTEROFFER
    clock = { ...clock, currentDate: '2026-08-12', stepCounter: 2 };
    res = stepNegotiationsTick(res.negotiations, clock, rng, false);
    expect(res.negotiations[0].stage).toBe('OFFER_COUNTEROFFER');
    expect(res.negotiations[0].counterOffer).toBeGreaterThan(0);

    // 3. OFFER_COUNTEROFFER -> SIGNED (currentOffer >= 96% counterOffer)
    clock = { ...clock, currentDate: '2026-08-13', stepCounter: 3 };
    res = stepNegotiationsTick(res.negotiations, clock, rng, false);
    expect(res.negotiations[0].stage).toBe('SIGNED');
    expect(res.events[0]?.metadata?.outcome).toBe('SIGNED');

    // 4. Rival hijack preemption
    const hijackThread: TransferNegotiationThread = {
      ...baseThread,
      id: 'neg-hijack',
      stage: 'OFFER_COUNTEROFFER',
      hijackChance: 0.45,
      currentOffer: 38_000_000,
    };
    let sawHijack = false;
    for (let s = 1; s <= 25; s++) {
      const hRes = stepNegotiationsTick([hijackThread], clock, createCalendarRng(s * 77), false);
      if (hRes.negotiations[0].stage === 'RIVAL_HIJACK') {
        sawHijack = true;
        expect(hRes.events[0]?.type).toBe('RIVAL_CLUB_HIJACK');
        expect(hRes.events[0]?.requiresStop).toBe(true);
        expect(hRes.negotiations[0].rivalOffer).toBeGreaterThan(hijackThread.askingPrice);
        break;
      }
    }
    expect(sawHijack).toBe(true);

    // 5. Deadline Day urgency & expiry
    const dlClock = {
      season: 1,
      currentDate: '2026-09-01',
      currentHour: 21,
      isDeadlineDayActive: true,
      deadlineHoursRemaining: 2,
      stepCounter: 5,
    };
    const dlRes = stepNegotiationsTick(
      [{ ...baseThread, id: 'neg-dl', stage: 'OFFER_COUNTEROFFER', deadlineDate: '2026-09-01' }],
      dlClock,
      rng,
      true
    );
    expect(dlRes.negotiations[0].stage).toBe('DEADLINE_URGENCY');
    expect(dlRes.events[0]?.requiresStop).toBe(true);

    const expRes = stepNegotiationsTick(
      [{ ...baseThread, id: 'neg-exp', deadlineDate: '2026-08-12' }],
      { ...clock, currentDate: '2026-08-13' },
      rng,
      false
    );
    expect(expRes.negotiations[0].stage).toBe('COLLAPSED');
    expect(expRes.negotiations[0].collapseReason).toBe('EXPIRED');
  });

  it('unlocks 4 progressive scouting stages with judgement-scaled precision and budget affordability', () => {
    const lowJudScout: ScoutAssignmentState = {
      id: 'sa-low',
      scoutId: 'sc-1',
      targetPlayerId: 'p-10',
      targetPlayerName: 'K. Thuram',
      trueOvr: 81,
      truePotential: 87,
      trueXtv: 30_000_000,
      trueWageWeekly: 55_000,
      tacticalFitBase: 86,
      archetypeLabel: 'Box-to-Box Engine',
      willingnessBase: 82,
      scoutExperience: 4,
      scoutJudgement: 1,
      progress: 0,
      unlockedStage: 0,
    };
    const highJudScout: ScoutAssignmentState = {
      ...lowJudScout,
      id: 'sa-high',
      scoutJudgement: 5,
    };

    let clock = createInitialCalendarClock(1, '2026-08-01');
    let stateA = [lowJudScout];
    let stateB = [highJudScout];
    const allEvents = [];

    for (let day = 1; day <= 4; day++) {
      clock = { ...clock, currentDate: `2026-08-0${day + 1}`, stepCounter: day };
      const resA = stepScoutingTick(stateA, 50_000_000, clock, createCalendarRng(500 + day), false);
      const resB = stepScoutingTick(stateB, 50_000_000, clock, createCalendarRng(500 + day), false);
      stateA = resA.scoutAssignments;
      stateB = resB.scoutAssignments;
      allEvents.push(...resA.events);
    }

    expect(stateA[0].unlockedStage).toBe(4);
    expect(stateA[0].progress).toBe(100);
    expect(stateA[0].tacticalFit?.roleSuitability).toBeDefined();
    expect(stateA[0].economicFeasibility?.affordability).toBe('AFFORDABLE');
    expect(stateA[0].playerAvailability?.status).toBe('EAGER');
    expect(allEvents.filter((e) => e.type === 'SCOUT_REPORT_STAGE')).toHaveLength(4);

    // Higher judgement scout yields tighter potential interval
    const rangeLow =
      (stateA[0].potentialArchetype?.potentialMax ?? 0) -
      (stateA[0].potentialArchetype?.potentialMin ?? 0);
    const rangeHigh =
      (stateB[0].potentialArchetype?.potentialMax ?? 0) -
      (stateB[0].potentialArchetype?.potentialMin ?? 0);
    expect(rangeHigh).toBeLessThan(rangeLow);
  });

  it('recovers daily Match Fitness and updates dynamicOvrMod while keeping baselineOvr strictly immutable', () => {
    const tired = makeTestPlayer({ id: 'p-fit', baselineOvr: 84, fitness: 56, sharpness: 75 });
    const clock = createInitialCalendarClock(1, '2026-08-12');

    const restRes = stepFitnessAndMedicalTick(
      { [tired.id]: tired },
      {},
      'REST',
      clock,
      createCalendarRng(99)
    );
    const intenseRes = stepFitnessAndMedicalTick(
      { [tired.id]: tired },
      {},
      'INTENSE',
      clock,
      createCalendarRng(99)
    );

    expect(restRes.players[tired.id].fitness).toBeGreaterThan(
      intenseRes.players[tired.id].fitness
    );
    expect(restRes.players[tired.id].baselineOvr).toBe(84);
    expect(intenseRes.players[tired.id].baselineOvr).toBe(84);
    expect(Number.isFinite(restRes.players[tired.id].dynamicOvrMod)).toBe(true);
    // Input player unchanged
    expect(tired.fitness).toBe(56);
  });

  it('tracks injury countdown to INJURY_RECOVERED and triggers RELAPSE_RISK / relapse on early return', () => {
    const recovering = makeTestPlayer({
      id: 'p-inj1',
      injuredDays: 1,
      injuredWeeks: 1,
      injuryType: 'Ankle Sprain',
      injuryCategory: 'Traumatic',
      fitness: 70,
    });
    const clock = createInitialCalendarClock(1, '2026-08-14');

    const recRes = stepFitnessAndMedicalTick(
      { [recovering.id]: recovering },
      {},
      'NORMAL',
      clock,
      createCalendarRng(12)
    );
    expect(recRes.players[recovering.id].injuredDays).toBe(0);
    expect(recRes.players[recovering.id].injuredWeeks).toBe(0);
    expect(recRes.events.some((e) => e.type === 'INJURY_RECOVERED')).toBe(true);

    // Early return requested -> guaranteed RELAPSE_RISK + deterministic relapse across seeds
    const rushed = makeTestPlayer({
      id: 'p-rush',
      injuredDays: 10,
      injuredWeeks: 2,
      injuryType: 'Hamstring Strain',
      injuryCategory: 'Muscular',
      fitness: 58,
    });

    let sawRelapse = false;
    for (let s = 1; s <= 30; s++) {
      const rRes = stepFitnessAndMedicalTick(
        { [rushed.id]: rushed },
        { [rushed.id]: { earlyReturnRequested: true } },
        'NORMAL',
        clock,
        createCalendarRng(s * 19)
      );
      expect(rRes.events.some((e) => e.type === 'RELAPSE_RISK')).toBe(true);
      const injEv = rRes.events.find((e) => e.type === 'INJURY_OCCURRED');
      if (injEv) {
        sawRelapse = true;
        expect(injEv.metadata?.isRelapse).toBe(true);
        expect(rRes.players[rushed.id].injuredDays).toBeGreaterThan(10);
        break;
      }
    }
    expect(sawRelapse).toBe(true);
  });

  it('integrates cleanly with advanceCalendarWithMaturation with 100% seed determinism and zero NaN', () => {
    const clock = createInitialCalendarClock(1, '2026-08-10');
    const domainState: CalendarMaturationState = {
      players: { 'p-1': makeTestPlayer({ id: 'p-1', fitness: 66 }) },
      negotiations: [
        {
          id: 'neg-int',
          playerId: 'p-ext',
          playerName: 'K. Adeyemi',
          counterpartyClubId: 'club-bvb',
          counterpartyClubName: 'Dortmund',
          direction: 'BUY',
          stage: 'INITIAL_INTEREST',
          askingPrice: 35_000_000,
          currentOffer: 36_000_000,
          deadlineDate: '2026-08-25',
          ticksInStage: 0,
          stageDurationTicks: 1,
          hijackChance: 0,
          patience: 100,
        },
      ],
      scoutAssignments: [
        {
          id: 'sc-int',
          scoutId: 's-1',
          targetPlayerId: 'p-ext',
          targetPlayerName: 'K. Adeyemi',
          trueOvr: 80,
          truePotential: 86,
          trueXtv: 35_000_000,
          trueWageWeekly: 60_000,
          tacticalFitBase: 84,
          archetypeLabel: 'Rapid Winger',
          willingnessBase: 76,
          scoutExperience: 5,
          scoutJudgement: 4,
          progress: 0,
          unlockedStage: 0,
        },
      ],
      medicalTracking: {},
      clubBudget: 80_000_000,
      recoveryMode: 'NORMAL',
      unexpectedEventDailyChance: 1.0, // force unexpected club event on day 1
    };

    const runA = advanceCalendarWithMaturation({
      baseSeed: 2027,
      clock,
      mode: 'TO_NEXT_MATCH',
      userMatches: [{ fixtureId: 'fix-aug20', date: '2026-08-20', opponentName: 'Roma' }],
      domainState,
    });
    const runB = advanceCalendarWithMaturation({
      baseSeed: 2027,
      clock,
      mode: 'TO_NEXT_MATCH',
      userMatches: [{ fixtureId: 'fix-aug20', date: '2026-08-20', opponentName: 'Roma' }],
      domainState,
    });

    expect(runA).toEqual(runB);
    expect(['UNEXPECTED_CLUB_EVENT', 'BOARD_OBJECTIVE_ALERT']).toContain(runA.stopReason);
    expect(runA.daysAdvanced).toBe(1);
    expect(runA.domainState.players['p-1'].fitness).toBe(71);
    expect(runA.domainState.players['p-1'].baselineOvr).toBe(82);
    expect(runA.domainState.negotiations[0].stage).toBe('CLUB_PERMISSION');
    expect(runA.domainState.scoutAssignments[0].unlockedStage).toBe(1);
    expect(Number.isNaN(runA.domainState.players['p-1'].dynamicOvrMod)).toBe(false);
    // Input state remains unmutated
    expect(domainState.players['p-1'].fitness).toBe(66);
  });
});
