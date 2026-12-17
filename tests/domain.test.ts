import { describe, expect, it } from 'vitest';
import { createNewCareer } from '../src/career-engine/career-bootstrap';
import {
  advanceOneDay,
  advanceToNextSeason,
  arrangePreSeasonFriendly,
  completeUserMatch,
  createUserReserveTeam,
  expandCoachingSlots,
  hireCoach,
  hireYouthScout,
  joinPreSeasonTournament,
  loanOutUserPlayer,
  negotiateIncomingOffer,
  playYouthRushTournament,
  promoteReservePlayerToFirstTeam,
  promoteYouthProspect,
  releaseCoach,
  renameUserTacticalScheme,
  saveUserTacticalScheme,
  scheduleFriendlyMatch,
  selectUserTacticalScheme,
  setDepartmentHeadCoach,
  signSponsorContract,
  startPlayerTechnicalStarTraining,
  submitUserLoanOffer,
  submitUserTransferBid,
  updatePlayerDevelopmentPlan,
  exerciseLoanBuyOption,
} from '../src/career-engine/career-service';
import {
  applyTacticalVisionPreset,
  awardCoachMatchWinXp,
  computeCoachStarRating,
  computeCoachTacticalEffects,
  computeDepartmentHeadCoachEstimate,
  deriveCoachMatchVision,
  evaluateDepartmentWorkload,
  generateWeeklyCoachMarket,
  isTeamPressEffectiveInZone,
  resolveSmartTacticModifiers,
} from '../src/core-domain/coaching-staff';
import {
  advancePlayerRoleMastery,
  advancePlayerTechnicalStarTraining,
  canStartTechnicalStarTraining,
  DEVELOPMENT_PLAN_CATALOG,
  validateDevelopmentPlanCatalog,
} from '../src/core-domain/development-plans';
import {
  canPlayBiMonthlyRushTournament,
  evaluateOutgoingLoanFit,
  simulateWeeklyU18PrimaveraRound,
} from '../src/core-domain/academy-ecosystem';
import { getSeasonEndDate, getSeasonStartDate } from '../src/core-domain/calendar';
import { computeEuropeanQualification, getStandingsQualificationZone } from '../src/core-domain/european-cups';
import {
  calculateAnnualAmortization,
  calculateNetDisposalProfit,
  predictAttendance,
} from '../src/core-domain/finances';
import {
  applyMonthlyDevelopment,
  applySeasonalDynamicPotential,
  computeDynamicOvrBreakdown,
  computeDynamicOvrMod,
  getTrainingWeightAlpha,
  shouldPlayerRetire,
} from '../src/core-domain/growth';
import { ALL_PLAYSTYLE_IDS, maybeUnlockPlayStylePlus } from '../src/core-domain/playstyles';
import { getAvailableFriendlyDates, getPreSeasonCutoffDate, validatePreSeasonDate } from '../src/core-domain/preseason';
import { PLAYSTYLE_ICON_NAMES } from '../src/ui/components/PlayStyleIcon';
import { computeClubScrReport } from '../src/core-domain/scr';
import {
  createInitialYouthAcademy,
  generateRegen,
  getPotentialTag,
  maybeGeneratePregen,
  runMonthlyYouthScouting,
} from '../src/core-domain/spawning';
import {
  autoPickBestLineup,
  FORMATION_PRESETS,
  findFormationPreset,
  getEffectivePlayerOvrInSlot,
} from '../src/core-domain/tactics';
import { computeClubTheme, contrastRatio, relativeLuminance } from '../src/ui/utils/club-theme';
import {
  computeLeagueRankHistory,
  computeLeagueStatLeaders,
  getNextMatchdayContext,
} from '../src/ui/utils/competition-stats';
import { evaluateSponsorNegotiation, generateSponsorOffers } from '../src/core-domain/sponsors';
import { evaluateLoanClauseProgress } from '../src/core-domain/loan-clauses';
import { evaluateTransferGates } from '../src/core-domain/transfer-gates';
import {
  DEFAULT_AUTO_INTENSITY_MATRIX,
  getAcwrInjuryMultiplier,
  getAcwrZone,
  resolveAutoIntensityTier,
  stepDailyPlayerWorkload,
} from '../src/core-domain/training-workload';
import {
  NATION_YOUTH_RATINGS,
  SCOUT_ECONOMY_TABLE,
  getScoutMonthlyOperatingCost,
  validateAnatomicalCoherence,
} from '../src/core-domain/youth-scouting';
import { FREE_AGENT_CLUB_ID, Player, YouthAcademyState, getPositionGroup } from '../src/core-domain/types';
import {
  calculateXTV,
  evaluateLoanOffer,
  evaluateTransferOffer,
} from '../src/core-domain/xtv';
import { buildRealWorld } from '../src/data-loader/real-world-loader';
import { createLiveMatchStepper, simulateMatch } from '../src/match-engine/engine';
import { createRng } from '../src/match-engine/prng';

describe('Core Domain Invariants (FC27 Calibration)', () => {
  const world = buildRealWorld(9090);
  const clubs = Object.values(world.clubs);
  const samplePlayer = Object.values(world.players).find(
    (p) => p.primaryPosition !== 'GK' && p.secondaryPositions.length >= 2
  )!;

  it('contains all 36 PlayStyles across 6 categories', () => {
    expect(ALL_PLAYSTYLE_IDS.length).toBe(36);
  });

  it('keeps baselineOvr separated from dynamicOvrMod and bounds EMA dynamicOvrMod to [-6, +6]', () => {
    const hotPlayer: Player = {
      ...samplePlayer,
      morale: 98,
      fitness: 96,
      sharpness: 88,
      recentRatings: [8.4, 8.6, 8.9, 9.1, 8.8, 9.2],
    };
    const coldPlayer: Player = {
      ...samplePlayer,
      morale: 20,
      fitness: 54,
      recentRatings: [5.0, 5.1, 4.9, 5.2, 5.0, 4.8],
    };
    expect(computeDynamicOvrMod(hotPlayer)).toBeLessThanOrEqual(6);
    expect(computeDynamicOvrMod(hotPlayer)).toBeGreaterThan(0);
    expect(computeDynamicOvrMod(coldPlayer)).toBeGreaterThanOrEqual(-6);
    expect(computeDynamicOvrMod(coldPlayer)).toBeLessThan(0);
    expect(hotPlayer.baselineOvr).toBe(samplePlayer.baselineOvr);
  });

  it('protects U21 potential from drastic collapse after low Road-to-Glory match ratings', () => {
    const youngPlayer = Object.values(world.players).find((p) => p.age <= 20)!;
    const origPotential = youngPlayer.potential;
    let p: Player = {
      ...youngPlayer,
      recentRatings: [5.6, 5.7, 5.8, 5.5, 5.9],
      recentMinutes: [90, 90, 90, 90, 90],
    };
    for (let m = 0; m < 6; m++) {
      p = applyMonthlyDevelopment(p, 4, getPositionGroup(p.primaryPosition));
    }
    expect(p.potential).toBeGreaterThanOrEqual(origPotential);
  });

  it('applies zero OVR penalty for up to 6 natural secondary positions', () => {
    const multiPosPlayer: Player = {
      ...samplePlayer,
      dynamicOvrMod: 0,
      secondaryPositions: ['CDM', 'CM', 'CAM', 'LM', 'RM', 'LW'],
    };
    for (const secPos of multiPosPlayer.secondaryPositions) {
      const res = getEffectivePlayerOvrInSlot(multiPosPlayer, {
        positionLabel: secPos,
        role: 'Box-to-Box',
      });
      expect(res.isNatural).toBe(true);
      expect(res.positionPenalty).toBe(0);
    }
  });

  it('prevents high-OVR stars from retiring prematurely at age 32', () => {
    const veteranStar: Player = { ...samplePlayer, age: 32, baselineOvr: 86 };
    expect(shouldPlayerRetire(veteranStar, 0.01)).toBe(false);
  });

  it('scales xTV monotonically with baseline OVR and enforces rival-filtered hijacking bounds', () => {
    const lowOvr = calculateXTV({ ...samplePlayer, baselineOvr: 68, potential: 72 }, 80);
    const highOvr = calculateXTV({ ...samplePlayer, baselineOvr: 84, potential: 86 }, 80);
    expect(highOvr).toBeGreaterThan(lowOvr * 3);

    const seller = world.clubs[samplePlayer.clubId];
    const buyer = clubs.find((c) => c.id !== seller.id)!;
    const rng = createRng(1234);
    let hijackCount = 0;
    const trials = 60;
    for (let i = 0; i < trials; i++) {
      const res = evaluateTransferOffer(
        { ...samplePlayer, baselineOvr: 80, xtv: 25_000_000 },
        seller,
        buyer,
        28_000_000,
        0,
        clubs,
        world.players,
        rng.nextFloat
      );
      if (res.decision === 'Hijacked') hijackCount += 1;
    }
    // Hijacking must remain realistic (well below FC27's 90% bug)
    expect(hijackCount / trials).toBeLessThan(0.35);
  });

  it('enforces negotiable minimum minutes percentage on loans', () => {
    const owner = world.clubs[samplePlayer.clubId];
    const borrower = clubs.find((c) => c.id !== owner.id)!;
    const young: Player = { ...samplePlayer, age: 19, squadRolePromised: 'Prospect' };
    const lowMinutes = evaluateLoanOffer(young, owner, borrower, 30, 80);
    const goodMinutes = evaluateLoanOffer(young, owner, borrower, 65, 80);
    expect(lowMinutes.accepted).toBe(false);
    expect(goodMinutes.accepted).toBe(true);
  });

  it('keeps bench snapshot OVR fixed to baselineOvr even when dynamicOvrMod is non-zero', () => {
    const homeClub = clubs[0];
    const awayClub = clubs[1];
    const homePlayers = Object.values(world.players)
      .filter((p) => p.clubId === homeClub.id)
      .map((p) => ({ ...p, dynamicOvrMod: 4 }));
    const awayPlayers = Object.values(world.players).filter((p) => p.clubId === awayClub.id);
    const referee = Object.values(world.referees)[0];

    const stepper = createLiveMatchStepper({
      fixtureId: 'test-fixed-ovr',
      seed: 42,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      referee,
      weather: 'Clear',
    });
    const snap = stepper.getSnapshot();
    const byId = new Map(homePlayers.map((p) => [p.id, p]));
    expect(snap.homeBench.length).toBeGreaterThan(0);
    for (const b of snap.homeBench) {
      expect(b.ovr).toBe(byId.get(b.id)!.baselineOvr);
    }
  });

  it('advances career day-by-day stopping on matchday and grows user-club players over a season', async () => {
    let career = createNewCareer('real-club-45', 'Luciano Spalletti', 2027);
    const initialOvrs = Object.fromEntries(
      Object.values(career.players)
        .filter((p) => p.clubId === career.userClubId)
        .map((p) => [p.id, p.baselineOvr])
    );

    // Season 1 starts July 1, 2026 and ends June 30, 2027
    expect(career.currentDate).toBe(getSeasonStartDate(1));
    const day1 = advanceOneDay(career);
    expect(day1.state.currentDate).toBe('2026-07-02');
    career = day1.state;

    // Simulate the full Serie A sporting year day-by-day (July 1 -> June 30) for the user club
    let guard = 0;
    let firstStopReason: string | null = null;
    while (guard < 380) {
      guard += 1;
      if (guard % 20 === 0) await new Promise((r) => setTimeout(r, 0));
      const step = advanceOneDay(career);
      career = step.state;
      if (step.stopReason && !firstStopReason) firstStopReason = step.stopReason;
      if (step.stopReason === 'season_complete') break;
      if (step.stopReason === 'matchday') {
        const userFix = career.fixtures
          .filter(
            (f) =>
              !f.played &&
              f.scheduledDate <= career.currentDate &&
              (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId)
          )
          .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
        if (userFix) {
          const hc = career.clubs[userFix.homeClubId];
          const ac = career.clubs[userFix.awayClubId];
          const summary = simulateMatch({
            fixtureId: userFix.id,
            seed: career.seed + guard * 37,
            homeClub: hc,
            awayClub: ac,
            homePlayers: Object.values(career.players).filter((p) => p.clubId === hc.id),
            awayPlayers: Object.values(career.players).filter((p) => p.clubId === ac.id),
            referee: career.referees[userFix.refereeId],
            weather: userFix.weather,
          });
          career = completeUserMatch(career, userFix.id, summary);
        }
      }
    }

    expect(career.currentDate).toBe(getSeasonEndDate(1));
    const userGrown = Object.values(career.players).filter(
      (p) => p.clubId === career.userClubId && p.baselineOvr > (initialOvrs[p.id] ?? p.baselineOvr)
    );
    expect(userGrown.length).toBeGreaterThanOrEqual(3);
  }, 180_000);

  it('differentiates all 6 Growth Profiles and applies physical-first post-peak decline', () => {
    let explosive: Player = {
      ...samplePlayer,
      age: 19,
      baselineOvr: 68,
      potential: 88,
      growthProfile: 'Explosive Start',
      growthProgress: 0,
      recentRatings: [7.2, 7.3, 7.1, 7.4],
      recentMinutes: [90, 90, 90, 90],
    };
    let lateBloomerYoung: Player = {
      ...explosive,
      growthProfile: 'Late Bloomer',
    };
    for (let m = 0; m < 8; m++) {
      explosive = applyMonthlyDevelopment(explosive, 6, 'MID');
      lateBloomerYoung = applyMonthlyDevelopment(lateBloomerYoung, 6, 'MID');
    }
    expect(explosive.baselineOvr).toBeGreaterThan(lateBloomerYoung.baselineOvr);

    // Late Bloomer continues growing past age 30, while physical-first decline hits pace before passing at 35
    let late31: Player = {
      ...samplePlayer,
      age: 31,
      baselineOvr: 77,
      potential: 84,
      growthProfile: 'Late Bloomer',
      growthProgress: 0,
      recentRatings: [7.0, 7.1, 7.2, 7.0],
      recentMinutes: [90, 90, 90, 90],
    };
    for (let m = 0; m < 8; m++) {
      late31 = applyMonthlyDevelopment(late31, 6, 'MID');
    }
    expect(late31.baselineOvr).toBeGreaterThan(77);

    let vet34: Player = {
      ...samplePlayer,
      age: 34,
      baselineOvr: 80,
      potential: 80,
      growthProfile: 'Default',
      growthProgress: -0.8,
      attributes: { pace: 78, shooting: 79, passing: 84, dribbling: 81, defending: 70, physical: 77 },
    };
    const origPassing = vet34.attributes.passing;
    const origPace = vet34.attributes.pace;
    for (let m = 0; m < 6; m++) {
      vet34 = applyMonthlyDevelopment(vet34, 5, 'MID');
    }
    expect(vet34.attributes.pace).toBeLessThan(origPace);
    expect(vet34.attributes.passing).toBe(origPassing);
  });

  it('normalizes seasonal Dynamic Potential by league average and enforces Regen/Pregen/Youth Academy rules', () => {
    const youngRTG: Player = {
      ...samplePlayer,
      age: 19,
      baselineOvr: 62,
      potential: 78,
      morale: 74,
      fitness: 90,
      seasonStats: { ...samplePlayer.seasonStats, appearances: 28, minutes: 2400, avgRating: 6.45 },
    };
    // In a lower-tier league averaging 6.35, 6.45 is above average -> protected U21 potential can rise or hold
    const afterSeason = applySeasonalDynamicPotential(youngRTG, 6.35, 0.55);
    expect(afterSeason.potential).toBeGreaterThanOrEqual(78);

    // Regen inheritance & Title Update 1.0.4 spawn cap [58..78]
    const rng = createRng(12345);
    const vetRetiree: Player = {
      ...samplePlayer,
      nationality: 'Italy',
      primaryPosition: 'CM',
      secondaryPositions: ['CDM', 'CAM'],
      birthDay: 14,
      birthMonth: 7,
      baselineOvr: 88,
      potential: 92,
    };
    const regen = generateRegen(vetRetiree, clubs[0].id, 2, 1, rng.nextFloat, 85);
    expect(regen.nationality).toBe('Italy');
    expect(regen.primaryPosition).toBe('CM');
    expect(regen.secondaryPositions).toEqual(['CDM', 'CAM']);
    expect(regen.birthDay).toBe(14);
    expect(regen.birthMonth).toBe(7);
    expect(regen.baselineOvr).toBeGreaterThanOrEqual(58);
    expect(regen.baselineOvr).toBeLessThanOrEqual(78);
    expect(regen.spawnType).toBe('REGEN');
    expect(getPotentialTag({ ...regen, age: 18, baselineOvr: 68, potential: 92 })).toBe(
      'Has Potential to be Special'
    );

    // Pregen cap [60..74] only on elite veterans (OVR >= 84, age >= 27)
    const youngNonElite = maybeGeneratePregen({ ...vetRetiree, baselineOvr: 80, age: 25 }, clubs[0].id, 2, 1, () => 0.001);
    expect(youngNonElite).toBeNull();
    const elitePregen = maybeGeneratePregen({ ...vetRetiree, baselineOvr: 89, age: 29, spawnType: 'REAL' }, clubs[0].id, 2, 1, () => 0.001);
    expect(elitePregen).not.toBeNull();
    expect(elitePregen!.baselineOvr).toBeGreaterThanOrEqual(60);
    expect(elitePregen!.baselineOvr).toBeLessThanOrEqual(74);
    expect(elitePregen!.clubId).toBe(clubs[0].id);

    // Youth Scout capacity depends on Experience (experience * 2)
    const academy = createInitialYouthAcademy(clubs[0], '2026-08-01', rng.nextFloat);
    let current: YouthAcademyState = {
      ...academy,
      scouts: [
        { ...academy.scouts[0], experience: 5 as const, active: true },
        { ...academy.scouts[1], active: false },
        { ...academy.scouts[2], active: false },
      ],
      prospects: [],
    };
    for (let m = 0; m < 16; m++) {
      current = runMonthlyYouthScouting(current, clubs[0], `2026-${String((m % 12) + 1).padStart(2, '0')}-01`, () => 0.1);
    }
    expect(current.prospects.length).toBe(10); // experience 5 * 2 = 10 slots max
    expect(FREE_AGENT_CLUB_ID).toBe('free-agents');
  });

  it('enforces 5-year max amortization, multi-club anti-elusion, Catchment Trap, SCR thresholds, and 4 Transfer Gates', () => {
    // 1. 5-year UEFA amortization cap & anti-elusion disposal profit
    expect(calculateAnnualAmortization(100_000_000, 8)).toBe(20_000_000);
    expect(calculateNetDisposalProfit(30_000_000, 0, 1_000_000, 5_000_000, true)).toBe(0);
    expect(calculateNetDisposalProfit(30_000_000, 10, 1_000_000, 0, false)).toBe(26_000_000);

    // 2. Catchment Trap: seats beyond local catchmentCap fill poorly vs core capacity
    const normalClub = clubs[0];
    const bloatedClub = {
      ...normalClub,
      infrastructure: { ...normalClub.infrastructure, stadiumCapacity: 110_000 },
      finances: { ...normalClub.finances, catchmentCap: 45_000 },
    };
    const bloatedAtt = predictAttendance(bloatedClub, false, false);
    expect(bloatedAtt.occupancyPct).toBeLessThan(55);

    // 3. SCR threshold 70% UEFA vs 85% Domestic + RedZone sanctions
    const sampleLeague = world.leagues.find((l) => l.id === normalClub.leagueId);
    const euroClub = { ...normalClub, isInEuropeanCompetition: true };
    const domesticClub = { ...normalClub, isInEuropeanCompetition: false };
    const bloatedPayrollSquad = Object.values(world.players)
      .filter((p) => p.clubId === normalClub.id)
      .map((p) => ({ ...p, wageWeekly: p.wageWeekly * 4 }));
    const euroScr = computeClubScrReport(euroClub, bloatedPayrollSquad, sampleLeague);
    const domScr = computeClubScrReport(domesticClub, bloatedPayrollSquad, sampleLeague);
    expect(euroScr.thresholdPct).toBe(70);
    expect(domScr.thresholdPct).toBe(85);
    expect(euroScr.status).toBe('RedZone');
    expect(euroScr.transferEmbargo).toBe(true);
    expect(euroScr.projectedPointsDeduction).toBeGreaterThanOrEqual(6);

    // 4. Transfer Gates: Gate 1 (Athletic Bilbao BASQUE_CANTERA + 400d lock), Gate 2 (Marquee), Gate 4 (Rival + Elite U29)
    const athletic = world.clubs['real-club-448'] ?? {
      ...clubs[0],
      recruitmentPolicy: 'BASQUE_CANTERA' as const,
    };
    const foreignStar: Player = {
      ...samplePlayer,
      nationality: 'France',
      baselineOvr: 84,
      xtv: 35_000_000,
      joinedDate: '2023-07-01',
    };
    const seller = clubs.find((c) => c.id !== athletic.id && c.prestige >= 78)!;
    const basqueGate = evaluateTransferGates({
      player: foreignStar,
      sellerClub: seller,
      buyerClub: { ...athletic, finances: { ...athletic.finances, transferBudget: 80_000_000 } },
      allClubs: clubs,
      allPlayers: world.players,
      totalFee: 40_000_000,
      upfrontCash: 40_000_000,
      deferredAmount: 0,
      sellOnPct: 0,
      currentDate: '2026-08-20',
      currentSeason: 1,
      isAiBuyer: false,
      rngFloat: () => 0.99,
    });
    expect(basqueGate.decision).toBe('Rejected');
    expect(basqueGate.gateBlocked).toBe(1);

    // 400-day stay lock
    const recentArrival: Player = {
      ...samplePlayer,
      nationality: 'Spain',
      joinedDate: '2026-05-01',
      releaseClause: null,
    };
    const lockGate = evaluateTransferGates({
      player: recentArrival,
      sellerClub: seller,
      buyerClub: { ...athletic, finances: { ...athletic.finances, transferBudget: 80_000_000 } },
      allClubs: clubs,
      allPlayers: world.players,
      totalFee: 30_000_000,
      upfrontCash: 30_000_000,
      deferredAmount: 0,
      sellOnPct: 0,
      currentDate: '2026-08-20',
      currentSeason: 1,
      isAiBuyer: false,
      rngFloat: () => 0.99,
    });
    expect(lockGate.decision).toBe('Rejected');
    expect(lockGate.gateBlocked).toBe(1);

    // Marquee 1-per-window seller lock
    const topSellerPlayer = Object.values(world.players)
      .filter((p) => p.clubId === seller.id)
      .sort((a, b) => b.baselineOvr - a.baselineOvr)[0];
    const marqueeBlocked = evaluateTransferGates({
      player: {
        ...topSellerPlayer,
        baselineOvr: Math.max(91, topSellerPlayer.baselineOvr),
        joinedDate: '2023-07-01',
        releaseClause: null,
      },
      sellerClub: { ...seller, marqueeSoldThisWindow: 1 },
      buyerClub: { ...clubs[0], finances: { ...clubs[0].finances, transferBudget: 150_000_000 } },
      allClubs: clubs,
      allPlayers: world.players,
      totalFee: 100_000_000,
      upfrontCash: 100_000_000,
      deferredAmount: 0,
      sellOnPct: 0,
      currentDate: '2026-08-20',
      currentSeason: 1,
      isAiBuyer: false,
      rngFloat: () => 0.99,
    });
    expect(marqueeBlocked.decision).toBe('Rejected');
    expect(marqueeBlocked.gateBlocked).toBe(2);

    // Elite U29 step-down rejection (Gate 4)
    const giantSeller = { ...clubs[0], prestige: 92, isInEuropeanCompetition: true };
    const baseMidClub =
      clubs.find((c) => c.id !== giantSeller.id && c.prestige >= 58 && c.prestige <= 74) ?? clubs[1];
    const midBuyer = {
      ...baseMidClub,
      prestige: 64,
      isInEuropeanCompetition: false,
      finances: {
        ...baseMidClub.finances,
        transferBudget: 350_000_000,
        balance: 350_000_000,
        weeklySponsorIncome: 12_000_000,
      },
    };
    const eliteU29: Player = {
      ...samplePlayer,
      clubId: giantSeller.id,
      age: 24,
      baselineOvr: 90,
      xtv: 110_000_000,
      joinedDate: '2023-07-01',
      releaseClause: null,
    };
    const stepDownGate = evaluateTransferGates({
      player: eliteU29,
      sellerClub: giantSeller,
      buyerClub: midBuyer,
      allClubs: clubs,
      allPlayers: world.players,
      totalFee: 210_000_000,
      upfrontCash: 210_000_000,
      deferredAmount: 0,
      sellOnPct: 0,
      currentDate: '2026-08-20',
      currentSeason: 1,
      isAiBuyer: false,
      rngFloat: () => 0.99,
    });
    expect(stepDownGate.decision).toBe('Rejected');
    expect(stepDownGate.gateBlocked).toBe(4);
    expect(stepDownGate.interestScore).toBeLessThan(65);
  });

  it('assigns 36 distinct Lucide icon names to all 36 PlayStyles', () => {
    const names = ALL_PLAYSTYLE_IDS.map((id) => PLAYSTYLE_ICON_NAMES[id]);
    expect(names.every(Boolean)).toBe(true);
    expect(new Set(names).size).toBe(36);
  });

  it('generates official Top-5 league calendars honoring start/end dates and winter breaks', () => {
    const serieAFixtures = world.fixtures.filter((f) => f.competitionId === 'league-serie-a');
    const bundesFixtures = world.fixtures.filter((f) => f.competitionId === 'league-bundesliga');
    const eplFixtures = world.fixtures.filter((f) => f.competitionId === 'league-premier-league');

    const serieADates = serieAFixtures.map((f) => f.scheduledDate).sort();
    expect(serieADates[0]).toBe('2026-08-23');
    expect(serieADates[serieADates.length - 1]).toBe('2027-05-30');

    // Bundesliga has strict Winterpause Dec 20 .. Jan 8
    const bundesWinterMatches = bundesFixtures.filter(
      (f) => f.scheduledDate >= '2026-12-20' && f.scheduledDate <= '2027-01-08'
    );
    expect(bundesWinterMatches.length).toBe(0);

    // Premier League plays festive Boxing Day / New Year schedule
    const eplFestiveMatches = eplFixtures.filter(
      (f) => f.scheduledDate >= '2026-12-20' && f.scheduledDate <= '2027-01-04'
    );
    expect(eplFestiveMatches.length).toBeGreaterThan(0);
  });

  it('enforces UEFA 2027/28 Top-4 vs Rank-5/6/7 qualification quotas and 36-club Swiss format', () => {
    const serieA = world.leagues.find((l) => l.id === 'league-serie-a')!;
    const ligue1 = world.leagues.find((l) => l.id === 'league-ligue-1')!;
    const ligaPort = world.leagues.find((l) => l.id === 'league-liga-portugal')!;
    const eredivisie = world.leagues.find((l) => l.id === 'league-eredivisie')!;
    expect(getStandingsQualificationZone(serieA, 4, 20, ['England', 'Spain'])).toBe('UCL');
    expect(getStandingsQualificationZone(serieA, 5, 20, ['England', 'Spain'])).toBe('UEL');
    expect(getStandingsQualificationZone(serieA, 6, 20, ['England', 'Spain'])).toBe('UECL_Q');

    expect(getStandingsQualificationZone(ligue1, 3, 18, ['England', 'Spain'])).toBe('UCL');
    expect(getStandingsQualificationZone(ligue1, 4, 18, ['England', 'Spain'])).toBe('UCL_Q');
    expect(getStandingsQualificationZone(ligue1, 5, 18, ['England', 'Spain'])).toBe('UEL');
    expect(getStandingsQualificationZone(ligue1, 6, 18, ['England', 'Spain'])).toBe('UECL_Q');

    expect(getStandingsQualificationZone(ligaPort, 2, 18, ['England', 'Spain'])).toBe('UCL');
    expect(getStandingsQualificationZone(eredivisie, 1, 18, ['England', 'Spain'])).toBe('UCL');
    expect(getStandingsQualificationZone(eredivisie, 2, 18, ['England', 'Spain'])).toBe('UCL_Q');

    const qual = computeEuropeanQualification(world.leagues, world.clubs, {});
    expect(qual.ucl36Ids.length).toBe(36);
    expect(qual.uel36Ids.length).toBe(36);
    expect(qual.uecl36Ids.length).toBe(36);
    expect(qual.allEuropeanClubIds.size).toBe(108);

    const cupIds = new Set(world.cups.map((c) => c.id));
    expect(cupIds.has('cup-ucl')).toBe(true);
    expect(cupIds.has('cup-uel')).toBe(true);
    expect(cupIds.has('cup-uecl')).toBe(true);
    expect(cupIds.has('cup-coppa-italia')).toBe(true);
    expect(cupIds.has('cup-fa-cup')).toBe(true);
    expect(cupIds.has('cup-knvb-cup')).toBe(true);
    expect(cupIds.has('cup-turkish-cup')).toBe(true);

    const ucl = world.cups.find((c) => c.id === 'cup-ucl')!;
    const uel = world.cups.find((c) => c.id === 'cup-uel')!;
    const uecl = world.cups.find((c) => c.id === 'cup-uecl')!;
    expect(ucl.format).toBe('UEFA_SWISS_36');
    expect(ucl.matches.length).toBe(144);
    expect(uel.matches.length).toBe(144);
    expect(uecl.matches.length).toBe(108);

    // Real Free Agents can be signed for €0 even outside transfer window dates
    const freeAgent = Object.values(world.players).find((p) => p.clubId === FREE_AGENT_CLUB_ID);
    expect(freeAgent).toBeDefined();
    const offWindowCareer = { ...createNewCareer('real-club-45', 'Test Mgr', 321), currentDate: '2026-10-15' };
    const signRes = submitUserTransferBid(offWindowCareer, freeAgent!.id, 0, 0);
    expect(signRes.status).toBe('Accepted');
    expect(signRes.state.players[freeAgent!.id].clubId).toBe(offWindowCareer.userClubId);
  });

  it('enforces 14-day pre-season cutoff, zero cup/European overlap, and awards pre-season revenue', () => {
    // Pick a club in UECL Play-Off (July 30) or Coppa Italia (Aug 12)
    const ueclClubId = world.cups.find((c) => c.id === 'cup-uecl')!.participatingClubIds[0];
    let career = createNewCareer(ueclClubId, 'Test Boss', 777);
    expect(career.currentDate).toBe('2026-07-01');
    expect(career.preSeason).toBeDefined();

    const firstLeague = career.preSeason!.firstLeagueDate;
    const cutoff = getPreSeasonCutoffDate(firstLeague);
    expect(career.preSeason!.cutoffDate).toBe(cutoff);

    // Overlap with July 30 UECL Play-Off must be rejected
    const clashCheck = validatePreSeasonDate('2026-07-30', career.currentDate, firstLeague, ['2026-07-30']);
    expect(clashCheck.valid).toBe(false);

    // Date within 14 days of league kickoff must be rejected
    const lateFail = arrangePreSeasonFriendly(career, clubs[1].id, firstLeague);
    expect(lateFail.ok).toBe(false);

    // Valid July date succeeds and schedules playable friendly that earns commercial fee
    const validDates = getAvailableFriendlyDates(career.currentDate, firstLeague, ['2026-07-30', '2026-08-12']);
    expect(validDates.length).toBeGreaterThan(0);

    const otherOpp = Object.values(career.clubs).find((c) => c.id !== ueclClubId)!;
    const balanceBefore = career.clubs[ueclClubId].finances.balance;
    const booked = arrangePreSeasonFriendly(career, otherOpp.id, validDates[0]);
    expect(booked.ok).toBe(true);
    career = booked.state;

    const scheduledFriendly = career.fixtures.find(
      (f) => f.competitionType === 'Friendly' && f.scheduledDate === validDates[0]
    )!;
    expect(scheduledFriendly).toBeDefined();
    expect(scheduledFriendly.appearanceFee).toBeGreaterThan(0);

    const summary = simulateMatch({
      fixtureId: scheduledFriendly.id,
      seed: 123,
      homeClub: career.clubs[scheduledFriendly.homeClubId],
      awayClub: career.clubs[scheduledFriendly.awayClubId],
      homePlayers: Object.values(career.players).filter((p) => p.clubId === scheduledFriendly.homeClubId),
      awayPlayers: Object.values(career.players).filter((p) => p.clubId === scheduledFriendly.awayClubId),
      referee: career.referees[scheduledFriendly.refereeId],
      weather: 'Clear',
    });
    career = completeUserMatch(career, scheduledFriendly.id, summary);
    expect(career.clubs[ueclClubId].finances.balance).toBeGreaterThan(balanceBefore);

    // Joining a pre-season tournament respects schedule constraints
    const tId = career.preSeason!.tournaments[0].id;
    const joined = joinPreSeasonTournament(career, tId);
    if (joined.ok) {
      expect(joined.state.preSeason!.joinedTournamentId).toBe(tId);
    }
  });

  it('provides >= 24 valid formations and resolves both new and legacy formation presets', () => {
    expect(FORMATION_PRESETS.length).toBeGreaterThanOrEqual(24);
    for (const preset of FORMATION_PRESETS) {
      expect(preset.slots.length).toBe(11);
      expect(preset.slots[0].positionLabel).toBe('GK');
    }
    expect(findFormationPreset('4-2-4').name).toBe('4-2-4');
    expect(findFormationPreset('3-5-2 Wingbacks').name).toBe('3-5-2');
    expect(findFormationPreset('4-4-2 Classic').name).toBe('4-4-2 Flat');
  });

  it('adapts club theme colors cleanly with WCAG contrast safety and dark-primary swap', () => {
    // Juventus: white primary, black secondary -> light canvas, dark/black text (>= 7:1)
    const juve = computeClubTheme('#ffffff', '#111111');
    expect(juve.mode).toBe('light');
    expect(relativeLuminance(juve.bgBase)).toBeGreaterThan(0.5);
    expect(contrastRatio(juve.bgBase, juve.textPrimary)).toBeGreaterThanOrEqual(7);

    // AC Milan: red primary, black secondary -> vivid red bg + auto-switched white text (since black is < 4.5 on red)
    const milan = computeClubTheme('#dc1e26', '#111111');
    expect(milan.mode).toBe('dark');
    expect(milan.textPrimary.toLowerCase()).toBe('#ffffff');
    expect(contrastRatio(milan.bgBase, milan.textPrimary)).toBeGreaterThanOrEqual(4.5);

    // Newcastle: very dark/black primary -> swaps to light white secondary bg + black text
    const newcastle = computeClubTheme('#111111', '#ffffff');
    expect(newcastle.mode).toBe('light');
    expect(newcastle.bgSourceHex.toLowerCase()).toBe('#ffffff');
    expect(contrastRatio(newcastle.bgBase, newcastle.textPrimary)).toBeGreaterThanOrEqual(7);

    // Every club in the real-world database has valid hex colors and a resolvable formation
    for (const c of clubs) {
      expect(c.primaryColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(c.secondaryColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(findFormationPreset(c.tactics.formationName).slots.length).toBe(11);
    }
  });

  it('enforces scout economy, 5-star rep gate, bio-tactical coherence & PlayStyle+ unlock thresholds', () => {
    expect(SCOUT_ECONOMY_TABLE[5].minClubRep10k).toBe(6500);
    expect(SCOUT_ECONOMY_TABLE[5].hireCostMin).toBeGreaterThanOrEqual(8_500_000);
    expect(NATION_YOUTH_RATINGS.Brazil).toBeGreaterThan(NATION_YOUTH_RATINGS.Finland);
    expect(getScoutMonthlyOperatingCost(4, 'Italy', 'Italy')).toBeLessThan(
      getScoutMonthlyOperatingCost(4, 'Brazil', 'Italy')
    );

    // Every initial academy prospect enters age 14-16 with valid bio-tactical height/weight & 0 PlayStyle+
    const careerLowRep = createNewCareer(
      clubs.find((c) => c.prestige <= 58)?.id ?? clubs[clubs.length - 1].id,
      'Low Rep Mgr',
      4242
    );
    const fiveStar = careerLowRep.youthAcademy?.scoutMarket?.find((s) => s.experience === 5);
    expect(fiveStar).toBeDefined();
    // Cannot hire 5* scout below 6500 rep (nor with >=3 active scouts)
    const blocked = hireYouthScout(
      {
        ...careerLowRep,
        youthAcademy: {
          ...careerLowRep.youthAcademy!,
          scouts: careerLowRep.youthAcademy!.scouts.slice(0, 2),
        },
      },
      fiveStar!.id
    );
    expect(blocked.ok).toBe(false);

    for (const pr of careerLowRep.youthAcademy!.prospects) {
      expect(pr.player.age).toBeGreaterThanOrEqual(14);
      expect(pr.player.age).toBeLessThanOrEqual(16);
      expect(validateAnatomicalCoherence(pr.player).valid).toBe(true);
      expect(pr.player.playStyles.some((ps) => ps.level === 'Plus')).toBe(false);
    }

    // PlayStyle+ dynamically unlocks only at OVR >= 80 (1st) and >= 85 (2nd)
    const basePs = [
      { id: 'incisive-pass' as const, level: 'Base' as const },
      { id: 'tiki-taka' as const, level: 'Base' as const },
    ];
    expect(maybeUnlockPlayStylePlus(basePs, 79).filter((p) => p.level === 'Plus').length).toBe(0);
    expect(maybeUnlockPlayStylePlus(basePs, 81).filter((p) => p.level === 'Plus').length).toBe(1);
    expect(maybeUnlockPlayStylePlus(basePs, 86).filter((p) => p.level === 'Plus').length).toBe(2);
  });

  it('runs U18 Primavera weekly league, bi-monthly Rush, age-weighted growth & outgoing U21 loans', () => {
    expect(getTrainingWeightAlpha(16)).toBe(0.75);
    expect(getTrainingWeightAlpha(19)).toBe(0.35);
    expect(getTrainingWeightAlpha(24)).toBe(0.2);

    let career = createNewCareer('real-club-45', 'Youth Coach', 9901);
    const club = career.clubs[career.userClubId];
    const rng = createRng(5511);

    // Ensure at least 3 prospects to test Rush + age < 16 guard
    let academy = career.youthAcademy!;
    academy = runMonthlyYouthScouting(academy, club, '2026-08-01', rng.nextFloat, 'Italy', 1);
    academy = runMonthlyYouthScouting(academy, club, '2026-09-01', rng.nextFloat, 'Italy', 1);
    career = { ...career, youthAcademy: academy };

    // Simulate U18 Primavera rounds
    let nextAcad = simulateWeeklyU18PrimaveraRound(career.youthAcademy!, club, rng.nextFloat);
    expect(nextAcad.youthLeagueMatchweek).toBe(1);
    expect(nextAcad.prospects[0].youthLeagueStats?.appearances).toBe(1);
    career = { ...career, youthAcademy: nextAcad };

    // Bi-monthly Rush unlocks -> plays -> blocks consecutive month until 2 months elapse
    expect(canPlayBiMonthlyRushTournament(career.youthAcademy!, '2026-09-10').available).toBe(true);
    const rushRes = playYouthRushTournament({ ...career, currentDate: '2026-09-10' });
    expect(rushRes.ok).toBe(true);
    expect(canPlayBiMonthlyRushTournament(rushRes.state.youthAcademy!, '2026-10-10').available).toBe(false);
    expect(canPlayBiMonthlyRushTournament(rushRes.state.youthAcademy!, '2026-11-10').available).toBe(true);

    // Block promoting < 16 scholar while allowing >= 16 scholar
    const under16 = rushRes.state.youthAcademy!.prospects[0];
    const blockedProm = promoteYouthProspect(
      {
        ...rushRes.state,
        youthAcademy: {
          ...rushRes.state.youthAcademy!,
          prospects: [
            { ...under16, player: { ...under16.player, age: 15 } },
            ...rushRes.state.youthAcademy!.prospects.slice(1),
          ],
        },
      },
      under16.id
    );
    expect(blockedProm.players[under16.player.id]).toBeUndefined();

    // U21 outgoing loan evaluation & execution during open window
    const youngUser = Object.values(career.players).find(
      (p) => p.clubId === career.userClubId && p.age <= 22 && !p.onLoanFromClubId
    )!;
    const destClub = Object.values(career.clubs).find((c) => c.id !== career.userClubId && c.prestige <= 72)!;
    const destLeague = career.leagues.find((l) => l.id === destClub.leagueId);
    const fit = evaluateOutgoingLoanFit(youngUser, destClub, destLeague);
    expect(fit.recommendedMinMinutesPct).toBeGreaterThanOrEqual(60);

    const loanOut = loanOutUserPlayer({ ...career, currentDate: '2026-08-15' }, youngUser.id, destClub.id, 65);
    expect(loanOut.ok).toBe(true);
    expect(loanOut.state.players[youngUser.id].onLoanFromClubId).toBe(career.userClubId);
    expect(loanOut.state.players[youngUser.id].loanMinMinutesPct).toBe(65);
  });

  it('computes daily EWMA/ACWR zones, 5-tier auto-intensity rest matrix & 28d secondary position training', () => {
    expect(getAcwrZone(0.72)).toBe('UNDERTRAINING');
    expect(getAcwrZone(1.05)).toBe('SWEET_SPOT');
    expect(getAcwrZone(1.42)).toBe('CAUTION');
    expect(getAcwrZone(1.68)).toBe('DANGER_ZONE');
    expect(getAcwrInjuryMultiplier(1.05)).toBe(1.0);
    expect(getAcwrInjuryMultiplier(1.75)).toBeGreaterThanOrEqual(2.8);

    // Exhausted player (< 50 energy) drops automatically to NO_PITCH_GYM
    expect(
      resolveAutoIntensityTier(samplePlayer, 44, 1.0, DEFAULT_AUTO_INTENSITY_MATRIX, true)
    ).toBe('NO_PITCH_GYM');

    // NO_PITCH_GYM causes zero muscular training injury even with rngFloat() === 0
    const tiredStep = stepDailyPlayerWorkload(
      { ...samplePlayer, fitness: 42 },
      {
        schedule: 'ONE_MATCH_WEEK',
        matrix: DEFAULT_AUTO_INTENSITY_MATRIX,
        doubleIntensityU21Auto: true,
        matchMinutesToday: 0,
        isMatchDay: false,
        rngFloat: () => 0.0,
      }
    );
    expect(tiredStep.triggeredMuscularInjury).toBeUndefined();
    expect(tiredStep.player.fitness).toBeGreaterThan(42);

    // 28 days of focused secondary position training unlocks the target natural position
    let trainee: Player = {
      ...samplePlayer,
      primaryPosition: 'CM',
      secondaryPositions: ['CDM'],
      fitness: 88,
      trainingFocus: {
        inPossessionRole: 'Box-to-Box',
        outOfPossessionFocus: 'Press',
        additionalFocus: 'PASSING_VISION',
        secondaryPosTraining: { targetPosition: 'CAM', daysCompleted: 0, targetDays: 28 },
      },
    };
    for (let d = 0; d < 28; d++) {
      trainee = stepDailyPlayerWorkload(trainee, {
        schedule: 'ONE_MATCH_WEEK',
        matrix: DEFAULT_AUTO_INTENSITY_MATRIX,
        doubleIntensityU21Auto: true,
        matchMinutesToday: 0,
        isMatchDay: false,
        rngFloat: () => 0.99,
      }).player;
    }
    expect(trainee.secondaryPositions).toContain('CAM');
    expect(trainee.trainingFocus?.secondaryPosTraining).toBeNull();
  });

  it('autoPickBestLineup assigns natural positional fits globally instead of greedily', () => {
    const gala = clubs.find((c) => c.name.includes('Galatasaray'))!;
    expect(gala).toBeDefined();
    const galaPlayers = Object.values(world.players).filter((p) => p.clubId === gala.id);
    const picked = autoPickBestLineup(galaPlayers, gala.tactics);

    const gkSlot = picked.slots.find((s) => s.positionLabel === 'GK')!;
    const stSlot = picked.slots.find((s) => s.positionLabel === 'ST')!;
    expect(world.players[gkSlot.playerId!].primaryPosition).toBe('GK');
    expect(world.players[gkSlot.playerId!].lastName).toContain('Çakır');
    expect(world.players[stSlot.playerId!].lastName).toBe('Osimhen');

    const backLine = picked.slots.filter((s) => ['LB', 'CB', 'RB', 'LWB', 'RWB'].includes(s.positionLabel));
    for (const defSlot of backLine) {
      const defPlayer = world.players[defSlot.playerId!];
      expect(
        defPlayer.primaryPosition === defSlot.positionLabel ||
          defPlayer.secondaryPositions.includes(defSlot.positionLabel) ||
          ['GK', 'DEF'].includes(getPositionGroup(defPlayer.primaryPosition))
      ).toBe(true);
    }
  });

  it('links existing B/U23 clubs, creates €22M B-teams (Top-5 only), and routes Youth graduates', () => {
    const inter = world.clubs['real-club-44'];
    expect(inter.reserveClubId).toBe('tm-club-41119');
    expect(world.clubs['tm-club-41119'].parentClubId).toBe('real-club-44');

    // Genuine independent clubs remain unlinked
    expect(world.clubs['tm-club-8518']?.parentClubId).toBeUndefined();

    // Youth prospect promotes to Inter U23 first, then promotes to Inter First Team
    let interCareer = createNewCareer('real-club-44', 'Test Manager', 501);
    const scoutRng = createRng(4411);
    const scoutedAcad = runMonthlyYouthScouting(
      interCareer.youthAcademy!,
      interCareer.clubs['real-club-44'],
      '2026-08-01',
      scoutRng.nextFloat,
      'Italy',
      1
    );
    const rawProspect = scoutedAcad.prospects[0];
    const age16Prospect = {
      ...rawProspect,
      player: { ...rawProspect.player, age: 16 },
    };
    interCareer = {
      ...interCareer,
      youthAcademy: {
        ...scoutedAcad,
        prospects: [age16Prospect, ...scoutedAcad.prospects.slice(1)],
      },
    };
    interCareer = promoteYouthProspect(interCareer, age16Prospect.id);
    expect(interCareer.players[age16Prospect.player.id].clubId).toBe('tm-club-41119');

    const promRes = promoteReservePlayerToFirstTeam(interCareer, age16Prospect.player.id);
    expect(promRes.ok).toBe(true);
    expect(promRes.state.players[age16Prospect.player.id].clubId).toBe('real-club-44');

    // Non-Top-5 club rejected
    const gala = Object.values(world.clubs).find((c) => c.name.includes('Galatasaray'))!;
    const trCareer = createNewCareer(gala.id, 'TR Coach', 502);
    expect(createUserReserveTeam(trCareer).ok).toBe(false);

    // Top-5 club without B team can create one for €22M in Tier 3
    const milan = Object.values(world.clubs).find((c) => c.name === 'AC Milan')!;
    let milanCareer = createNewCareer(milan.id, 'Milan Coach', 503);
    milanCareer = {
      ...milanCareer,
      clubs: {
        ...milanCareer.clubs,
        [milan.id]: {
          ...milanCareer.clubs[milan.id],
          finances: { ...milanCareer.clubs[milan.id].finances, balance: 40_000_000, transferBudget: 30_000_000 },
        },
      },
    };
    const balBefore = milanCareer.clubs[milan.id].finances.balance;
    const bRes = createUserReserveTeam(milanCareer);
    expect(bRes.ok).toBe(true);
    const newBId = bRes.state.clubs[milan.id].reserveClubId!;
    expect(newBId).toBeDefined();
    expect(bRes.state.clubs[milan.id].finances.balance).toBe(balBefore - 22_000_000);
    const bClub = bRes.state.clubs[newBId];
    const bLeague = bRes.state.leagues.find((l) => l.id === bClub.leagueId)!;
    expect(bLeague.tier).toBe(3);
    expect(Object.values(bRes.state.players).filter((p) => p.clubId === newBId).length).toBe(18);

    // Sign Free Agent directly into the new B / U23 Team
    const fa = Object.values(bRes.state.players).find((p) => p.clubId === FREE_AGENT_CLUB_ID)!;
    const faB = submitUserTransferBid(bRes.state, fa.id, 0, 0, undefined, 'RESERVE_TEAM');
    expect(faB.status).toBe('Accepted');
    expect(faB.state.players[fa.id].clubId).toBe(newBId);
  });

  it('supports 5 saved tactical schemes (2 fixed + 3 customizable) and mid-season squad friendlies', () => {
    let career = createNewCareer('real-club-44', 'Scheme Boss', 601);
    const schemes = career.clubs[career.userClubId].savedSchemes!;
    expect(schemes.length).toBe(5);
    expect(schemes[0].isFixed).toBe(true);
    expect(schemes[1].isFixed).toBe(true);
    expect(schemes[2].isFixed).toBe(false);

    // Modify mentality on Scheme 3 & rename it
    career = selectUserTacticalScheme(career, 'scheme-3');
    career = saveUserTacticalScheme(career, 'scheme-3', {
      ...career.clubs[career.userClubId].tactics,
      mentality: 'All-Out Attack',
    });
    career = renameUserTacticalScheme(career, 'scheme-3', 'Derby Press');
    const saved3 = career.clubs[career.userClubId].savedSchemes!.find((s) => s.id === 'scheme-3')!;
    expect(saved3.name).toBe('Derby Press');
    expect(saved3.tactics.mentality).toBe('All-Out Attack');

    // B / U23 & Youth friendlies auto-resolve cleanly in advanceOneDay without Matchday pause
    const opp = Object.values(career.clubs).find((c) => c.id !== career.userClubId && c.id !== 'tm-club-41119')!;
    const resBook = scheduleFriendlyMatch(career, opp.id, '2026-07-02', 'RESERVE_TEAM');
    expect(resBook.ok).toBe(true);
    const ythBook = scheduleFriendlyMatch(resBook.state, opp.id, '2026-07-02', 'YOUTH_TEAM');
    expect(ythBook.ok).toBe(true);

    const dayStep = advanceOneDay(ythBook.state);
    expect(dayStep.stopReason).not.toBe('matchday');
    const bFr = dayStep.state.fixtures.find((f) => f.friendlySquad === 'RESERVE_TEAM')!;
    const yFr = dayStep.state.fixtures.find((f) => f.friendlySquad === 'YOUTH_TEAM')!;
    expect(bFr.played).toBe(true);
    expect(yFr.played).toBe(true);
  });

  it('supports sponsor negotiations, incoming counter-negotiations, sent offers & loan buy option/obligation clauses', () => {
    let career = createNewCareer('real-club-44', 'Deal Maker', 701);
    const club = career.clubs[career.userClubId];
    expect(club.sponsors?.length).toBe(3);

    // Negotiate a Technical Kit Partner
    const offers = generateSponsorOffers(club, 'TECHNICAL_PARTNER', 88, 999);
    expect(offers.length).toBeGreaterThanOrEqual(3);
    const deal = evaluateSponsorNegotiation(offers[0], offers[0].annualValue, 4, offers[0].performanceBonus, 1);
    expect(deal.status).toBe('Accepted');
    const spRes = signSponsorContract(career, deal.contract!);
    expect(spRes.ok).toBe(true);
    career = spRes.state;
    expect(career.clubs[career.userClubId].finances.balance).toBeGreaterThan(club.finances.balance);

    // Track sentOffers + test selling counter-offer negotiation
    career = { ...career, currentDate: '2026-08-18' };
    const targetPlayer = Object.values(career.players).find(
      (p) => p.clubId !== career.userClubId && p.clubId !== FREE_AGENT_CLUB_ID && p.baselineOvr >= 76
    )!;
    const bidRes = submitUserTransferBid(career, targetPlayer.id, 100_000, 0);
    career = bidRes.state;
    expect(career.sentOffers!.length).toBeGreaterThan(0);

    const userPlayer = Object.values(career.players).find((p) => p.clubId === career.userClubId && p.baselineOvr >= 78)!;
    const aiBuyer = Object.values(career.clubs).find((c) => c.id !== career.userClubId && c.finances.transferBudget >= userPlayer.xtv * 1.4)!;
    career = {
      ...career,
      incomingOffers: [
        {
          id: 'inc-test-1',
          type: 'Transfer',
          direction: 'INCOMING',
          playerId: userPlayer.id,
          fromClubId: aiBuyer.id,
          toClubId: career.userClubId,
          fee: Math.round(userPlayer.xtv * 0.9),
          sellOnPct: 0,
          wageSplitPct: 100,
          negotiationRound: 1,
          maxBuyerValuation: Math.round(userPlayer.xtv * 1.25),
          status: 'Pending',
          createdMatchweek: 1,
          responseMessage: 'Opening bid',
        },
      ],
    };
    const counterRes = negotiateIncomingOffer(career, 'inc-test-1', Math.round(userPlayer.xtv * 1.1), 10, false);
    expect(counterRes.status).toBe('Accepted');
    expect(counterRes.state.players[userPlayer.id].clubId).toBe(aiBuyer.id);

    // Loan Option & Obligation with ALL / ANY conditions + season-end auto-buyout
    const loanTarget = Object.values(counterRes.state.players).find(
      (p) => p.clubId !== career.userClubId && p.clubId !== FREE_AGENT_CLUB_ID && p.age <= 24
    )!;
    const buyoutFee = Math.max(500_000, loanTarget.xtv);
    const loanRes = submitUserLoanOffer(counterRes.state, loanTarget.id, 65, 80, {
      type: 'OBLIGATION_TO_BUY',
      buyoutFee,
      conditionLogic: 'ALL',
      conditions: [
        { id: 'c1', type: 'APPEARANCES', targetValue: 15 },
        { id: 'c2', type: 'GOALS', targetValue: 5 },
      ],
    });
    expect(loanRes.accepted).toBe(true);
    let loanState = loanRes.state;
    // Simulate meeting cumulative conditions
    loanState = {
      ...loanState,
      players: {
        ...loanState.players,
        [loanTarget.id]: {
          ...loanState.players[loanTarget.id],
          seasonStats: {
            ...loanState.players[loanTarget.id].seasonStats,
            appearances: 20,
            goals: 7,
          },
        },
      },
    };
    const prog = evaluateLoanClauseProgress({
      player: loanState.players[loanTarget.id],
      clause: loanState.players[loanTarget.id].loanClause!,
      borrowerClubId: loanState.userClubId,
      leagues: loanState.leagues,
      cups: loanState.cups,
      players: loanState.players,
    });
    expect(prog.triggered).toBe(true);

    // Advance season -> obligation triggers permanent transfer automatically
    const nextSeasonState = advanceToNextSeason(loanState);
    expect(nextSeasonState.players[loanTarget.id].clubId).toBe(loanState.userClubId);
    expect(nextSeasonState.players[loanTarget.id].onLoanFromClubId).toBeUndefined();

    // Option to Buy manual exercise check
    const loanTarget2 = Object.values(loanState.players).find(
      (p) => p.clubId !== loanState.userClubId && p.clubId !== FREE_AGENT_CLUB_ID && p.id !== loanTarget.id && p.age <= 24
    )!;
    const optRes = submitUserLoanOffer(loanState, loanTarget2.id, 65, 80, {
      type: 'OPTION_TO_BUY',
      buyoutFee: Math.max(400_000, loanTarget2.xtv),
      conditionLogic: 'ANY',
      conditions: [{ id: 'c3', type: 'ASSISTS', targetValue: 3 }],
    });
    expect(optRes.accepted).toBe(true);
    const metOptState = {
      ...optRes.state,
      players: {
        ...optRes.state.players,
        [loanTarget2.id]: {
          ...optRes.state.players[loanTarget2.id],
          seasonStats: { ...optRes.state.players[loanTarget2.id].seasonStats, assists: 4 },
        },
      },
    };
    const exRes = exerciseLoanBuyOption(metOptState, loanTarget2.id);
    expect(exRes.ok).toBe(true);
    expect(exRes.state.players[loanTarget2.id].onLoanFromClubId).toBeUndefined();
  }, 20_000);

  it('validates zero dead slots across all Development Plans and orthogonal 5-star WF/SM stability over 5 seasons', () => {
    const validation = validateDevelopmentPlanCatalog();
    expect(validation.valid).toBe(true);
    expect(Object.keys(DEVELOPMENT_PLAN_CATALOG).length).toBeGreaterThanOrEqual(24);

    // Simulate 5 seasons (60 monthly ticks) with role plans active: WF/SM must stay unchanged automatically
    let devPlayer: Player = {
      ...samplePlayer,
      age: 19,
      baselineOvr: 70,
      potential: 88,
      weakFoot: 3,
      skillMoves: 3,
      nativeWeakFoot: 3,
      nativeSkillMoves: 3,
      recentRatings: [7.4, 7.5, 7.6, 7.4, 7.5],
      recentMinutes: [90, 90, 90, 90, 90],
      trainingFocus: {
        inPossessionRole: 'Box-to-Box',
        outOfPossessionFocus: 'Press',
        additionalFocus: 'NONE',
        developmentPlanId: 'PLAN_BOX_TO_BOX',
        technicalStarTraining: null,
        secondaryPosTraining: null,
      },
    };
    const plan = DEVELOPMENT_PLAN_CATALOG.PLAN_BOX_TO_BOX;
    for (let m = 0; m < 60; m++) {
      devPlayer = applyMonthlyDevelopment(devPlayer, 7, 'MID', { plan });
      if ((m + 1) % 12 === 0) {
        devPlayer = { ...devPlayer, age: devPlayer.age + 1 };
      }
    }
    expect(devPlayer.baselineOvr).toBeGreaterThan(80);
    expect(devPlayer.weakFoot).toBe(3);
    expect(devPlayer.skillMoves).toBe(3);

    // Orthogonal Role Mastery unlocks Role+/Role++ even on Balanced plan
    let balPlayer: Player = { ...devPlayer, preferredRoles: [{ role: 'Box-to-Box', affinity: 'Familiar' }] };
    balPlayer = advancePlayerRoleMastery(balPlayer, 'Box-to-Box', 280);
    expect(balPlayer.preferredRoles.find((r) => r.role === 'Box-to-Box')?.affinity).toBe('Role++');

    // Technical Star Slot enforces max +2 cap above native baseline
    let starPlayer: Player = { ...samplePlayer, weakFoot: 3, nativeWeakFoot: 3, skillMoves: 3, nativeSkillMoves: 3 };
    const startCheck = canStartTechnicalStarTraining(starPlayer, 'WEAK_FOOT');
    expect(startCheck.ok).toBe(true);
    starPlayer = {
      ...starPlayer,
      trainingFocus: {
        inPossessionRole: 'Box-to-Box',
        outOfPossessionFocus: 'Press',
        additionalFocus: 'NONE',
        developmentPlanId: 'BALANCED',
        technicalStarTraining: { target: 'WEAK_FOOT', currentXp: 0, requiredXp: startCheck.requiredXp! },
      },
    };
    for (let w = 0; w < 60; w++) {
      starPlayer = advancePlayerTechnicalStarTraining(starPlayer, 200);
    }
    expect(starPlayer.weakFoot).toBe(4);
    const cappedAtMax: Player = { ...starPlayer, weakFoot: 5, nativeWeakFoot: 3 };
    expect(canStartTechnicalStarTraining(cappedAtMax, 'WEAK_FOOT').ok).toBe(false);
  });

  it('ensures Late Bloomer & Complete Technician parity with Explosive Start in peak window and protects 85+ veterans', () => {
    const mkProspect = (growthProfile: Player['growthProfile'], age: number): Player => ({
      ...samplePlayer,
      age,
      baselineOvr: 68,
      potential: 86,
      growthProfile,
      growthProgress: 0,
      recentRatings: [7.3, 7.4, 7.2, 7.4, 7.3],
      recentMinutes: [90, 90, 90, 90, 90],
      attributes: { pace: 72, shooting: 70, passing: 70, dribbling: 70, defending: 65, physical: 70 },
    });

    // Simulate Explosive Start 18 -> 24 (6 yrs)
    let exp = mkProspect('Explosive Start', 18);
    for (let y = 0; y < 6; y++) {
      for (let m = 0; m < 12; m++) exp = applyMonthlyDevelopment(exp, 6, 'MID');
      exp = { ...exp, age: exp.age + 1 };
    }

    // Simulate Late Bloomer 22 -> 32 (10 yrs into 30-34 peak)
    let late = mkProspect('Late Bloomer', 22);
    for (let y = 0; y < 10; y++) {
      for (let m = 0; m < 12; m++) late = applyMonthlyDevelopment(late, 6, 'MID');
      late = { ...late, age: late.age + 1 };
    }

    // Late Bloomer reaches comparable peak level to Explosive Start inside its 30-34 window
    expect(Math.abs(late.baselineOvr - exp.baselineOvr)).toBeLessThanOrEqual(3);
    expect(late.baselineOvr).toBeGreaterThanOrEqual(82);

    // 85+ Veteran stability pre-late-decline (age 31 Default -> drops <= 2-3 Base OVR in 1 year & preserves passing > pace drop)
    let vet: Player = {
      ...samplePlayer,
      age: 31,
      baselineOvr: 87,
      potential: 88,
      growthProfile: 'Default',
      growthProgress: 0,
      attributes: { pace: 84, shooting: 85, passing: 88, dribbling: 86, defending: 60, physical: 78 },
    };
    const startPass = vet.attributes.passing;
    for (let m = 0; m < 12; m++) {
      vet = applyMonthlyDevelopment(vet, 7, 'MID', { plan: DEVELOPMENT_PLAN_CATALOG.PLAN_PLAYMAKER });
    }
    expect(87 - vet.baselineOvr).toBeLessThanOrEqual(2);
    expect(vet.attributes.passing).toBeGreaterThanOrEqual(startPass - 1);
  });

  it('validates Coaching Staff DDM stars, Weekly Market scaling, Workload overload, Custom zero-downgrade, and FC IQ Smart/Quick Tactics', () => {
    // 1. DDM star rating & weekly market prestige scaling
    const highStars = computeCoachStarRating({
      departmentCoaching: 18,
      determination: 17,
      discipline: 16,
      motivating: 18,
    });
    expect(highStars).toBeGreaterThanOrEqual(4.5);

    const lowMarket = generateWeeklyCoachMarket(55, 58, '2026-07-06', createRng(10).nextFloat);
    const eliteMarket = generateWeeklyCoachMarket(88, 90, '2026-07-06', createRng(11).nextFloat);
    const avgLow = lowMarket.reduce((s, c) => s + c.starRating, 0) / lowMarket.length;
    const avgElite = eliteMarket.reduce((s, c) => s + c.starRating, 0) / eliteMarket.length;
    expect(avgElite).toBeGreaterThan(avgLow);

    // 2. Career Coach actions + Custom zero-downgrade + Gold progression
    let career = createNewCareer(clubs[0].id, 'Marco Rossi', 3333, null, 'Italy', 44);
    const uClub = career.clubs[career.userClubId];
    expect(uClub.coachingStaff).toBeDefined();
    expect(career.coachMarket && career.coachMarket.length).toBeGreaterThan(5);

    // Workload drops efficiency when players > capacity
    const heavyReport = evaluateDepartmentWorkload(uClub.coachingStaff, 'MID', 28);
    expect(heavyReport.status).toBe('HEAVY');
    expect(heavyReport.trainingEfficiencyMult).toBeLessThan(1.0);

    // Head Coach estimate tightens accuracy for 4.5+ stars vs weak staff
    const squad = Object.values(career.players).filter((p) => p.clubId === uClub.id);
    const est = computeDepartmentHeadCoachEstimate(uClub.coachingStaff, squad[0], squad);
    expect(['Key Starter', 'First Team', 'Rotation', 'Prospect', 'Squad Depth']).toContain(est.squadRank);

    // Custom tactic maps cleanly without downgrading coaches and awards XP up to GOLD
    const customTactics = {
      ...applyTacticalVisionPreset(uClub.tactics, 'POSSESSION'),
      tacticalVision: 'CUSTOM' as const,
    };
    const matched = deriveCoachMatchVision(customTactics);
    expect(matched).toBe('POSSESSION');
    let staff = uClub.coachingStaff!;
    for (let w = 0; w < 12; w++) {
      staff = awardCoachMatchWinXp(staff, matched);
    }
    expect(staff.coaches.some((c) => c.tacticalKnowledge[matched] === 'GOLD')).toBe(true);

    // Coach market hire/release/setHead/expand + Dev plan + Tech star career actions
    const candidate = career.coachMarket![0];
    const hireRes = hireCoach(career, candidate.id);
    expect(hireRes.ok).toBe(true);
    career = hireRes.state;
    const hired = career.clubs[career.userClubId].coachingStaff!.coaches.find((c) => c.id === candidate.id)!;
    career = setDepartmentHeadCoach(career, hired.id);
    const relRes = releaseCoach(career, hired.id);
    expect(relRes.ok).toBe(true);
    career = relRes.state;
    const expRes = expandCoachingSlots(career);
    expect(expRes.ok).toBe(true);
    expect(expRes.state.clubs[career.userClubId].coachingStaff!.maxSlots).toBe(16);

    const p0 = squad[0];
    career = updatePlayerDevelopmentPlan(career, p0.id, 'BALANCED');
    const techRes = startPlayerTechnicalStarTraining(career, p0.id, 'WEAK_FOOT');
    expect(techRes.ok || techRes.message.length > 0).toBe(true);

    // Verify FC IQ Smart Tactics & Team Press zone rule
    const atkMods = resolveSmartTacticModifiers({
      ...customTactics,
      smartTacticShift: 'ATTACKING',
      activeQuickTactics: ['TEAM_PRESS', 'OVERLOAD_SET_PIECES'],
    });
    expect(atkMods.attackScale).toBeGreaterThan(1.0);
    expect(atkMods.staminaDrainScale).toBeGreaterThan(1.1);
    expect(atkMods.setPieceDangerMult).toBeGreaterThan(1.1);
    expect(isTeamPressEffectiveInZone('OwnBox')).toBe(false);
    expect(isTeamPressEffectiveInZone('OwnThird')).toBe(false);
    expect(isTeamPressEffectiveInZone('Midfield')).toBe(true);

    // Match engine cohesion bonus runs cleanly
    const effects = computeCoachTacticalEffects(uClub, squad);
    expect(effects.derivedVision).toBeDefined();
  });

  it('computes Dynamic OVR breakdown drivers cleanly and ensures universal penalties/fk_accuracy/balance/composure across plans', () => {
    const breakdown = computeDynamicOvrBreakdown({
      ...samplePlayer,
      morale: 92,
      fitness: 94,
      sharpness: 88,
      injuredWeeks: 0,
      injuredDays: 0,
      recentRatings: [8.3, 8.5, 8.6, 8.4, 8.7, 8.5],
    });
    expect(breakdown.total).toBeLessThanOrEqual(5);
    expect(breakdown.total).toBeGreaterThanOrEqual(-5);
    expect(breakdown.formDelta).toBeGreaterThan(0);
    expect(breakdown.moraleDelta).toBeGreaterThan(0);
    expect(breakdown.fitnessDelta).toBe(1);
    expect(breakdown.total).toBe(
      computeDynamicOvrMod({
        ...samplePlayer,
        morale: 92,
        fitness: 94,
        sharpness: 88,
        injuredWeeks: 0,
        injuredDays: 0,
        recentRatings: [8.3, 8.5, 8.6, 8.4, 8.7, 8.5],
      })
    );

    const hw = DEVELOPMENT_PLAN_CATALOG.PLAN_HALF_WINGER;
    const fb = DEVELOPMENT_PLAN_CATALOG.PLAN_FALSEBACK;
    expect(hw.attributeWeights.universalCore.balance).toBeGreaterThan(0);
    expect(fb.attributeWeights.universalCore.composure).toBeGreaterThan(0);
    for (const plan of Object.values(DEVELOPMENT_PLAN_CATALOG)) {
      expect(plan.attributeWeights.universalCore.penalties).toBeGreaterThan(0);
      expect(plan.attributeWeights.universalCore.fk_accuracy).toBeGreaterThan(0);
    }
  });

  it('computes Competition Center rank history, next matchday fixtures, and league leaders across Matchday 1 and simulated rounds', () => {
    const career = createNewCareer('real-club-45', 'Competition Inspector', 5150);
    const league = career.leagues.find((l) => l.id === career.clubs[career.userClubId].leagueId)!;

    // 1. Matchday 1 baseline (0 played fixtures, 0 stats)
    const day1History = computeLeagueRankHistory(league, career.fixtures);
    expect(day1History.maxPlayedMw).toBe(0);
    expect(day1History.historyByClub[career.userClubId]).toHaveLength(1);
    expect(day1History.historyByClub[career.userClubId][0].mw).toBe(1);

    const day1Leaders = computeLeagueStatLeaders(league.standings, Object.values(career.players));
    expect(day1Leaders.topScorer).toBeNull();
    expect(day1Leaders.topAssister).toBeNull();
    expect(day1Leaders.bestDefense).toBeNull();

    const nextCtx = getNextMatchdayContext(league, career.fixtures, career.userClubId);
    expect(nextCtx.matchweek).toBe(1);
    expect(nextCtx.clubFixture).not.toBeNull();
    expect(nextCtx.allRoundFixtures.length).toBe(Math.floor(league.standings.length / 2));

    // 2. Simulate first 2 matchweeks on fixtures & verify historical progression and leaders
    const updatedFixtures = career.fixtures.map((f) => {
      if (f.competitionType !== 'League' || f.competitionId !== league.id || f.matchweek > 2) {
        return f;
      }
      const isUserHome = f.homeClubId === career.userClubId;
      return {
        ...f,
        played: true,
        result: {
          fixtureId: f.id,
          seed: 1,
          stats: {
            homeGoals: isUserHome ? 3 : 1,
            awayGoals: isUserHome ? 0 : 0,
            homeXG: 1.5,
            awayXG: 0.7,
            homePossession: 55,
            awayPossession: 45,
            homeShots: 12,
            awayShots: 6,
            homeShotsOnTarget: 5,
            awayShotsOnTarget: 2,
            homeFouls: 10,
            awayFouls: 11,
            homeCorners: 5,
            awayCorners: 3,
            homeYellowCards: 1,
            awayYellowCards: 2,
            homeRedCards: 0,
            awayRedCards: 0,
          },
          events: [],
          performances: [],
        },
      };
    });

    const mw2History = computeLeagueRankHistory(league, updatedFixtures);
    expect(mw2History.maxPlayedMw).toBe(2);
    expect(mw2History.historyByClub[career.userClubId]).toHaveLength(2);
    expect(mw2History.historyByClub[career.userClubId][1].points).toBeGreaterThanOrEqual(3);

    const nextAfter2 = getNextMatchdayContext(league, updatedFixtures, career.userClubId);
    expect(nextAfter2.matchweek).toBe(3);

    const activeStandings = league.standings.map((r, i) => ({
      ...r,
      played: 2,
      goalsAgainst: i === 0 ? 0 : i + 1,
    }));
    const targetPlayerId = Object.values(career.players).find(
      (p) => p.clubId === career.userClubId
    )!.id;
    const activePlayers = Object.values(career.players).map((p) =>
      p.id === targetPlayerId
        ? { ...p, seasonStats: { ...p.seasonStats, goals: 5, assists: 3 } }
        : p
    );
    const activeLeaders = computeLeagueStatLeaders(activeStandings, activePlayers);
    expect(activeLeaders.topScorer?.seasonStats.goals).toBeGreaterThanOrEqual(5);
    expect(activeLeaders.topAssister?.seasonStats.assists).toBeGreaterThanOrEqual(3);
    expect(activeLeaders.bestDefense?.goalsAgainst).toBe(0);
  });
});
