import { applyMonthlyDevelopment } from '../core-domain/growth';
import { getPositionGroup } from '../core-domain/types';
import { buildRealWorld } from '../data-loader/real-world-loader';
import { simulateMatch } from './engine';

function main() {
  const startMs = performance.now();
  const world = buildRealWorld(20270415);

  let totalMatches = 0;
  let totalGoals = 0;
  let totalXG = 0;
  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;
  let totalYellows = 0;
  let totalReds = 0;
  let totalInjuries = 0;
  const hatTrickRatings: number[] = [];

  const tier1Ids = new Set(world.leagues.filter((l) => l.tier === 1).map((l) => l.id));
  const tier1Fixtures = world.fixtures.filter((f) => tier1Ids.has(f.competitionId));
  const playersByClub = new Map<string, typeof world.players[string][]>();
  for (const p of Object.values(world.players)) {
    if (!playersByClub.has(p.clubId)) playersByClub.set(p.clubId, []);
    playersByClub.get(p.clubId)!.push(p);
  }

  for (const fixture of tier1Fixtures) {
    const homeClub = world.clubs[fixture.homeClubId];
    const awayClub = world.clubs[fixture.awayClubId];
    const homePlayers = playersByClub.get(homeClub.id) ?? [];
    const awayPlayers = playersByClub.get(awayClub.id) ?? [];
    const referee = world.referees[fixture.refereeId];

    const summary = simulateMatch({
      fixtureId: fixture.id,
      seed: 2027 + totalMatches * 131,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      referee,
      weather: fixture.weather,
    });

    totalMatches += 1;
    totalGoals += summary.stats.homeGoals + summary.stats.awayGoals;
    totalXG += summary.stats.homeXG + summary.stats.awayXG;
    if (summary.stats.homeGoals > summary.stats.awayGoals) homeWins += 1;
    else if (summary.stats.homeGoals < summary.stats.awayGoals) awayWins += 1;
    else draws += 1;

    totalYellows += summary.stats.homeYellowCards + summary.stats.awayYellowCards;
    totalReds += summary.stats.homeRedCards + summary.stats.awayRedCards;

    for (const perf of summary.performances) {
      if (perf.injuredWeeks > 0) totalInjuries += 1;
      if (perf.goals >= 3) hatTrickRatings.push(perf.rating);
    }
  }

  // Test U21 potential protection across 6 simulated months of low ratings
  const sampleU21 = Object.values(world.players).find((p) => p.age <= 20)!;
  const initialPotential = sampleU21.potential;
  let u21 = { ...sampleU21, recentRatings: [5.7, 5.8, 5.9, 5.6, 5.8], recentMinutes: [90, 90, 90, 90, 90] };
  for (let m = 0; m < 6; m++) {
    u21 = applyMonthlyDevelopment(u21, 5, getPositionGroup(u21.primaryPosition));
  }

  const elapsedMs = Math.round(performance.now() - startMs);
  const avgGoals = totalGoals / totalMatches;
  const avgXG = totalXG / totalMatches;
  const avgYellows = totalYellows / totalMatches;
  const avgReds = totalReds / totalMatches;
  const injuryRate = totalInjuries / totalMatches;
  const avgHatTrickRating =
    hatTrickRatings.length > 0
      ? hatTrickRatings.reduce((a, b) => a + b, 0) / hatTrickRatings.length
      : 9.5;

  const clubList = Object.values(world.clubs);
  const logoPct = Math.round((clubList.filter((c) => Boolean(c.logoUrl)).length / clubList.length) * 100);
  const mgrPct = Math.round((clubList.filter((c) => c.manager.name.trim().length > 2).length / clubList.length) * 100);

  console.log('\n=== PITCHBOSS 27 HEADLESS SEASON BENCHMARK ===');
  console.log(
    `World loaded      : ${world.leagues.length} divisions | ${clubList.length} clubs | ${Object.keys(world.players).length} players | Logos ${logoPct}% | Managers ${mgrPct}%`
  );
  console.log(`Matches simulated : ${totalMatches} (Top 5 Tier-1 leagues, full season)`);
  console.log(`Runtime           : ${elapsedMs} ms`);
  console.log(`Avg goals/match   : ${avgGoals.toFixed(2)} (target 2.10 - 3.20)`);
  console.log(`Avg xG/match      : ${avgXG.toFixed(2)}`);
  console.log(
    `Result split      : Home ${((homeWins / totalMatches) * 100).toFixed(1)}% | Draw ${((draws / totalMatches) * 100).toFixed(1)}% | Away ${((awayWins / totalMatches) * 100).toFixed(1)}%`
  );
  console.log(`Yellows/match     : ${avgYellows.toFixed(2)}`);
  console.log(`Reds/match        : ${avgReds.toFixed(2)}`);
  console.log(`Injuries/match    : ${injuryRate.toFixed(3)} (target <= 0.120)`);
  console.log(`Hat-trick count   : ${hatTrickRatings.length} | Avg rating: ${avgHatTrickRating.toFixed(2)}`);
  console.log(`U21 pot. guard    : ${initialPotential} -> ${u21.potential} (protected: ${u21.potential >= initialPotential})`);

  const ok =
    avgGoals >= 2.1 &&
    avgGoals <= 3.2 &&
    injuryRate <= 0.12 &&
    avgHatTrickRating >= 9.0 &&
    u21.potential >= initialPotential;

  if (!ok) {
    console.error('\n[FAIL] Calibration invariant check failed!');
    process.exit(1);
  }
  console.log('\n[PASS] All seasonal calibration invariants verified.\n');
}

main();
