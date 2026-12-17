import { describe, expect, it } from 'vitest';
import { buildRealWorld } from '../src/data-loader/real-world-loader';
import { createLiveMatchStepper, simulateMatch, simulateMatchQuick } from '../src/match-engine/engine';

describe('Headless Match Engine & Calibration', () => {
  const world = buildRealWorld(4242);
  const fixture = world.fixtures[0];
  const homeClub = world.clubs[fixture.homeClubId];
  const awayClub = world.clubs[fixture.awayClubId];
  const homePlayers = Object.values(world.players).filter((p) => p.clubId === homeClub.id);
  const awayPlayers = Object.values(world.players).filter((p) => p.clubId === awayClub.id);
  const referee = world.referees[fixture.refereeId];

  it('produces identical results for the same PRNG seed', () => {
    const runA = simulateMatch({
      fixtureId: fixture.id,
      seed: 77777,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      referee,
      weather: 'Clear',
    });
    const runB = simulateMatch({
      fixtureId: fixture.id,
      seed: 77777,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      referee,
      weather: 'Clear',
    });
    expect(runA.stats).toEqual(runB.stats);
    expect(runA.events).toEqual(runB.events);
  });

  it('supports live minute-by-minute stepping, tactical changes, and substitutions', () => {
    const stepper = createLiveMatchStepper({
      fixtureId: fixture.id,
      seed: 55555,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      referee,
      weather: 'Rain',
    });

    let snap = stepper.stepMany(60);
    expect(snap.minute).toBe(60);
    expect(snap.finished).toBe(false);

    stepper.applyHomeTacticalChange('Attacking', 'Gegenpress');
    const outId = snap.homeLineup[5].playerId;
    const inId = snap.homeBench[0].id;
    const subOk = stepper.makeHomeSubstitution(outId, inId);
    expect(subOk).toBe(true);
    expect(stepper.getSnapshot().subsRemainingHome).toBe(4);

    snap = stepper.stepMany(30);
    expect(snap.minute).toBe(90);
    expect(snap.finished).toBe(true);
    expect(snap.subsRemainingHome).toBeLessThanOrEqual(4);
    expect(snap.homeLineup.some((slot) => slot.playerId === inId)).toBe(true);
  });

  it('triggers late-game tactical urgency when AI trails in the final 15 minutes', () => {
    // Run across 25 fixtures and verify tactical_urgency triggers when away club trails late
    let urgencySeen = false;
    for (let i = 0; i < 25; i++) {
      const f = world.fixtures[i];
      const hc = world.clubs[f.homeClubId];
      const ac = world.clubs[f.awayClubId];
      const hp = Object.values(world.players).filter((p) => p.clubId === hc.id);
      const ap = Object.values(world.players).filter((p) => p.clubId === ac.id);
      const res = simulateMatch({
        fixtureId: f.id,
        seed: 1000 + i * 37,
        homeClub: hc,
        awayClub: ac,
        homePlayers: hp,
        awayPlayers: ap,
        referee: world.referees[f.refereeId],
        weather: f.weather,
      });
      if (res.events.some((e) => e.type === 'tactical_urgency')) {
        urgencySeen = true;
        break;
      }
    }
    expect(urgencySeen).toBe(true);
  });

  it('produces calibrated Dixon-Coles Level A quick sims and live Markov play states in Level B', () => {
    let quickGoals = 0;
    const sampleCount = 120;
    const playersByClub = new Map<string, typeof world.players[string][]>();
    for (const p of Object.values(world.players)) {
      const arr = playersByClub.get(p.clubId);
      if (arr) arr.push(p);
      else playersByClub.set(p.clubId, [p]);
    }
    for (let i = 0; i < sampleCount; i++) {
      const f = world.fixtures[i % world.fixtures.length];
      const hc = world.clubs[f.homeClubId];
      const ac = world.clubs[f.awayClubId];
      const hp = playersByClub.get(hc.id) ?? [];
      const ap = playersByClub.get(ac.id) ?? [];
      const qRes = simulateMatchQuick({
        fixtureId: f.id,
        seed: 9000 + i * 17,
        homeClub: hc,
        awayClub: ac,
        homePlayers: hp,
        awayPlayers: ap,
        referee: world.referees[f.refereeId],
        weather: f.weather,
      });
      quickGoals += qRes.stats.homeGoals + qRes.stats.awayGoals;
      expect(qRes.performances.length).toBeGreaterThanOrEqual(18);
    }
    const avgQuickGoals = quickGoals / sampleCount;
    expect(avgQuickGoals).toBeGreaterThan(2.0);
    expect(avgQuickGoals).toBeLessThan(3.3);

    const stepper = createLiveMatchStepper({
      fixtureId: fixture.id,
      seed: 8888,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      referee,
      weather: 'Clear',
      userSide: 'home',
    });
    const midSnap = stepper.stepMany(45);
    expect(['OwnBox', 'OwnThird', 'Midfield', 'FinalThird', 'OppBox']).toContain(midSnap.currentZone);
    expect([
      'OpenPlay',
      'Transition',
      'WingCross',
      'SetPiece_Corner',
      'SetPiece_FreeKick',
      'Penalty',
    ]).toContain(midSnap.playState);
  }, 15_000);

  it('pauses cleanly at half-time (45\') when stopAtHalfTime is enabled and emits halftime event', () => {
    const stepper = createLiveMatchStepper({
      fixtureId: fixture.id,
      seed: 13579,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      referee,
      weather: 'Clear',
      userSide: 'home',
    });

    stepper.stepMany(35);
    const htSnap = stepper.stepMany(15, { stopAtHalfTime: true });
    expect(htSnap.minute).toBe(45);
    expect(htSnap.isHalfTime).toBe(true);
    expect(htSnap.finished).toBe(false);
    expect(htSnap.events.some((e) => e.type === 'halftime' && e.minute === 45)).toBe(true);

    const ftSnap = stepper.stepMany(45);
    expect(ftSnap.minute).toBe(90);
    expect(ftSnap.isHalfTime).toBe(false);
    expect(ftSnap.finished).toBe(true);
  });

  it('grants full manual substitution autonomy by default and supports opt-in AI auto-subs', () => {
    const manualStepper = createLiveMatchStepper({
      fixtureId: fixture.id,
      seed: 24680,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      referee,
      weather: 'Heavy Rain',
      userSide: 'home',
    });

    const initial = manualStepper.getSnapshot();
    expect(initial.userAutoSubs).toBe(false);
    expect(initial.homeBench.length).toBeGreaterThanOrEqual(7);
    expect(initial.homeBench.length).toBeLessThanOrEqual(12);

    const ht = manualStepper.stepMany(45);
    expect(ht.subsRemainingHome).toBe(5);
    const subOk = manualStepper.makeHomeSubstitution(ht.homeLineup[5].playerId, ht.homeBench[0].id);
    expect(subOk).toBe(true);

    const ftManual = manualStepper.stepMany(45);
    // No automatic AI subs should occur for userSide when userAutoSubs is false
    expect(ftManual.subsRemainingHome).toBe(4);

    const autoStepper = createLiveMatchStepper({
      fixtureId: fixture.id,
      seed: 24680,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      referee,
      weather: 'Heavy Rain',
      userSide: 'home',
    });
    autoStepper.setUserAutoSubs(true);
    expect(autoStepper.getSnapshot().userAutoSubs).toBe(true);
    const ftAuto = autoStepper.stepMany(90);
    expect(ftAuto.subsRemainingHome).toBeLessThan(5);
  });
});
