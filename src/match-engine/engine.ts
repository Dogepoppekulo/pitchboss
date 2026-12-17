import {
  SmartTacticModifiers,
  ZERO_DEPT_BONUS,
  computeCoachTacticalEffects,
  isTeamPressEffectiveInZone,
  positionGroupToDepartment,
  resolveSmartTacticModifiers,
} from '../core-domain/coaching-staff';
import { getPlayStyleMultiplier } from '../core-domain/playstyles';
import {
  getDatapackFormationPositionBonus,
  getDatapackMatchIntensity,
  getDatapackRoleProfile,
} from '../core-domain/datapack-runtime';
import { getEffectivePlayerOvrInSlot } from '../core-domain/tactics';
import { getAcwrInjuryMultiplier } from '../core-domain/training-workload';
import {
  Club,
  CoachDepartment,
  InjuryCategory,
  MatchEvent,
  MatchPlayState,
  MatchPlayerPerformance,
  MatchStats,
  MatchSummary,
  MatchZone,
  Mentality,
  Player,
  PressingStyle,
  QuickTacticId,
  Referee,
  SmartTacticShift,
  TeamTactics,
  WeatherCondition,
  getPositionGroup,
} from '../core-domain/types';
import { SeededRng, createRng } from './prng';

export interface MatchSimulationInput {
  fixtureId: string;
  seed: number;
  homeClub: Club;
  awayClub: Club;
  homePlayers: Player[];
  awayPlayers: Player[];
  referee: Referee;
  weather: WeatherCondition;
  isKnockout?: boolean;
  isRivalMatch?: boolean;
  userSide?: 'home' | 'away' | null;
}

interface ActiveSlotState {
  slotIndex: number;
  player: Player;
  effectiveOvr: number;
  role: string;
  focus: string;
  effort: 'Defensive' | 'Balanced' | 'Offensive';
  posGroup: 'GK' | 'DEF' | 'MID' | 'FWD';
  entryMinute: number;
  fitness: number;
  goals: number;
  assists: number;
  saves: number;
  missedBigChances: number;
  tacklesWon: number;
  yellowCards: number;
  redCarded: boolean;
  injuredWeeks: number;
  injuryType?: string;
  injuryCategory?: InjuryCategory;
  datapackMod?: number;
  staminaCostFactor?: number;
}

interface TeamRuntime {
  club: Club;
  tactics: TeamTactics;
  starters: ActiveSlotState[];
  bench: Player[];
  subsMade: number;
  urgencyTriggered: boolean;
  possessionTicks: number;
  deptBonus: Record<CoachDepartment, number>;
  smartMods: SmartTacticModifiers;
}

export interface LiveMatchSnapshot {
  minute: number;
  finished: boolean;
  isHalfTime: boolean;
  userAutoSubs: boolean;
  homeScore: number;
  awayScore: number;
  ballX: number;
  ballY: number;
  currentZone: MatchZone;
  playState: MatchPlayState;
  possessionClubId: string;
  stats: MatchStats;
  events: MatchEvent[];
  homeLineup: {
    playerId: string;
    name: string;
    pos: string;
    fitness: number;
    goals: number;
    assists: number;
    yellowCards: number;
    redCarded: boolean;
    injured: boolean;
  }[];
  awayLineup: {
    playerId: string;
    name: string;
    pos: string;
    fitness: number;
    goals: number;
    assists: number;
    yellowCards: number;
    redCarded: boolean;
    injured: boolean;
  }[];
  homeBench: {
    id: string;
    name: string;
    pos: string;
    secondaryPositions: string[];
    ovr: number;
    fitness: number;
  }[];
  awayBench: {
    id: string;
    name: string;
    pos: string;
    secondaryPositions: string[];
    ovr: number;
    fitness: number;
  }[];
  homeMentality: Mentality;
  homePressing: PressingStyle;
  awayMentality: Mentality;
  awayPressing: PressingStyle;
  homeSmartShift: SmartTacticShift;
  awaySmartShift: SmartTacticShift;
  homeQuickTactics: QuickTacticId[];
  awayQuickTactics: QuickTacticId[];
  subsRemainingHome: number;
  subsRemainingAway: number;
}

export interface LiveMatchStepper {
  stepMinute: () => LiveMatchSnapshot;
  stepMany: (minutes: number, options?: { stopAtHalfTime?: boolean }) => LiveMatchSnapshot;
  finishAll: () => MatchSummary;
  getSnapshot: () => LiveMatchSnapshot;
  getSummary: () => MatchSummary;
  setUserAutoSubs: (enabled: boolean) => void;
  applyHomeTacticalChange: (mentality: Mentality, pressing: PressingStyle) => void;
  applyAwayTacticalChange: (mentality: Mentality, pressing: PressingStyle) => void;
  applyHomeSmartTactic: (shift: SmartTacticShift) => void;
  applyAwaySmartTactic: (shift: SmartTacticShift) => void;
  toggleHomeQuickTactic: (quickTacticId: QuickTacticId) => void;
  toggleAwayQuickTactic: (quickTacticId: QuickTacticId) => void;
  makeHomeSubstitution: (outgoingPlayerId: string, incomingPlayerId: string) => boolean;
  makeAwaySubstitution: (outgoingPlayerId: string, incomingPlayerId: string) => boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function buildTeamRuntime(club: Club, clubPlayers: Player[]): TeamRuntime {
  const byId = new Map(clubPlayers.map((p) => [p.id, p]));
  const usedIds = new Set<string>();
  const starters: ActiveSlotState[] = [];

  for (const slot of club.tactics.slots) {
    let candidate = slot.playerId ? byId.get(slot.playerId) : undefined;
    if (!candidate || candidate.injuredWeeks > 0 || candidate.suspendedMatches > 0 || usedIds.has(candidate.id)) {
      // Fallback to best available fit player
      candidate = clubPlayers
        .filter((p) => !usedIds.has(p.id) && p.injuredWeeks === 0 && p.suspendedMatches === 0)
        .sort(
          (a, b) =>
            getEffectivePlayerOvrInSlot(b, slot).effectiveOvr -
            getEffectivePlayerOvrInSlot(a, slot).effectiveOvr
        )[0];
    }

    if (candidate) {
      usedIds.add(candidate.id);
      const { effectiveOvr } = getEffectivePlayerOvrInSlot(candidate, slot);
      const roleProf = getDatapackRoleProfile(slot.role, slot.focus);
      const formBonus = getDatapackFormationPositionBonus(
        club.tactics.formationName,
        candidate.primaryPosition
      );
      starters.push({
        slotIndex: slot.slotIndex,
        player: candidate,
        effectiveOvr,
        role: slot.role,
        focus: slot.focus,
        effort: slot.effort ?? 'Balanced',
        posGroup: getPositionGroup(slot.positionLabel),
        entryMinute: 0,
        fitness: candidate.fitness,
        goals: 0,
        assists: 0,
        saves: 0,
        missedBigChances: 0,
        tacklesWon: 0,
        yellowCards: 0,
        redCarded: false,
        injuredWeeks: 0,
        datapackMod: roleProf.roleFactor * formBonus,
        staminaCostFactor: roleProf.staminaCostFactor,
      });
    }
  }

  const orderedBench: Player[] = [];
  for (const id of club.tactics.benchPlayerIds) {
    const p = byId.get(id);
    if (p && !usedIds.has(p.id) && p.injuredWeeks === 0 && p.suspendedMatches === 0) {
      orderedBench.push(p);
      usedIds.add(p.id);
    }
  }
  for (const p of clubPlayers) {
    if (!usedIds.has(p.id) && p.injuredWeeks === 0 && p.suspendedMatches === 0) {
      orderedBench.push(p);
      usedIds.add(p.id);
    }
  }

  const tactics: TeamTactics = {
    ...club.tactics,
    activeQuickTactics: club.tactics.activeQuickTactics?.length
      ? [...club.tactics.activeQuickTactics]
      : [],
  };
  const deptBonus = club.coachingStaff
    ? computeCoachTacticalEffects(club, clubPlayers).deptAttributeBonus
    : ZERO_DEPT_BONUS;

  return {
    club,
    tactics,
    starters,
    bench: orderedBench,
    subsMade: 0,
    urgencyTriggered: false,
    possessionTicks: 1,
    deptBonus,
    smartMods: resolveSmartTacticModifiers(tactics),
  };
}

function getMentalityAttackFactor(m: Mentality): number {
  switch (m) {
    case 'Ultra Defensive':
      return 0.78;
    case 'Defensive':
      return 0.9;
    case 'Balanced':
      return 1.0;
    case 'Attacking':
      return 1.14;
    case 'All-Out Attack':
      return 1.28;
  }
}

function getMentalityDefenseFactor(m: Mentality): number {
  switch (m) {
    case 'Ultra Defensive':
      return 1.18;
    case 'Defensive':
      return 1.09;
    case 'Balanced':
      return 1.0;
    case 'Attacking':
      return 0.91;
    case 'All-Out Attack':
      return 0.79;
  }
}

function getPressingDrain(p: PressingStyle): number {
  switch (p) {
    case 'Low Block':
      return 0.16;
    case 'Balanced':
      return 0.22;
    case 'High Press':
      return 0.3;
    case 'Gegenpress':
      return 0.39;
  }
}

function computeLineStrength(
  team: TeamRuntime,
  group: 'GK' | 'DEF' | 'MID' | 'FWD'
): number {
  const active = team.starters.filter((s) => !s.redCarded && s.posGroup === group);
  if (active.length === 0) {
    const allActive = team.starters.filter((s) => !s.redCarded);
    return allActive.length > 0
      ? allActive.reduce((a, b) => a + b.effectiveOvr, 0) / allActive.length - 8
      : 60;
  }
  const sum = active.reduce((acc, s) => {
    const fatigueFactor = 0.76 + (s.fitness / 100) * 0.24;
    const accelBonus =
      group === 'FWD' && s.player.accelerate === 'Explosive'
        ? 1.015
        : group === 'DEF' && s.player.accelerate === 'Lengthy'
          ? 1.015
          : 1.0;
    // Effort modifier: Offensive lifts FWD/MID attack, Defensive lifts DEF/MID containment
    const effortBonus =
      (group === 'FWD' || group === 'MID') && s.effort === 'Offensive'
        ? 1.035
        : (group === 'DEF' || group === 'MID') && s.effort === 'Defensive'
          ? 1.035
          : (group === 'FWD' && s.effort === 'Defensive') || (group === 'DEF' && s.effort === 'Offensive')
            ? 0.975
            : 1.0;
    return acc + s.effectiveOvr * fatigueFactor * accelBonus * effortBonus * (s.datapackMod ?? 1.0);
  }, 0);
  const approach = team.smartMods.effectiveApproach;
  const lineHeightFactor =
    approach === 'AGGRESSIVE'
      ? group === 'MID'
        ? 1.03
        : group === 'DEF'
          ? 0.975
          : 1.0
      : approach === 'HIGH'
        ? group === 'MID'
          ? 1.015
          : group === 'DEF'
            ? 0.985
            : 1.0
        : approach === 'DEEP'
          ? group === 'DEF'
            ? 1.03
            : group === 'MID'
              ? 0.985
              : 1.0
          : 1.0;
  const coachDeptBonus = team.deptBonus[positionGroupToDepartment(group)] ?? 0;
  const redCardPenalty = Math.max(0, 11 - team.starters.filter((s) => !s.redCarded).length) * 3.5;
  return (sum / active.length + coachDeptBonus) * lineHeightFactor - redCardPenalty;
}

function pickWeightedActor(
  team: TeamRuntime,
  preferredGroups: ('GK' | 'DEF' | 'MID' | 'FWD')[],
  rng: SeededRng
): ActiveSlotState | undefined {
  const pool = team.starters.filter((s) => !s.redCarded && preferredGroups.includes(s.posGroup));
  const fallbackPool = pool.length > 0 ? pool : team.starters.filter((s) => !s.redCarded);
  if (fallbackPool.length === 0) return undefined;

  const weights = fallbackPool.map((s) => {
    let w = Math.max(1, s.effectiveOvr - 45);
    if (s.posGroup === 'FWD') w *= 1.55;
    if (s.role === 'Box Crasher' || s.role === 'Shadow Striker' || s.role === 'Inside Forward') w *= 1.25;
    if (s.role === 'Playmaker' || s.role === 'Deep-Lying Playmaker') w *= 1.15;
    return w;
  });

  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng.nextFloat() * total;
  for (let i = 0; i < fallbackPool.length; i++) {
    r -= weights[i];
    if (r <= 0) return fallbackPool[i];
  }
  return fallbackPool[fallbackPool.length - 1];
}

function computePlayerRating(
  s: ActiveSlotState,
  minutesPlayed: number,
  teamGoalsConceded: number,
  won: boolean
): number {
  let rating = 6.4;
  rating += s.goals * 1.12;
  rating += s.assists * 0.65;
  rating += s.tacklesWon * 0.12;
  rating += s.saves * 0.2;
  rating -= s.missedBigChances * 0.24;
  rating -= s.yellowCards * 0.3;
  if (s.redCarded) rating -= 1.5;

  if (s.posGroup === 'GK' || s.posGroup === 'DEF') {
    if (teamGoalsConceded === 0 && minutesPlayed >= 45) rating += 0.65;
    else rating -= teamGoalsConceded * 0.22;
  }

  if (won && minutesPlayed >= 30) rating += 0.25;
  if (s.effectiveOvr >= 78 && s.goals + s.assists > 0) rating += 0.1;

  // Ensure hat-tricks reliably hit >= 9.2 - 10.0 (fixing FC27's 7.2 hat-trick bug)
  if (s.goals >= 3) rating = Math.max(rating, 9.3);

  return Math.round(clamp(rating, 3.2, 10.0) * 10) / 10;
}

function logisticDuel(attForce: number, defForce: number, kappa = 14): number {
  return 1 / (1 + Math.exp(-(attForce - defForce) / kappa));
}

function advanceMarkovZone(current: MatchZone, success: boolean, roll: number): MatchZone {
  if (success) {
    if (current === 'OwnBox') return 'OwnThird';
    if (current === 'OwnThird') return 'Midfield';
    if (current === 'Midfield') return roll < 0.72 ? 'FinalThird' : 'OppBox';
    if (current === 'FinalThird') return 'OppBox';
    return 'FinalThird';
  }
  if (current === 'OppBox') return 'FinalThird';
  if (current === 'FinalThird') return 'Midfield';
  if (current === 'Midfield') return 'OwnThird';
  return 'OwnThird';
}

function getZoneToX(zone: MatchZone, homeHasBall: boolean, rng: SeededRng): number {
  const baseRange: Record<MatchZone, [number, number]> = {
    OwnBox: [4, 18],
    OwnThird: [18, 38],
    Midfield: [38, 62],
    FinalThird: [64, 84],
    OppBox: [84, 96],
  };
  const [lo, hi] = baseRange[zone];
  const raw = rng.nextInt(lo, hi);
  return homeHasBall ? raw : 100 - raw;
}

export function createLiveMatchStepper(input: MatchSimulationInput): LiveMatchStepper {
  const rng = createRng(input.seed);
  const home = buildTeamRuntime(input.homeClub, input.homePlayers);
  const away = buildTeamRuntime(input.awayClub, input.awayPlayers);
  const aiHome = input.userSide !== 'home';
  const aiAway = input.userSide !== 'away';
  let userAutoSubs = false;

  const weatherPassingPenalty =
    input.weather === 'Clear'
      ? 1.0
      : input.weather === 'Rain'
        ? 0.95
        : input.weather === 'Heavy Rain'
          ? 0.9
          : 0.88;
  const weatherFatigueMult =
    input.weather === 'Heavy Rain' || input.weather === 'Snow' ? 1.16 : 1.0;

  let currentMinute = 0;
  let finished = false;
  let ballX = 50;
  let ballY = 50;
  let currentZone: MatchZone = 'Midfield';
  let playState: MatchPlayState = 'OpenPlay';
  let possessionClubId = home.club.id;

  const stats: MatchStats = {
    homeGoals: 0,
    awayGoals: 0,
    homeXG: 0,
    awayXG: 0,
    homePossession: 50,
    awayPossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homeFouls: 0,
    awayFouls: 0,
    homeCorners: 0,
    awayCorners: 0,
    homeYellowCards: 0,
    awayYellowCards: 0,
    homeRedCards: 0,
    awayRedCards: 0,
  };

  const events: MatchEvent[] = [
    {
      minute: 1,
      type: 'kickoff',
      clubId: home.club.id,
      x: 50,
      y: 50,
      text: `Kick-off at ${home.club.stadiumName}! (${input.weather}).`,
    },
  ];

  const retiredPerformances: MatchPlayerPerformance[] = [];

  const performAutoAiSub = (team: TeamRuntime, minute: number) => {
    if (team.subsMade >= 5 || team.bench.length === 0) return;
    // Check double-yellow dismissal risk first (from minute 62+), then fatigue
    const bookedRisk =
      minute >= 62
        ? team.starters.find((s) => !s.redCarded && s.posGroup !== 'GK' && s.yellowCards === 1)
        : undefined;
    const tired =
      bookedRisk ??
      team.starters
        .filter((s) => !s.redCarded && s.posGroup !== 'GK')
        .sort((a, b) => a.fitness - b.fitness)[0];
    if (!tired || (!bookedRisk && tired.fitness > 67)) return;

    const subCandidateIdx = team.bench.findIndex(
      (b) => getPositionGroup(b.primaryPosition) === tired.posGroup
    );
    const pickIdx = subCandidateIdx >= 0 ? subCandidateIdx : 0;
    const incoming = team.bench.splice(pickIdx, 1)[0];
    if (!incoming) return;

    const oppGoals = team === home ? stats.awayGoals : stats.homeGoals;
    const ownGoals = team === home ? stats.homeGoals : stats.awayGoals;

    retiredPerformances.push({
      playerId: tired.player.id,
      clubId: team.club.id,
      started: tired.entryMinute === 0,
      minutesPlayed: Math.max(1, minute - tired.entryMinute),
      goals: tired.goals,
      assists: tired.assists,
      saves: tired.saves,
      yellowCards: tired.yellowCards,
      redCards: tired.redCarded ? 1 : 0,
      rating: computePlayerRating(tired, minute - tired.entryMinute, oppGoals, ownGoals > oppGoals),
      fitnessEnd: Math.round(tired.fitness),
      injuredWeeks: tired.injuredWeeks,
      injuryType: tired.injuryType,
      injuryCategory: tired.injuryCategory,
    });

    const slot = team.tactics.slots[tired.slotIndex] ?? {
      positionLabel: incoming.primaryPosition,
      role: 'Box-to-Box' as const,
    };
    const { effectiveOvr } = getEffectivePlayerOvrInSlot(incoming, slot);
    const idx = team.starters.indexOf(tired);
    team.starters[idx] = {
      slotIndex: tired.slotIndex,
      player: incoming,
      effectiveOvr,
      role: tired.role,
      focus: tired.focus,
      effort: tired.effort,
      posGroup: tired.posGroup,
      entryMinute: minute,
      fitness: incoming.fitness,
      goals: 0,
      assists: 0,
      saves: 0,
      missedBigChances: 0,
      tacklesWon: 0,
      yellowCards: 0,
      redCarded: false,
      injuredWeeks: 0,
    };
    team.subsMade += 1;

    events.push({
      minute,
      type: 'substitution',
      clubId: team.club.id,
      playerId: incoming.id,
      assistPlayerId: tired.player.id,
      x: 50,
      y: 98,
      text: `${team.club.shortName} sub: ${incoming.lastName} replaces ${tired.player.lastName}.`,
    });
  };

  const applyLateGameUrgency = (team: TeamRuntime, opponentGoals: number, ownGoals: number, minute: number) => {
    if (minute < 70 || team.urgencyTriggered) return;
    const deficit = opponentGoals - ownGoals;
    if (deficit <= 0 && !(input.isKnockout && deficit === 0 && minute >= 78)) return;

    const matchImportance = input.isKnockout || input.isRivalMatch ? 1.25 : 1.0;
    const effectiveDeficit = deficit > 0 ? deficit : 1;
    const urgency =
      Math.max(0, (minute - 70) / 20) * Math.min(2.0, effectiveDeficit) * matchImportance;

    if (urgency >= 0.35) {
      team.urgencyTriggered = true;
      team.tactics.mentality = effectiveDeficit >= 2 ? 'All-Out Attack' : 'Attacking';
      team.tactics.pressing = 'Gegenpress';
      team.tactics.tempo = 'Fast';
      events.push({
        minute,
        type: 'tactical_urgency',
        clubId: team.club.id,
        x: team === home ? 70 : 30,
        y: 50,
        text: `${team.club.name} push numbers forward with late tactical urgency (U=${urgency.toFixed(2)}, ${team.tactics.mentality} + ${team.tactics.pressing})!`,
      });
    }
  };

  const stepMinute = (): LiveMatchSnapshot => {
    if (finished) return getSnapshot();
    currentMinute += 1;

    // 1. Fatigue & stamina decay (includes FC IQ Smart Tactics, Team Press & Datapack MatchIntensity scaling)
    for (const team of [home, away]) {
      const teamGoalDiff =
        team === home ? stats.homeGoals - stats.awayGoals : stats.awayGoals - stats.homeGoals;
      const dpIntensity = getDatapackMatchIntensity(currentMinute, teamGoalDiff);
      const baseDrain =
        getPressingDrain(team.tactics.pressing) *
        weatherFatigueMult *
        team.smartMods.staminaDrainScale *
        dpIntensity.staminaDrainScale;
      for (const s of team.starters) {
        if (s.redCarded) continue;
        const relentlessMult = getPlayStyleMultiplier(s.player.playStyles, ['relentless']);
        const drain = baseDrain * (s.staminaCostFactor ?? 1.0) * (2 - relentlessMult.multiplier);
        s.fitness = clamp(s.fitness - drain, 28, 100);
      }
    }

    // 2. Adaptive Late-Game Urgency from minute 70 for AI-controlled sides
    if (aiAway) applyLateGameUrgency(away, stats.homeGoals, stats.awayGoals, currentMinute);
    if (aiHome) applyLateGameUrgency(home, stats.awayGoals, stats.homeGoals, currentMinute);

    // 3. Automated AI substitutions around 58', 68', 77', 84'
    if (currentMinute === 58 || currentMinute === 68 || currentMinute === 77 || currentMinute === 84) {
      if (aiAway || (input.userSide === 'away' && userAutoSubs)) performAutoAiSub(away, currentMinute);
      if (aiHome || (input.userSide === 'home' && userAutoSubs)) performAutoAiSub(home, currentMinute);
    }

    // 4. Markov 5-Zone & Logistic Duel Possession Contest
    const homeMid = computeLineStrength(home, 'MID') + 3.4;
    const awayMid = computeLineStrength(away, 'MID');
    const pHomeDuel = logisticDuel(
      homeMid * weatherPassingPenalty,
      awayMid * weatherPassingPenalty,
      14
    );
    const homeHasBall = rng.chance(pHomeDuel);

    const attacker = homeHasBall ? home : away;
    const defender = homeHasBall ? away : home;
    attacker.possessionTicks += 1;
    possessionClubId = attacker.club.id;

    const totalTicks = home.possessionTicks + away.possessionTicks;
    stats.homePossession = Math.round((home.possessionTicks / totalTicks) * 100);
    stats.awayPossession = 100 - stats.homePossession;

    // Team Press disrupts opponent progression ONLY outside own defensive third/box (FC 27 invariant)
    const teamPressDisruption =
      defender.smartMods.teamPressActive && isTeamPressEffectiveInZone(currentZone) ? 0.96 : 1.0;
    const zoneDuelSucc = rng.chance(
      logisticDuel(
        computeLineStrength(attacker, 'MID') * attacker.smartMods.attackScale * teamPressDisruption,
        computeLineStrength(defender, 'DEF') * defender.smartMods.defenseScale,
        16
      )
    );
    currentZone = advanceMarkovZone(currentZone, zoneDuelSucc, rng.nextFloat());
    playState =
      currentZone === 'OppBox' && rng.chance(0.28)
        ? 'WingCross'
        : attacker.urgencyTriggered && rng.chance(0.35)
          ? 'Transition'
          : 'OpenPlay';

    ballX = getZoneToX(currentZone, homeHasBall, rng);
    ballY = playState === 'WingCross' ? (rng.chance(0.5) ? rng.nextInt(8, 22) : rng.nextInt(78, 92)) : rng.nextInt(18, 82);

    // 5. Injury check: separates ACWR/fatigue Muscular overload from contact Traumatic injuries
    if (rng.chance(0.00075 * weatherFatigueMult)) {
      const victim = pickWeightedActor(attacker, ['DEF', 'MID', 'FWD'], rng);
      if (victim && victim.injuredWeeks === 0) {
        const acwrMult = victim.player.workload
          ? getAcwrInjuryMultiplier(victim.player.workload.acwr)
          : 1.0;
        const muscularScore =
          (victim.fitness < 58 ? 1.5 : 0.9) * acwrMult * (0.65 + (victim.player.workload?.injuryProneness ?? 0.25));
        const contactMult = (2.1 - input.referee.foulTolerance) * (input.weather !== 'Clear' ? 1.2 : 1.0);
        if (rng.chance(0.55 * Math.max(muscularScore, contactMult))) {
          const isMuscular = muscularScore >= contactMult || rng.chance(0.55);
          victim.injuredWeeks = rng.nextInt(1, 5);
          victim.injuryCategory = isMuscular ? 'Muscular' : 'Traumatic';
          victim.injuryType = isMuscular
            ? rng.pick(['Hamstring Strain', 'Groin Tightness', 'Calf Strain'])
            : rng.pick(['Ankle Sprain', 'Knee Knock', 'Shoulder Contusion']);
          events.push({
            minute: currentMinute,
            type: 'injury',
            clubId: attacker.club.id,
            playerId: victim.player.id,
            x: ballX,
            y: ballY,
            text: `Injury concern for ${attacker.club.shortName}: ${victim.player.lastName} picks up a ${victim.injuryType} (${victim.injuryCategory}, ${victim.injuredWeeks}w).`,
          });
          if (attacker === away) {
            performAutoAiSub(away, currentMinute);
          }
        }
      }
    }

    // 6. Foul & Referee card check
    const foulBase =
      0.092 *
      (defender.tactics.pressing === 'Gegenpress' ? 1.24 : defender.tactics.pressing === 'High Press' ? 1.12 : 1.0) *
      (2 - input.referee.foulTolerance * 0.5);

    if (rng.chance(foulBase)) {
      if (defender === home) stats.homeFouls += 1;
      else stats.awayFouls += 1;
      playState = currentZone === 'OppBox' && rng.chance(0.14) ? 'Penalty' : 'SetPiece_FreeKick';

      const tackler = pickWeightedActor(defender, ['DEF', 'MID'], rng);
      if (tackler) {
        const temperMult =
          tackler.player.temper === 'Volcanic'
            ? 1.5
            : tackler.player.temper === 'Hot Temper'
              ? 1.25
              : tackler.player.temper === 'Calm'
                ? 0.72
                : 1.0;
        const cardProb = (0.20 * input.referee.strictness * temperMult) / input.referee.cardThreshold;

        if (rng.chance(cardProb)) {
          tackler.yellowCards += 1;
          if (defender === home) stats.homeYellowCards += 1;
          else stats.awayYellowCards += 1;

          if (tackler.yellowCards >= 2) {
            tackler.redCarded = true;
            if (defender === home) stats.homeRedCards += 1;
            else stats.awayRedCards += 1;
            events.push({
              minute: currentMinute,
              type: 'red_card',
              clubId: defender.club.id,
              playerId: tackler.player.id,
              x: ballX,
              y: ballY,
              text: `SECOND YELLOW! ${tackler.player.lastName} (${defender.club.shortName}) is sent off!`,
            });
          } else {
            events.push({
              minute: currentMinute,
              type: 'yellow_card',
              clubId: defender.club.id,
              playerId: tackler.player.id,
              x: ballX,
              y: ballY,
              text: `Yellow card shown to ${tackler.player.lastName} (${defender.club.shortName}) for a late challenge.`,
            });
          }
        }
      }
    }

    // 7. Chance creation & shooting
    const homeAttBonus = attacker === home ? 2.4 : 0;
    const homeDefBonus = defender === home ? 2.0 : 0;
    const attStrength =
      computeLineStrength(attacker, 'FWD') * 0.62 +
      computeLineStrength(attacker, 'MID') * 0.38 +
      homeAttBonus;
    const defStrength =
      computeLineStrength(defender, 'DEF') * 0.72 +
      computeLineStrength(defender, 'MID') * 0.28 +
      homeDefBonus;
    const attMentalityMult =
      getMentalityAttackFactor(attacker.tactics.mentality) * attacker.smartMods.attackScale;
    const defMentalityMult =
      getMentalityDefenseFactor(defender.tactics.mentality) * defender.smartMods.defenseScale;
    const setPieceMult =
      (playState as MatchPlayState) === 'SetPiece_Corner' || playState === 'SetPiece_FreeKick'
        ? attacker.smartMods.setPieceDangerMult
        : 1.0;

    const strengthRatio = clamp(attStrength / Math.max(45, defStrength), 0.72, 1.42);
    const chanceRate =
      0.215 *
      strengthRatio *
      attMentalityMult *
      (2 - defMentalityMult) *
      setPieceMult *
      (input.isRivalMatch ? 1.07 : 1.0);

    if (rng.chance(chanceRate)) {
      const creator = pickWeightedActor(attacker, ['MID', 'FWD'], rng);
      const shooter = pickWeightedActor(attacker, ['FWD', 'MID'], rng);
      const gk = defender.starters.find((s) => !s.redCarded && s.posGroup === 'GK') ?? defender.starters[0];
      const keyDefender = pickWeightedActor(defender, ['DEF'], rng);

      if (shooter && gk) {
        const passPs = creator
          ? getPlayStyleMultiplier(creator.player.playStyles, ['incisive-pass', 'tiki-taka', 'whipped-pass', 'inventive-pass'])
          : { multiplier: 1 };
        const defPs = keyDefender
          ? getPlayStyleMultiplier(keyDefender.player.playStyles, ['anticipate', 'intercept', 'block', 'jockey'])
          : { multiplier: 1 };

        // Defensive interception before shot
        const interceptProb = clamp(0.18 * (defStrength / attStrength) * defPs.multiplier, 0.08, 0.34);
        if (keyDefender && rng.chance(interceptProb)) {
          keyDefender.tacklesWon += 1;
        } else {
          // Shot occurs
          if (attacker === home) stats.homeShots += 1;
          else stats.awayShots += 1;

          const shotPs = getPlayStyleMultiplier(shooter.player.playStyles, [
            'finesse-shot',
            'power-shot',
            'low-driven',
            'power-header',
            'trivela',
          ]);
          const gkPs = getPlayStyleMultiplier(gk.player.playStyles, [
            'far-reach',
            'footwork',
            'rush-out',
            'deflector',
          ]);

          const shooterSkill = (shooter.player.attributes.shooting * 0.7 + shooter.effectiveOvr * 0.3) * shotPs.multiplier;
          const creatorBoost = creator ? (creator.player.attributes.passing - 68) * 0.0022 * passPs.multiplier : 0;
          const xG = clamp(
            0.09 +
              rng.nextFloat() * 0.22 +
              (shooterSkill - gk.effectiveOvr) * 0.0024 +
              creatorBoost,
            0.04,
            0.62
          );

          if (attacker === home) stats.homeXG = Math.round((stats.homeXG + xG) * 100) / 100;
          else stats.awayXG = Math.round((stats.awayXG + xG) * 100) / 100;

          const onTargetProb = clamp(0.43 + (shooterSkill - 70) * 0.005, 0.32, 0.68);
          const onTarget = rng.chance(onTargetProb);

          const shotX = attacker === home ? rng.nextInt(82, 96) : rng.nextInt(4, 18);
          const shotY = rng.nextInt(32, 68);
          ballX = shotX;
          ballY = shotY;

          if (!onTarget) {
            if (xG >= 0.28) shooter.missedBigChances += 1;
            events.push({
              minute: currentMinute,
              type: xG >= 0.28 ? 'big_chance_missed' : 'shot_missed',
              clubId: attacker.club.id,
              playerId: shooter.player.id,
              xG: Math.round(xG * 100) / 100,
              x: shotX,
              y: shotY,
              text: `${shooter.player.lastName} fires wide (${xG.toFixed(2)} xG).`,
            });
          } else {
            if (attacker === home) stats.homeShotsOnTarget += 1;
            else stats.awayShotsOnTarget += 1;

            const gkSaveEdge = (gk.effectiveOvr - 70) * 0.0048 * gkPs.multiplier;
            const goalProb = clamp((xG / onTargetProb) * 0.96 - gkSaveEdge, 0.14, 0.72);

            if (rng.chance(goalProb)) {
              shooter.goals += 1;
              const assister = creator && creator.player.id !== shooter.player.id ? creator : undefined;
              if (assister) assister.assists += 1;

              if (attacker === home) stats.homeGoals += 1;
              else stats.awayGoals += 1;

              events.push({
                minute: currentMinute,
                type: 'goal',
                clubId: attacker.club.id,
                playerId: shooter.player.id,
                assistPlayerId: assister?.player.id,
                xG: Math.round(xG * 100) / 100,
                x: attacker === home ? 98 : 2,
                y: 50,
                playStyleTriggered: shotPs.triggeredId ?? passPs.triggeredId,
                text: `GOAL! ${shooter.player.firstName} ${shooter.player.lastName} scores for ${attacker.club.shortName}!${assister ? ` Assist: ${assister.player.lastName}.` : ''} (${xG.toFixed(2)} xG)`,
              });
            } else {
              gk.saves += 1;
              if (rng.chance(0.38)) {
                if (attacker === home) stats.homeCorners += 1;
                else stats.awayCorners += 1;
                playState = 'SetPiece_Corner';
                currentZone = 'OppBox';
              }
              events.push({
                minute: currentMinute,
                type: 'shot_saved',
                clubId: defender.club.id,
                playerId: gk.player.id,
                assistPlayerId: shooter.player.id,
                xG: Math.round(xG * 100) / 100,
                x: attacker === home ? 96 : 4,
                y: 50,
                playStyleTriggered: gkPs.triggeredId,
                text: `Save by ${gk.player.lastName}! Denies ${shooter.player.lastName}'s effort (${xG.toFixed(2)} xG).`,
              });
            }
          }
        }
      }
    }

    if (currentMinute === 45) {
      events.push({
        minute: 45,
        type: 'halftime',
        clubId: home.club.id,
        x: 50,
        y: 50,
        text: `Half-Time! ${home.club.name} ${stats.homeGoals} - ${stats.awayGoals} ${away.club.name}.`,
      });
    }

    if (currentMinute >= 90) {
      finished = true;
      events.push({
        minute: 90,
        type: 'fulltime',
        clubId: home.club.id,
        x: 50,
        y: 50,
        text: `Full-time! ${home.club.name} ${stats.homeGoals} - ${stats.awayGoals} ${away.club.name}.`,
      });
    }

    return getSnapshot();
  };

  const stepMany = (minutes: number, options?: { stopAtHalfTime?: boolean }): LiveMatchSnapshot => {
    let snap = getSnapshot();
    const startedBeforeHalfTime = currentMinute < 45;
    for (let i = 0; i < minutes && !finished; i++) {
      snap = stepMinute();
      if (options?.stopAtHalfTime && startedBeforeHalfTime && currentMinute === 45) {
        break;
      }
    }
    return snap;
  };

  const makeTeamSubstitution = (
    team: TeamRuntime,
    outgoingPlayerId: string,
    incomingPlayerId: string
  ): boolean => {
    if (finished || team.subsMade >= 5) return false;
    const outIdx = team.starters.findIndex((s) => s.player.id === outgoingPlayerId && !s.redCarded);
    const inIdx = team.bench.findIndex((b) => b.id === incomingPlayerId);
    if (outIdx < 0 || inIdx < 0) return false;

    const outgoing = team.starters[outIdx];
    const incoming = team.bench.splice(inIdx, 1)[0];
    const oppGoals = team === home ? stats.awayGoals : stats.homeGoals;
    const ownGoals = team === home ? stats.homeGoals : stats.awayGoals;

    retiredPerformances.push({
      playerId: outgoing.player.id,
      clubId: team.club.id,
      started: outgoing.entryMinute === 0,
      minutesPlayed: Math.max(1, currentMinute - outgoing.entryMinute),
      goals: outgoing.goals,
      assists: outgoing.assists,
      saves: outgoing.saves,
      yellowCards: outgoing.yellowCards,
      redCards: outgoing.redCarded ? 1 : 0,
      rating: computePlayerRating(
        outgoing,
        currentMinute - outgoing.entryMinute,
        oppGoals,
        ownGoals > oppGoals
      ),
      fitnessEnd: Math.round(outgoing.fitness),
      injuredWeeks: outgoing.injuredWeeks,
      injuryType: outgoing.injuryType,
      injuryCategory: outgoing.injuryCategory,
    });

    const slot = team.tactics.slots[outgoing.slotIndex] ?? {
      positionLabel: incoming.primaryPosition,
      role: 'Box-to-Box' as const,
    };
    const { effectiveOvr } = getEffectivePlayerOvrInSlot(incoming, slot);

    team.starters[outIdx] = {
      slotIndex: outgoing.slotIndex,
      player: incoming,
      effectiveOvr,
      role: outgoing.role,
      focus: outgoing.focus,
      effort: outgoing.effort,
      posGroup: outgoing.posGroup,
      entryMinute: currentMinute,
      fitness: incoming.fitness,
      goals: 0,
      assists: 0,
      saves: 0,
      missedBigChances: 0,
      tacklesWon: 0,
      yellowCards: 0,
      redCarded: false,
      injuredWeeks: 0,
    };
    team.subsMade += 1;

    events.push({
      minute: Math.max(1, currentMinute),
      type: 'substitution',
      clubId: team.club.id,
      playerId: incoming.id,
      assistPlayerId: outgoing.player.id,
      x: 50,
      y: team === home ? 2 : 98,
      text: `Tactical Sub (${team.club.shortName}): ${incoming.lastName} ON for ${outgoing.player.lastName}.`,
    });

    return true;
  };

  const applyHomeTacticalChange = (mentality: Mentality, pressing: PressingStyle) => {
    home.tactics.mentality = mentality;
    home.tactics.pressing = pressing;
    home.smartMods = resolveSmartTacticModifiers(home.tactics);
  };

  const applyAwayTacticalChange = (mentality: Mentality, pressing: PressingStyle) => {
    away.tactics.mentality = mentality;
    away.tactics.pressing = pressing;
    away.smartMods = resolveSmartTacticModifiers(away.tactics);
  };

  const applySmartTacticShift = (team: TeamRuntime, shift: SmartTacticShift) => {
    team.tactics.smartTacticShift = shift;
    team.smartMods = resolveSmartTacticModifiers(team.tactics);
  };

  const toggleTeamQuickTactic = (team: TeamRuntime, id: QuickTacticId) => {
    const existing = team.tactics.activeQuickTactics ?? [];
    team.tactics.activeQuickTactics = existing.includes(id)
      ? existing.filter((x) => x !== id)
      : [...existing, id];
    team.smartMods = resolveSmartTacticModifiers(team.tactics);
  };

  const makeHomeSubstitution = (outgoingPlayerId: string, incomingPlayerId: string) =>
    makeTeamSubstitution(home, outgoingPlayerId, incomingPlayerId);

  const makeAwaySubstitution = (outgoingPlayerId: string, incomingPlayerId: string) =>
    makeTeamSubstitution(away, outgoingPlayerId, incomingPlayerId);

  const getSnapshot = (): LiveMatchSnapshot => ({
    minute: currentMinute,
    finished,
    isHalfTime: currentMinute === 45 && !finished,
    userAutoSubs,
    homeScore: stats.homeGoals,
    awayScore: stats.awayGoals,
    ballX,
    ballY,
    currentZone,
    playState,
    possessionClubId,
    stats: { ...stats },
    events: [...events],
    homeLineup: home.starters.map((s) => ({
      playerId: s.player.id,
      name: s.player.firstName ? `${s.player.firstName[0]}. ${s.player.lastName}` : s.player.lastName,
      pos: home.tactics.slots[s.slotIndex]?.positionLabel ?? s.player.primaryPosition,
      fitness: Math.round(s.fitness),
      goals: s.goals,
      assists: s.assists,
      yellowCards: s.yellowCards,
      redCarded: s.redCarded,
      injured: s.injuredWeeks > 0,
    })),
    awayLineup: away.starters.map((s) => ({
      playerId: s.player.id,
      name: s.player.firstName ? `${s.player.firstName[0]}. ${s.player.lastName}` : s.player.lastName,
      pos: away.tactics.slots[s.slotIndex]?.positionLabel ?? s.player.primaryPosition,
      fitness: Math.round(s.fitness),
      goals: s.goals,
      assists: s.assists,
      yellowCards: s.yellowCards,
      redCarded: s.redCarded,
      injured: s.injuredWeeks > 0,
    })),
    homeBench: home.bench.slice(0, 12).map((p) => ({
      id: p.id,
      name: p.firstName ? `${p.firstName[0]}. ${p.lastName}` : p.lastName,
      pos: p.primaryPosition,
      secondaryPositions: p.secondaryPositions,
      ovr: p.baselineOvr,
      fitness: Math.round(p.fitness),
    })),
    awayBench: away.bench.slice(0, 12).map((p) => ({
      id: p.id,
      name: p.firstName ? `${p.firstName[0]}. ${p.lastName}` : p.lastName,
      pos: p.primaryPosition,
      secondaryPositions: p.secondaryPositions,
      ovr: p.baselineOvr,
      fitness: Math.round(p.fitness),
    })),
    homeMentality: home.tactics.mentality,
    homePressing: home.tactics.pressing,
    awayMentality: away.tactics.mentality,
    awayPressing: away.tactics.pressing,
    homeSmartShift: home.tactics.smartTacticShift ?? 'NEUTRAL',
    awaySmartShift: away.tactics.smartTacticShift ?? 'NEUTRAL',
    homeQuickTactics: home.tactics.activeQuickTactics ?? [],
    awayQuickTactics: away.tactics.activeQuickTactics ?? [],
    subsRemainingHome: Math.max(0, 5 - home.subsMade),
    subsRemainingAway: Math.max(0, 5 - away.subsMade),
  });

  const getSummary = (): MatchSummary => {
    const performances: MatchPlayerPerformance[] = [...retiredPerformances];
    const finalMin = Math.max(1, currentMinute);

    for (const s of home.starters) {
      const mins = Math.max(1, finalMin - s.entryMinute);
      performances.push({
        playerId: s.player.id,
        clubId: home.club.id,
        started: s.entryMinute === 0,
        minutesPlayed: mins,
        goals: s.goals,
        assists: s.assists,
        saves: s.saves,
        yellowCards: s.yellowCards,
        redCards: s.redCarded ? 1 : 0,
        rating: computePlayerRating(s, mins, stats.awayGoals, stats.homeGoals > stats.awayGoals),
        fitnessEnd: Math.round(s.fitness),
        injuredWeeks: s.injuredWeeks,
        injuryType: s.injuryType,
        injuryCategory: s.injuryCategory,
      });
    }

    for (const s of away.starters) {
      const mins = Math.max(1, finalMin - s.entryMinute);
      performances.push({
        playerId: s.player.id,
        clubId: away.club.id,
        started: s.entryMinute === 0,
        minutesPlayed: mins,
        goals: s.goals,
        assists: s.assists,
        saves: s.saves,
        yellowCards: s.yellowCards,
        redCards: s.redCarded ? 1 : 0,
        rating: computePlayerRating(s, mins, stats.homeGoals, stats.awayGoals > stats.homeGoals),
        fitnessEnd: Math.round(s.fitness),
        injuredWeeks: s.injuredWeeks,
        injuryType: s.injuryType,
        injuryCategory: s.injuryCategory,
      });
    }

    return {
      fixtureId: input.fixtureId,
      seed: input.seed,
      stats: { ...stats },
      events: [...events],
      performances,
    };
  };

  const finishAll = (): MatchSummary => {
    while (!finished) {
      stepMinute();
    }
    return getSummary();
  };

  return {
    stepMinute,
    stepMany,
    finishAll,
    getSnapshot,
    getSummary,
    setUserAutoSubs: (enabled: boolean) => {
      userAutoSubs = enabled;
    },
    applyHomeTacticalChange,
    applyAwayTacticalChange,
    applyHomeSmartTactic: (shift: SmartTacticShift) => applySmartTacticShift(home, shift),
    applyAwaySmartTactic: (shift: SmartTacticShift) => applySmartTacticShift(away, shift),
    toggleHomeQuickTactic: (id: QuickTacticId) => toggleTeamQuickTactic(home, id),
    toggleAwayQuickTactic: (id: QuickTacticId) => toggleTeamQuickTactic(away, id),
    makeHomeSubstitution,
    makeAwaySubstitution,
  };
}

export function simulateMatch(input: MatchSimulationInput): MatchSummary {
  return createLiveMatchStepper(input).finishAll();
}

function dixonColesTau(
  x: number,
  y: number,
  lambdaH: number,
  lambdaA: number,
  rho: number
): number {
  if (x === 0 && y === 0) return Math.max(0.05, 1 - lambdaH * lambdaA * rho);
  if (x === 1 && y === 0) return Math.max(0.05, 1 + lambdaA * rho);
  if (x === 0 && y === 1) return Math.max(0.05, 1 + lambdaH * rho);
  if (x === 1 && y === 1) return Math.max(0.05, 1 - rho);
  return 1;
}

function poissonPmf(k: number, lambda: number): number {
  let fact = 1;
  for (let i = 2; i <= k; i++) fact *= i;
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / fact;
}

function sampleDixonColesScore(
  lambdaH: number,
  lambdaA: number,
  rho: number,
  rng: SeededRng
): [number, number] {
  const maxGoals = 6;
  const cells: { x: number; y: number; w: number }[] = [];
  let totalWeight = 0;
  for (let x = 0; x <= maxGoals; x++) {
    const px = poissonPmf(x, lambdaH);
    for (let y = 0; y <= maxGoals; y++) {
      const py = poissonPmf(y, lambdaA);
      const w = dixonColesTau(x, y, lambdaH, lambdaA, rho) * px * py;
      cells.push({ x, y, w });
      totalWeight += w;
    }
  }
  let target = rng.nextFloat() * totalWeight;
  for (const c of cells) {
    target -= c.w;
    if (target <= 0) return [c.x, c.y];
  }
  return [1, 1];
}

function samplePoissonCount(lambda: number, maxVal: number, rng: SeededRng): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng.nextFloat();
  } while (p > L && k < maxVal);
  return k - 1;
}

/**
 * Level A Macro-Probabilistic Engine (Dixon-Coles + Poisson-Binomial xG)
 * Resolves Deeper Simulation & quick calendar fixtures in < 0.08 ms while preserving
 * tactical matchups, zero-penalty secondary positions, referee strictness, weather,
 * and objective player statistics for seasonal Dynamic Potential.
 */
export function simulateMatchQuick(input: MatchSimulationInput): MatchSummary {
  const rng = createRng(input.seed);
  const homeTeam = buildTeamRuntime(input.homeClub, input.homePlayers);
  const awayTeam = buildTeamRuntime(input.awayClub, input.awayPlayers);

  const hAvgFit =
    homeTeam.starters.reduce((s, p) => s + p.fitness, 0) / Math.max(1, homeTeam.starters.length);
  const aAvgFit =
    awayTeam.starters.reduce((s, p) => s + p.fitness, 0) / Math.max(1, awayTeam.starters.length);
  const hAvgMorale =
    homeTeam.starters.reduce((s, p) => s + p.player.morale, 0) / Math.max(1, homeTeam.starters.length);
  const aAvgMorale =
    awayTeam.starters.reduce((s, p) => s + p.player.morale, 0) / Math.max(1, awayTeam.starters.length);

  const hAttBase = computeLineStrength(homeTeam, 'FWD') * 0.56 + computeLineStrength(homeTeam, 'MID') * 0.44;
  const hDefBase = computeLineStrength(homeTeam, 'DEF') * 0.65 + computeLineStrength(homeTeam, 'GK') * 0.35;
  const aAttBase = computeLineStrength(awayTeam, 'FWD') * 0.56 + computeLineStrength(awayTeam, 'MID') * 0.44;
  const aDefBase = computeLineStrength(awayTeam, 'DEF') * 0.65 + computeLineStrength(awayTeam, 'GK') * 0.35;

  const alphaH = (hAttBase - 72) * 0.033 + (hAvgFit - 85) * 0.004 + (hAvgMorale - 70) * 0.003;
  const betaH = (hDefBase - 72) * 0.033 + (hAvgFit - 85) * 0.003;
  const alphaA = (aAttBase - 72) * 0.033 + (aAvgFit - 85) * 0.004 + (aAvgMorale - 70) * 0.003;
  const betaA = (aDefBase - 72) * 0.033 + (aAvgFit - 85) * 0.003;

  const deltaTacH =
    (getMentalityAttackFactor(homeTeam.tactics.mentality) * homeTeam.smartMods.attackScale - 1) * 0.36 -
    (getMentalityDefenseFactor(awayTeam.tactics.mentality) * awayTeam.smartMods.defenseScale - 1) * 0.28 +
    (homeTeam.tactics.pressing === 'Gegenpress' ? 0.05 : 0);
  const deltaTacA =
    (getMentalityAttackFactor(awayTeam.tactics.mentality) * awayTeam.smartMods.attackScale - 1) * 0.36 -
    (getMentalityDefenseFactor(homeTeam.tactics.mentality) * homeTeam.smartMods.defenseScale - 1) * 0.28 +
    (awayTeam.tactics.pressing === 'Gegenpress' ? 0.05 : 0);

  const epsWeather =
    input.weather === 'Clear'
      ? 0
      : input.weather === 'Rain'
        ? -0.04
        : input.weather === 'Heavy Rain'
          ? -0.09
          : -0.11;
  const rivalBoost = input.isRivalMatch ? 0.05 : 0;

  const mu = 0.21;
  const gammaHome = 0.17;
  const lambdaH = clamp(Math.exp(mu + gammaHome + alphaH - betaA + deltaTacH + epsWeather + rivalBoost), 0.45, 3.15);
  const lambdaA = clamp(Math.exp(mu + alphaA - betaH + deltaTacA + epsWeather + rivalBoost), 0.35, 2.75);

  const [homeGoals, awayGoals] = sampleDixonColesScore(lambdaH, lambdaA, -0.09, rng);

  const homeShots = Math.max(homeGoals + 2, samplePoissonCount(Math.max(4, lambdaH * 7.2 + 2.5), 24, rng));
  const awayShots = Math.max(awayGoals + 2, samplePoissonCount(Math.max(3, lambdaA * 7.2 + 2.0), 22, rng));
  const homeShotsOnTarget = Math.min(homeShots, homeGoals + rng.nextInt(1, 5));
  const awayShotsOnTarget = Math.min(awayShots, awayGoals + rng.nextInt(1, 5));

  // Poisson-Binomial style per-shot xG accumulation calibrated around lambda
  let homeXG = 0;
  for (let i = 0; i < homeShots; i++) {
    homeXG += (lambdaH / homeShots) * (0.55 + rng.nextFloat() * 0.9);
  }
  let awayXG = 0;
  for (let i = 0; i < awayShots; i++) {
    awayXG += (lambdaA / awayShots) * (0.55 + rng.nextFloat() * 0.9);
  }

  const homePossession = clamp(Math.round(50 + (hAttBase - aAttBase) * 0.65 + (rng.nextFloat() - 0.5) * 8), 32, 68);
  const homeFouls = Math.max(5, Math.round(rng.nextInt(7, 14) * (2 - input.referee.foulTolerance * 0.45)));
  const awayFouls = Math.max(5, Math.round(rng.nextInt(7, 14) * (2 - input.referee.foulTolerance * 0.45)));

  const homeYellowCards = clamp(Math.round((homeFouls / 9.5) * input.referee.strictness * (0.7 + rng.nextFloat() * 0.6)), 0, 5);
  const awayYellowCards = clamp(Math.round((awayFouls / 9.5) * input.referee.strictness * (0.7 + rng.nextFloat() * 0.6)), 0, 5);
  const homeRedCards = rng.chance(0.035 * input.referee.strictness) ? 1 : 0;
  const awayRedCards = rng.chance(0.035 * input.referee.strictness) ? 1 : 0;

  const distributeTeamPerformances = (
    team: TeamRuntime,
    scored: number,
    conceded: number,
    oppOnTarget: number,
    yc: number,
    rc: number
  ): MatchPlayerPerformance[] => {
    for (let g = 0; g < scored; g++) {
      const scorer = pickWeightedActor(team, ['FWD', 'MID'], rng);
      if (scorer) scorer.goals += 1;
      const creator = pickWeightedActor(team, ['MID', 'FWD'], rng);
      if (creator && creator !== scorer && rng.chance(0.76)) creator.assists += 1;
    }
    const gk = team.starters.find((s) => s.posGroup === 'GK');
    if (gk) gk.saves = Math.max(0, oppOnTarget - conceded);

    for (let y = 0; y < yc; y++) {
      const tackler = pickWeightedActor(team, ['DEF', 'MID'], rng);
      if (tackler) tackler.yellowCards += 1;
    }
    if (rc > 0) {
      const offender = pickWeightedActor(team, ['DEF', 'MID'], rng);
      if (offender) offender.redCarded = true;
    }
    if (rng.chance(0.02)) {
      const victim = pickWeightedActor(team, ['DEF', 'MID', 'FWD'], rng);
      if (victim) {
        victim.injuredWeeks = rng.nextInt(1, 4);
        victim.injuryCategory = victim.fitness < 64 ? 'Muscular' : 'Traumatic';
      }
    }

    const won = scored > conceded;
    return team.starters.map((s) => ({
      playerId: s.player.id,
      clubId: team.club.id,
      started: true,
      minutesPlayed: s.redCarded ? rng.nextInt(48, 84) : 90,
      goals: s.goals,
      assists: s.assists,
      saves: s.saves,
      yellowCards: s.yellowCards,
      redCards: s.redCarded ? 1 : 0,
      rating: computePlayerRating(s, 90, conceded, won),
      fitnessEnd: clamp(Math.round(s.fitness - rng.nextInt(10, 18)), 45, 95),
      injuredWeeks: s.injuredWeeks,
      injuryCategory: s.injuryCategory,
    }));
  };

  const quickPerformances: MatchPlayerPerformance[] = [
    ...distributeTeamPerformances(homeTeam, homeGoals, awayGoals, awayShotsOnTarget, homeYellowCards, homeRedCards),
    ...distributeTeamPerformances(awayTeam, awayGoals, homeGoals, homeShotsOnTarget, awayYellowCards, awayRedCards),
  ];

  return {
    fixtureId: input.fixtureId,
    seed: input.seed,
    stats: {
      homeGoals,
      awayGoals,
      homeXG: Math.round(homeXG * 100) / 100,
      awayXG: Math.round(awayXG * 100) / 100,
      homePossession,
      awayPossession: 100 - homePossession,
      homeShots,
      awayShots,
      homeShotsOnTarget,
      awayShotsOnTarget,
      homeFouls,
      awayFouls,
      homeCorners: rng.nextInt(2, 9),
      awayCorners: rng.nextInt(2, 8),
      homeYellowCards,
      awayYellowCards,
      homeRedCards,
      awayRedCards,
    },
    events: [],
    performances: quickPerformances,
  };
}
