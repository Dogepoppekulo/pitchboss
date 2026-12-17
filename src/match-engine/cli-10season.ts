import { createNewCareer } from '../career-engine/career-bootstrap';
import { advanceToNextSeason } from '../career-engine/career-service';
import { applyMonthlyDevelopment, computeDynamicOvrMod } from '../core-domain/growth';
import { FREE_AGENT_CLUB_ID, getPositionGroup } from '../core-domain/types';
import { simulateMatchQuick } from './engine';

function main() {
  const startMs = performance.now();
  let state = createNewCareer('real-club-44', 'Benchmark Manager', 20270415);

  const initialClubPlayers = Object.values(state.players).filter((p) => p.clubId !== FREE_AGENT_CLUB_ID);
  const initialAvgOvr =
    initialClubPlayers.reduce((s, p) => s + p.baselineOvr, 0) / Math.max(1, initialClubPlayers.length);

  console.log('\n=== PITCHBOSS 27 10-SEASON HEADLESS VALIDATOR ===');
  console.log(
    `Baseline S1: ${state.leagues.length} leagues | ${Object.keys(state.clubs).length} clubs | ${initialClubPlayers.length} club players | Avg OVR ${initialAvgOvr.toFixed(2)}`
  );

  let cumulativeMatches = 0;
  let cumulativeGoals = 0;
  let cumulativeInjuries = 0;
  let allRegensInBounds = true;
  let allPregensInBounds = true;
  let minSquadSeen = 999;

  for (let s = 1; s <= 10; s++) {
    const playersByClub = new Map<string, typeof state.players[string][]>();
    for (const p of Object.values(state.players)) {
      if (!playersByClub.has(p.clubId)) playersByClub.set(p.clubId, []);
      playersByClub.get(p.clubId)!.push(p);
    }

    let seasonGoals = 0;
    let seasonMatches = 0;
    let seasonInjuries = 0;

    // Simulate all league fixtures via Level A Dixon-Coles
    const nextFixtures = state.fixtures.map((fix) => {
      if (fix.played) return fix;
      const homeClub = state.clubs[fix.homeClubId];
      const awayClub = state.clubs[fix.awayClubId];
      const summary = simulateMatchQuick({
        fixtureId: fix.id,
        seed: state.seed + s * 5000 + fix.matchweek * 97 + fix.id.length * 13,
        homeClub,
        awayClub,
        homePlayers: playersByClub.get(homeClub.id) ?? [],
        awayPlayers: playersByClub.get(awayClub.id) ?? [],
        referee: state.referees[fix.refereeId],
        weather: fix.weather,
      });

      seasonMatches += 1;
      seasonGoals += summary.stats.homeGoals + summary.stats.awayGoals;
      for (const perf of summary.performances) {
        if (perf.injuredWeeks > 0) seasonInjuries += 1;
        const p = state.players[perf.playerId];
        if (!p) continue;
        p.seasonStats.appearances += 1;
        if (perf.started) p.seasonStats.starts += 1;
        p.seasonStats.minutes += perf.minutesPlayed;
        p.seasonStats.goals += perf.goals;
        p.seasonStats.assists += perf.assists;
        p.seasonStats.ratingSum += perf.rating;
        p.seasonStats.avgRating = p.seasonStats.ratingSum / p.seasonStats.appearances;
        p.recentRatings = [...p.recentRatings, perf.rating].slice(-8);
        p.recentMinutes = [...p.recentMinutes, perf.minutesPlayed].slice(-8);
      }

      const league = state.leagues.find((l) => l.id === fix.competitionId);
      if (league) {
        const hRow = league.standings.find((r) => r.clubId === fix.homeClubId);
        const aRow = league.standings.find((r) => r.clubId === fix.awayClubId);
        if (hRow && aRow) {
          hRow.played += 1;
          aRow.played += 1;
          hRow.goalsFor += summary.stats.homeGoals;
          hRow.goalsAgainst += summary.stats.awayGoals;
          aRow.goalsFor += summary.stats.awayGoals;
          aRow.goalsAgainst += summary.stats.homeGoals;
          if (summary.stats.homeGoals > summary.stats.awayGoals) {
            hRow.won += 1;
            hRow.points += 3;
            aRow.lost += 1;
          } else if (summary.stats.homeGoals < summary.stats.awayGoals) {
            aRow.won += 1;
            aRow.points += 3;
            hRow.lost += 1;
          } else {
            hRow.drawn += 1;
            aRow.drawn += 1;
            hRow.points += 1;
            aRow.points += 1;
          }
        }
      }

      return { ...fix, played: true, result: summary };
    });

    cumulativeMatches += seasonMatches;
    cumulativeGoals += seasonGoals;
    cumulativeInjuries += seasonInjuries;

    // Run 9 monthly development ticks (Aug..May) across all 6 Growth Profiles
    for (let m = 0; m < 9; m++) {
      for (const p of Object.values(state.players)) {
        const club = state.clubs[p.clubId];
        const trainLvl = club?.infrastructure.trainingLevel ?? 5;
        const dev = applyMonthlyDevelopment(p, trainLvl, getPositionGroup(p.primaryPosition));
        dev.dynamicOvrMod = computeDynamicOvrMod(dev);
        state.players[p.id] = dev;
      }
    }

    state = { ...state, fixtures: nextFixtures };
    state = advanceToNextSeason(state);

    const postPlayers = Object.values(state.players);
    const clubOnly = postPlayers.filter((p) => p.clubId !== FREE_AGENT_CLUB_ID);
    const avgOvr = clubOnly.reduce((sum, p) => sum + p.baselineOvr, 0) / Math.max(1, clubOnly.length);
    const regens = postPlayers.filter((p) => p.spawnType === 'REGEN' && p.id.startsWith(`regen-s${s + 1}-`));
    const pregens = postPlayers.filter((p) => p.spawnType === 'PREGEN' && p.id.startsWith(`pregen-s${s + 1}-`));
    const freeAgents = postPlayers.filter((p) => p.clubId === FREE_AGENT_CLUB_ID).length;

    for (const r of regens) {
      if (r.baselineOvr < 58 || r.baselineOvr > 78) allRegensInBounds = false;
    }
    for (const pr of pregens) {
      if (pr.baselineOvr < 60 || pr.baselineOvr > 74) allPregensInBounds = false;
    }

    const counts = new Map<string, number>();
    for (const cid of Object.keys(state.clubs)) counts.set(cid, 0);
    for (const p of clubOnly) counts.set(p.clubId, (counts.get(p.clubId) ?? 0) + 1);
    const seasonMinSquad = Math.min(...counts.values());
    minSquadSeen = Math.min(minSquadSeen, seasonMinSquad);

    console.log(
      `S${String(s).padStart(2, '0')} | AvgOVR ${avgOvr.toFixed(2)} (${(avgOvr - initialAvgOvr >= 0 ? '+' : '') + (avgOvr - initialAvgOvr).toFixed(2)}) | Goals/M ${(seasonGoals / seasonMatches).toFixed(2)} | Regens ${regens.length} | Pregens ${pregens.length} | FA ${freeAgents} | MinSquad ${seasonMinSquad}`
    );
  }

  const finalClubPlayers = Object.values(state.players).filter((p) => p.clubId !== FREE_AGENT_CLUB_ID);
  const finalAvgOvr =
    finalClubPlayers.reduce((s, p) => s + p.baselineOvr, 0) / Math.max(1, finalClubPlayers.length);
  const ovrDrift = Math.abs(finalAvgOvr - initialAvgOvr);
  const avgGoalsOverall = cumulativeGoals / Math.max(1, cumulativeMatches);
  const injuryRateOverall = cumulativeInjuries / Math.max(1, cumulativeMatches);
  const elapsedMs = Math.round(performance.now() - startMs);

  console.log('---');
  console.log(
    `10-Season Summary (${elapsedMs} ms): ${cumulativeMatches} matches | Avg goals/match ${avgGoalsOverall.toFixed(2)} | Injuries/match ${injuryRateOverall.toFixed(3)} | OVR drift ${ovrDrift.toFixed(2)} | MinSquad ${minSquadSeen}`
  );

  const ok =
    ovrDrift <= 3.5 &&
    avgGoalsOverall >= 2.1 &&
    avgGoalsOverall <= 3.2 &&
    injuryRateOverall <= 0.12 &&
    allRegensInBounds &&
    allPregensInBounds &&
    minSquadSeen >= 18;

  if (!ok) {
    console.error('[FAIL] 10-season demographic/calibration invariant failed!', {
      ovrDrift,
      avgGoalsOverall,
      injuryRateOverall,
      allRegensInBounds,
      allPregensInBounds,
      minSquadSeen,
    });
    process.exit(1);
  }
  console.log('[PASS] All 10-season demographic conservation & calibration invariants verified.\n');
}

main();
