import { createNewCareer } from '../career-engine/career-bootstrap';
import {
  advanceToNextSeason,
  executeAiToAiTransferWindowPass,
} from '../career-engine/career-service';
import { diffDays } from '../core-domain/calendar';
import { applyMonthlyDevelopment, computeDynamicOvrMod } from '../core-domain/growth';
import { computeClubScrReport } from '../core-domain/scr';
import { getClubReputation10k } from '../core-domain/transfer-gates';
import { simulateMatchQuick } from './engine';
import { createRng } from './prng';

function main() {
  const startMs = performance.now();
  let state = createNewCareer('real-club-44', 'Market Validator', 20270519);
  const rng = createRng(998877);

  console.log('\n=== PITCHBOSS 27 5-SEASON MARKET, SCR & 4-GATE VALIDATOR ===');

  let athleticNonSpanishViolations = 0;
  let eliteU29Downgrades = 0;
  let stayLock400Violations = 0;
  let totalAiDeals = 0;
  let totalHijacks = 0;
  let totalAttempts = 0;
  let unpunishedRedZoneBreaches = 0;

  for (let s = 1; s <= 5; s++) {
    // Summer + Winter AI Transfer Window Passes
    const preSeasonJoinDates = new Map(
      Object.values(state.players).map((p) => [p.id, p.joinedDate])
    );
    const prevClubRep = new Map(
      Object.values(state.clubs).map((c) => [
        c.id,
        getClubReputation10k(c, state.leagues.find((l) => l.id === c.leagueId)),
      ])
    );
    const prevPlayerSnap = new Map(
      Object.values(state.players).map((p) => [
        p.id,
        { age: p.age, ovr: p.baselineOvr, releaseClause: p.releaseClause, joinedDate: p.joinedDate },
      ])
    );

    const summerPass = executeAiToAiTransferWindowPass(state, 180, rng.nextFloat);
    state = summerPass.state;
    totalAiDeals += summerPass.dealsCompleted;
    totalHijacks += summerPass.hijackCount;
    totalAttempts += summerPass.attemptCount;

    // Simulate all league fixtures via Level A Dixon-Coles
    const playersByClub = new Map<string, typeof state.players[string][]>();
    for (const p of Object.values(state.players)) {
      if (!playersByClub.has(p.clubId)) playersByClub.set(p.clubId, []);
      playersByClub.get(p.clubId)!.push(p);
    }

    const nextFixtures = state.fixtures.map((fix) => {
      if (fix.played) return fix;
      const hc = state.clubs[fix.homeClubId];
      const ac = state.clubs[fix.awayClubId];
      const summary = simulateMatchQuick({
        fixtureId: fix.id,
        seed: state.seed + s * 3333 + fix.matchweek * 71 + fix.id.length,
        homeClub: hc,
        awayClub: ac,
        homePlayers: playersByClub.get(hc.id) ?? [],
        awayPlayers: playersByClub.get(ac.id) ?? [],
        referee: state.referees[fix.refereeId],
        weather: fix.weather,
      });
      for (const perf of summary.performances) {
        const p = state.players[perf.playerId];
        if (!p) continue;
        p.seasonStats.appearances += 1;
        p.seasonStats.minutes += perf.minutesPlayed;
        p.seasonStats.goals += perf.goals;
        p.seasonStats.assists += perf.assists;
        p.seasonStats.ratingSum += perf.rating;
        p.seasonStats.avgRating = p.seasonStats.ratingSum / p.seasonStats.appearances;
        p.recentRatings = [...p.recentRatings, perf.rating].slice(-8);
        p.recentMinutes = [...p.recentMinutes, perf.minutesPlayed].slice(-8);
      }
      return { ...fix, played: true, result: summary };
    });

    // Monthly development
    for (let m = 0; m < 8; m++) {
      for (const p of Object.values(state.players)) {
        const dev = applyMonthlyDevelopment(
          p,
          state.clubs[p.clubId]?.infrastructure.trainingLevel ?? 5,
          p.primaryPosition === 'GK' ? 'GK' : p.primaryPosition === 'CB' ? 'DEF' : 'MID'
        );
        dev.dynamicOvrMod = computeDynamicOvrMod(dev);
        state.players[p.id] = dev;
      }
    }

    // Winter window pass
    const winterDate = `${2026 + s}-01-15`;
    state = { ...state, currentDate: winterDate, fixtures: nextFixtures };
    const winterPass = executeAiToAiTransferWindowPass(state, 100, rng.nextFloat);
    state = winterPass.state;
    totalAiDeals += winterPass.dealsCompleted;
    totalHijacks += winterPass.hijackCount;
    totalAttempts += winterPass.attemptCount;

    // Audit all completed deals in season s
    const dealsCountThisSeason = summerPass.dealsCompleted + winterPass.dealsCompleted;
    const seasonDeals = state.transferHistory.slice(0, dealsCountThisSeason);
    for (const d of seasonDeals) {
      const p = state.players[d.playerId];
      const toClub = state.clubs[d.toClubId];
      if (!p || !toClub) continue;
      if (toClub.recruitmentPolicy === 'BASQUE_CANTERA' && p.nationality !== 'Spain') {
        athleticNonSpanishViolations += 1;
      }
      const prev = prevPlayerSnap.get(d.playerId);
      const fromRep = prevClubRep.get(d.fromClubId) ?? 7000;
      const toRep = prevClubRep.get(d.toClubId) ?? 7000;
      if (prev && prev.ovr >= 86 && prev.age <= 29 && fromRep >= 8600 && toRep - fromRep < -500) {
        eliteU29Downgrades += 1;
      }
      const prevJoined = preSeasonJoinDates.get(d.playerId);
      if (prevJoined && prev && !(prev.releaseClause && d.fee >= prev.releaseClause)) {
        if (diffDays(prevJoined, state.currentDate) < 400) {
          stayLock400Violations += 1;
        }
      }
    }

    // Advance season (settles installments & executes SCR Audit)
    state = advanceToNextSeason(state);

    for (const c of Object.values(state.clubs)) {
      const squad = Object.values(state.players).filter((p) => p.clubId === c.id);
      const league = state.leagues.find((l) => l.id === c.leagueId);
      const rep = computeClubScrReport(c, squad, league);
      if (rep.status === 'RedZone' && c.transferEmbargoUntilSeason !== state.season) {
        unpunishedRedZoneBreaches += 1;
      }
    }

    const bilbaoNonSpanish = Object.values(state.players).filter(
      (p) => p.clubId === 'real-club-448' && p.nationality !== 'Spain'
    ).length;
    console.log(
      `S${s} | AI Deals: ${dealsCountThisSeason} | Bilbao non-Spanish: ${bilbaoNonSpanish} | U29 Downgrades: ${eliteU29Downgrades} | 400d Violations: ${stayLock400Violations}`
    );
  }

  const hijackRate = totalAttempts > 0 ? totalHijacks / totalAttempts : 0;
  const elapsedMs = Math.round(performance.now() - startMs);

  console.log('---');
  console.log(
    `5-Season Market Summary (${elapsedMs} ms): Deals=${totalAiDeals} | HijackRate=${(hijackRate * 100).toFixed(1)}% | AthleticViolations=${athleticNonSpanishViolations} | EliteDowngrades=${eliteU29Downgrades} | StayLock400Violations=${stayLock400Violations} | UnpunishedRedZone=${unpunishedRedZoneBreaches}`
  );

  const ok =
    totalAiDeals >= 10 &&
    hijackRate <= 0.2 &&
    athleticNonSpanishViolations === 0 &&
    eliteU29Downgrades === 0 &&
    stayLock400Violations === 0 &&
    unpunishedRedZoneBreaches === 0;

  if (!ok) {
    console.error('[FAIL] 5-Season Market/SCR/Gate checklist failed!');
    process.exit(1);
  }
  console.log('[PASS] All 5-season Market, SCR & 4-Gate invariants verified.\n');
}

main();
