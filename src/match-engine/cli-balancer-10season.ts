import { simulateWeeklyU18PrimaveraRound } from '../core-domain/academy-ecosystem';
import {
  DEVELOPMENT_PLAN_CATALOG,
  advancePlayerTechnicalStarTraining,
  canStartTechnicalStarTraining,
  validateDevelopmentPlanCatalog,
} from '../core-domain/development-plans';
import { applyMonthlyDevelopment } from '../core-domain/growth';
import {
  createInitialYouthAcademy,
  runMonthlyYouthScouting,
} from '../core-domain/spawning';
import {
  DEFAULT_AUTO_INTENSITY_MATRIX,
  createInitialPlayerWorkload,
  stepDailyPlayerWorkload,
} from '../core-domain/training-workload';
import { Club, Player, YouthAcademyState, getPositionGroup } from '../core-domain/types';
import {
  getDivisionFirstTeamReadinessOvr,
  validateAnatomicalCoherence,
} from '../core-domain/youth-scouting';
import { createNewCareer } from '../career-engine/career-bootstrap';
import { createRng } from './prng';

function main() {
  const startMs = performance.now();
  const rng = createRng(20271209);
  const career = createNewCareer('real-club-45', 'Balancer Validator', 20271209);
  const t1 = Object.values(career.clubs).filter((c) => career.leagues.find((l) => l.id === c.leagueId)?.tier === 1).slice(0, 4);
  const t2 = Object.values(career.clubs).filter((c) => career.leagues.find((l) => l.id === c.leagueId)?.tier === 2).slice(0, 4);
  const t3 = Object.values(career.clubs).filter((c) => career.leagues.find((l) => l.id === c.leagueId)?.tier === 3).slice(0, 4);
  const sampleClubs = [...t1, ...t2, ...t3];

  console.log('\n=== PITCHBOSS 27 10-SEASON YOUTH, TRAINING & ACWR BALANCER ===');

  // ── 1 & 4. 10-Season Academy Intake Conversion (target 10% - 18%) & Anatomical Coherence ──
  const graduates: { player: Player; readinessOvr: number }[] = [];
  let anatomicalChecks = 0;
  let anatomicalViolations = 0;

  for (let s = 1; s <= 10; s++) {
    const club: Club = sampleClubs[(s - 1) % sampleClubs.length];
    const league = career.leagues.find((l) => l.id === club.leagueId);
    const tier: 1 | 2 | 3 = league?.tier ?? 1;
    const readinessOvr = getDivisionFirstTeamReadinessOvr(tier);

    // Realistic mix of 2* and 3* youth scouts scouting cohort intakes each season
    let academy: YouthAcademyState = createInitialYouthAcademy(
      club,
      `${2025 + s}-07-01`,
      rng.nextFloat,
      league?.country ?? 'Italy'
    );
    academy = {
      ...academy,
      scouts: academy.scouts.map((sc, idx) => ({
        ...sc,
        experience: idx === 0 ? 3 : 2,
        judgement: idx === 0 ? 3 : 2,
      })),
    };

    for (let m = 1; m <= 10; m++) {
      academy = runMonthlyYouthScouting(
        academy,
        club,
        `${2025 + s}-${String(m).padStart(2, '0')}-01`,
        rng.nextFloat,
        league?.country ?? 'Italy',
        s
      );
      for (let w = 0; w < 3; w++) {
        academy = simulateWeeklyU18PrimaveraRound(academy, club, rng.nextFloat);
      }
    }

    // Track each prospect through age 21 development (up to U21 reserve / rotational pro)
    for (const pr of academy.prospects) {
      anatomicalChecks += 1;
      const anat = validateAnatomicalCoherence(pr.player);
      if (!anat.valid) anatomicalViolations += 1;

      let devPlayer: Player = { ...pr.player };
      const yearsTo21 = Math.max(2, 21 - devPlayer.age);
      for (let y = 0; y < yearsTo21; y++) {
        const currentAge = devPlayer.age + y;
        const avgSeniorMins =
          currentAge <= 17
            ? 0
            : currentAge === 18
              ? devPlayer.baselineOvr >= readinessOvr - 6
                ? 220
                : 80
              : devPlayer.baselineOvr >= readinessOvr - 4
                ? 320
                : 110;
        devPlayer = {
          ...devPlayer,
          age: currentAge,
          recentMinutes: [avgSeniorMins, avgSeniorMins, avgSeniorMins, avgSeniorMins],
          recentRatings: [6.7, 6.8, 6.6, 6.7],
        };
        for (let m = 0; m < 10; m++) {
          devPlayer = applyMonthlyDevelopment(
            devPlayer,
            club.infrastructure.trainingLevel,
            getPositionGroup(devPlayer.primaryPosition),
            { u21MonthlyMinutes: currentAge >= 18 ? 180 : 0 }
          );
        }
      }
      graduates.push({ player: devPlayer, readinessOvr });
    }
  }

  const readyCount = graduates.filter((g) => g.player.baselineOvr >= g.readinessOvr).length;
  const conversionRate = graduates.length > 0 ? readyCount / graduates.length : 0;

  // ── 2. Guaranteed-Minutes Loans vs Unused Bench Peers ────────────────────────────────────
  const baseYoungsters = Object.values(career.players)
    .filter((p) => p.age <= 20 && p.potential >= p.baselineOvr + 6)
    .slice(0, 24);
  let loanedGainSum = 0;
  let benchGainSum = 0;
  for (const baseP of baseYoungsters) {
    let loaned: Player = {
      ...baseP,
      age: 19,
      baselineOvr: 64,
      potential: 84,
      growthProgress: 0,
      recentMinutes: [85, 90, 82, 90, 88, 90],
      recentRatings: [6.8, 7.0, 6.9, 6.7, 7.1, 6.8],
    };
    let benched: Player = {
      ...baseP,
      age: 19,
      baselineOvr: 64,
      potential: 84,
      growthProgress: 0,
      recentMinutes: [0, 12, 0, 10, 0, 8],
      recentRatings: [6.3, 6.2, 6.4],
    };
    for (let m = 0; m < 9; m++) {
      loaned = applyMonthlyDevelopment(loaned, 6, getPositionGroup(loaned.primaryPosition));
      benched = applyMonthlyDevelopment(benched, 6, getPositionGroup(benched.primaryPosition));
    }
    loanedGainSum += loaned.baselineOvr - 64;
    benchGainSum += benched.baselineOvr - 64;
  }
  const avgLoanGain = loanedGainSum / Math.max(1, baseYoungsters.length);
  const avgBenchGain = benchGainSum / Math.max(1, baseYoungsters.length);

  // ── 3. ACWR + EWMA Muscular Injury Distribution (26-man rotated squad vs >1.5 overplayed) ─
  const squad26 = Object.values(career.players)
    .filter((p) => p.clubId === career.userClubId)
    .concat(Object.values(career.players).filter((p) => p.clubId !== career.userClubId))
    .slice(0, 26)
    .map((p) => ({
      ...p,
      injuredDays: 0,
      injuredWeeks: 0,
      fitness: 92,
      workload: createInitialPlayerWorkload(p),
    }));

  let sweetSpotExposureDays = 0;
  let sweetSpotMuscularInjuries = 0;
  let concurrentInjuredSum = 0;
  const totalDays = 280;

  // Rotated 26-man squad over 280 days (~45 matches every 6 days, 11 starters + 4 subs rotated)
  const rotatedSquad: Player[] = squad26.map((p) => ({ ...p }));
  for (let d = 0; d < totalDays; d++) {
    const isMatchDay = d % 6 === 3;
    const activeFit = rotatedSquad
      .filter((p) => (p.injuredDays ?? 0) === 0)
      .sort((a, b) => b.fitness - a.fitness)
      .slice(0, 15);
    const playedToday = new Map<string, number>();
    if (isMatchDay) {
      activeFit.forEach((p, idx) => playedToday.set(p.id, idx < 11 ? 78 : 25));
    }

    let injuredTodayCount = 0;
    for (let i = 0; i < rotatedSquad.length; i++) {
      const mins = playedToday.get(rotatedSquad[i].id) ?? 0;
      const res = stepDailyPlayerWorkload(rotatedSquad[i], {
        schedule: 'ONE_MATCH_WEEK',
        matrix: DEFAULT_AUTO_INTENSITY_MATRIX,
        doubleIntensityU21Auto: true,
        matchMinutesToday: mins,
        isMatchDay,
        rngFloat: rng.nextFloat,
      });
      rotatedSquad[i] = res.player;
      const acwr = res.player.workload?.acwr ?? 1.0;
      if (acwr >= 0.8 && acwr <= 1.3) {
        sweetSpotExposureDays += 1;
        if (res.triggeredMuscularInjury) sweetSpotMuscularInjuries += 1;
      }
      if ((res.player.injuredDays ?? 0) > 0) injuredTodayCount += 1;
    }
    concurrentInjuredSum += injuredTodayCount;
  }

  // Overplayed danger-zone cohort: alternating light recovery weeks followed by acute congested 90m spikes -> sustained ACWR > 1.50
  const dangerCohort: Player[] = squad26.slice(0, 14).map((p) => ({
    ...p,
    fitness: 62,
    workload: {
      ...createInitialPlayerWorkload(p),
      ewmaAcute7d: 320,
      ewmaChronic28d: 185,
      acwr: 1.73,
      acwrZone: 'DANGER_ZONE' as const,
    },
  }));
  let dangerExposureDays = 0;
  let dangerMuscularInjuries = 0;
  const heavyMatrix = {
    below50: 'HALF' as const,
    from50To64: 'NORMAL' as const,
    from65To79: 'DOUBLE' as const,
    from80To91: 'DOUBLE' as const,
    from92Up: 'DOUBLE' as const,
  };
  for (let d = 0; d < totalDays; d++) {
    const cycleDay = d % 28;
    // Days 0-17 light base (keeps chronic ~180-220); Days 18-27 congested fixture spike (pushes ACWR > 1.50)
    const inSpikeBlock = cycleDay >= 18;
    const isCongestedMatch = inSpikeBlock && (cycleDay % 2 === 0);
    for (let i = 0; i < dangerCohort.length; i++) {
      const p = dangerCohort[i];
      const injured = (p.injuredDays ?? 0) > 0;
      const mins = inSpikeBlock ? (isCongestedMatch && !injured ? 90 : 0) : 0;
      const res = stepDailyPlayerWorkload(
        inSpikeBlock
          ? p
          : {
              ...p,
              fitness: 72,
              workload: {
                ...(p.workload ?? createInitialPlayerWorkload(p)),
                ewmaAcute7d: 145,
                ewmaChronic28d: Math.min(200, p.workload?.ewmaChronic28d ?? 190),
              },
            },
        {
          schedule: inSpikeBlock ? 'ZERO_MATCH_WEEK' : 'TWO_MATCH_WEEK',
          matrix: inSpikeBlock
            ? heavyMatrix
            : {
                below50: 'RECOVERY',
                from50To64: 'RECOVERY',
                from65To79: 'RECOVERY',
                from80To91: 'RECOVERY',
                from92Up: 'RECOVERY',
              },
          doubleIntensityU21Auto: false,
          matchMinutesToday: mins,
          isMatchDay: isCongestedMatch,
          rngFloat: rng.nextFloat,
        }
      );
      dangerCohort[i] = res.player;
      if ((res.player.workload?.acwr ?? 1) > 1.5) {
        dangerExposureDays += 1;
        if (res.triggeredMuscularInjury) dangerMuscularInjuries += 1;
      }
    }
  }

  const sweetRatePer1k =
    (sweetSpotMuscularInjuries / Math.max(1, sweetSpotExposureDays)) * 1000;
  const dangerRatePer1k =
    (dangerMuscularInjuries / Math.max(1, dangerExposureDays)) * 1000;
  const avgConcurrentInjured = concurrentInjuredSum / totalDays;

  // ── 5. Development Plans Zero Dead Slots (Research Report §5) ────────────────────────────
  const devPlanCheck = validateDevelopmentPlanCatalog();
  const planCount = Object.keys(DEVELOPMENT_PLAN_CATALOG).length;

  // ── 6. 5-Season 5★ WF/SM League Share Stability (<= +5.0% delta over 60 months) ────────
  const cohort30 = Object.values(career.players)
    .filter((p) => p.primaryPosition !== 'GK')
    .slice(0, 30)
    .map((p, idx) => ({
      ...p,
      weakFoot: (idx % 3 === 0 ? 4 : 3) as 1 | 2 | 3 | 4 | 5,
      skillMoves: (idx % 4 === 0 ? 4 : 3) as 1 | 2 | 3 | 4 | 5,
      nativeWeakFoot: (idx % 3 === 0 ? 4 : 3) as 1 | 2 | 3 | 4 | 5,
      nativeSkillMoves: (idx % 4 === 0 ? 4 : 3) as 1 | 2 | 3 | 4 | 5,
      recentRatings: [7.1, 7.2, 7.0, 7.2],
      recentMinutes: [85, 90, 80, 88],
      trainingFocus: {
        inPossessionRole: p.preferredRoles[0]?.role ?? 'Box-to-Box',
        outOfPossessionFocus: 'Press' as const,
        additionalFocus: 'NONE' as const,
        developmentPlanId: 'PLAN_BOX_TO_BOX',
        technicalStarTraining:
          idx === 0
            ? {
                target: 'WEAK_FOOT' as const,
                currentXp: 0,
                requiredXp: canStartTechnicalStarTraining({ ...p, weakFoot: 4, nativeWeakFoot: 4 }, 'WEAK_FOOT').requiredXp ?? 14000,
              }
            : null,
      },
    }));
  const initialFiveStarShare =
    cohort30.filter((p) => p.weakFoot === 5 || p.skillMoves === 5).length / cohort30.length;
  let simCohort: Player[] = cohort30;
  for (let m = 0; m < 60; m++) {
    simCohort = simCohort.map((pl) => {
      let updated = applyMonthlyDevelopment(pl, 6, getPositionGroup(pl.primaryPosition), {
        plan: DEVELOPMENT_PLAN_CATALOG.PLAN_BOX_TO_BOX,
      });
      for (let w = 0; w < 4; w++) {
        updated = advancePlayerTechnicalStarTraining(updated, 160);
      }
      if ((m + 1) % 12 === 0) updated = { ...updated, age: updated.age + 1 };
      return updated;
    });
  }
  const finalFiveStarShare =
    simCohort.filter((p) => p.weakFoot === 5 || p.skillMoves === 5).length / simCohort.length;
  const fiveStarDeltaPct = (finalFiveStarShare - initialFiveStarShare) * 100;

  // ── 7. 6 Growth Profiles Peak Parity (Late Bloomer & Complete Technician vs Explosive) ────
  const mkProfileSample = (growthProfile: Player['growthProfile'], age: number): Player => ({
    ...cohort30[0],
    age,
    baselineOvr: 68,
    potential: 86,
    growthProfile,
    growthProgress: 0,
    recentRatings: [7.3, 7.4, 7.2, 7.4, 7.3],
    recentMinutes: [90, 90, 90, 90, 90],
    attributes: { pace: 72, shooting: 70, passing: 70, dribbling: 70, defending: 65, physical: 70 },
  });
  let expPeak = mkProfileSample('Explosive Start', 18);
  for (let y = 0; y < 6; y++) {
    for (let m = 0; m < 12; m++) expPeak = applyMonthlyDevelopment(expPeak, 6, 'MID');
    expPeak = { ...expPeak, age: expPeak.age + 1 };
  }
  let techPeak = mkProfileSample('Complete Technician', 21);
  for (let y = 0; y < 8; y++) {
    for (let m = 0; m < 12; m++) techPeak = applyMonthlyDevelopment(techPeak, 6, 'MID');
    techPeak = { ...techPeak, age: techPeak.age + 1 };
  }
  let latePeak = mkProfileSample('Late Bloomer', 22);
  for (let y = 0; y < 10; y++) {
    for (let m = 0; m < 12; m++) latePeak = applyMonthlyDevelopment(latePeak, 6, 'MID');
    latePeak = { ...latePeak, age: latePeak.age + 1 };
  }

  // ── 8. 85+ Veteran Pre-Late-Decline Stability (max -3 Base OVR / yr) ───────────────────
  let vetStar: Player = {
    ...cohort30[0],
    age: 31,
    baselineOvr: 87,
    potential: 88,
    growthProfile: 'Default',
    growthProgress: 0,
    attributes: { pace: 84, shooting: 85, passing: 88, dribbling: 86, defending: 60, physical: 78 },
  };
  const vetStartOvr = vetStar.baselineOvr;
  const vetStartPassing = vetStar.attributes.passing;
  for (let m = 0; m < 12; m++) {
    vetStar = applyMonthlyDevelopment(vetStar, 7, 'MID', {
      plan: DEVELOPMENT_PLAN_CATALOG.PLAN_PLAYMAKER,
    });
  }
  const vetAnnualDrop = vetStartOvr - vetStar.baselineOvr;

  const elapsedMs = Math.round(performance.now() - startMs);

  console.log(
    `1. Academy Conversion : ${readyCount}/${graduates.length} (${(conversionRate * 100).toFixed(1)}%, target 10.0%-18.0%)`
  );
  console.log(
    `2. Loan vs Bench Gain : Loaned +${avgLoanGain.toFixed(2)} OVR vs Bench +${avgBenchGain.toFixed(2)} OVR`
  );
  console.log(
    `3. ACWR Muscular Rate : SweetSpot ${sweetRatePer1k.toFixed(2)}/1k days vs DangerZone ${dangerRatePer1k.toFixed(2)}/1k days | Avg Unavailable=${avgConcurrentInjured.toFixed(2)}/squad`
  );
  console.log(
    `4. Anatomical Checks  : ${anatomicalChecks} checked | Violations=${anatomicalViolations}`
  );
  console.log(
    `5. DevPlan Zero-Dead  : ${planCount} plans | Valid=${devPlanCheck.valid} (errors=${devPlanCheck.errors.length})`
  );
  console.log(
    `6. 5y 5★ WF/SM Delta  : +${fiveStarDeltaPct.toFixed(1)}% (target <= +5.0%)`
  );
  console.log(
    `7. Growth Peak Parity : Exp=${expPeak.baselineOvr} | CompTech=${techPeak.baselineOvr} | LateBloomer=${latePeak.baselineOvr}`
  );
  console.log(
    `8. 85+ Vet Stability  : Drop=${vetAnnualDrop} OVR/yr (<= 3) | Passing ${vetStartPassing}->${vetStar.attributes.passing}`
  );
  console.log(`Runtime: ${elapsedMs} ms\n---`);

  const ok =
    conversionRate >= 0.10 &&
    conversionRate <= 0.18 &&
    avgLoanGain > avgBenchGain &&
    sweetRatePer1k < dangerRatePer1k * 0.5 &&
    avgConcurrentInjured >= 0.3 &&
    avgConcurrentInjured <= 4.5 &&
    anatomicalViolations === 0 &&
    devPlanCheck.valid &&
    fiveStarDeltaPct <= 5.0 &&
    Math.abs(latePeak.baselineOvr - expPeak.baselineOvr) <= 3 &&
    Math.abs(techPeak.baselineOvr - expPeak.baselineOvr) <= 3 &&
    vetAnnualDrop <= 3 &&
    vetStar.attributes.passing >= vetStartPassing - 1;

  if (!ok) {
    console.error('[FAIL] 10-season balancer checklist failed!');
    process.exit(1);
  }
  console.log('[PASS] All 10-season Youth, Training, Loans & ACWR invariants verified.\n');
}

main();
