import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeStarRating, getFamiliarityMatchImpact } from '../src/career-engine/datapack-progression';
import {
  getDatapackFatigueSummary,
  getDatapackMatchIntensity,
  getDatapackRoleFamiliarityMeta,
  getDatapackStarRating,
  getRoleWorkloadSummary,
  suggestLiveMatchSubstitutions,
} from '../src/core-domain/datapack-ui-bridge';
import {
  computeFatigueFactor,
  getMatchIntensityLevel,
  loadSimDatapack,
} from '../src/match-engine/sim-datapack';

const DATAPACK_DIR = 'E:\\fc26_estrazioni\\_normalized_json\\datapack_default_sim';

describe('datapack-ui-bridge parity & live substitution advisor', () => {
  const pack = loadSimDatapack(path.resolve(DATAPACK_DIR));

  it('matches loadSimDatapack star_rating_boundaries across all OVR 0..99', () => {
    for (let ovr = 0; ovr <= 99; ovr++) {
      const ui = getDatapackStarRating(ovr);
      const engine = computeStarRating(pack, ovr);
      expect(ui.stars).toBe(engine.stars);
      expect(ui.ovrMin).toBe(engine.ovrMin);
      expect(ui.ovrMax).toBe(engine.ovrMax);
    }
  });

  it('matches loadSimDatapack MatchIntensity matrix across all score diffs and minute buckets', () => {
    const minutes = [10, 25, 40, 55, 70, 85, 110];
    for (let diff = -4; diff <= 4; diff++) {
      for (const m of minutes) {
        const ui = getDatapackMatchIntensity(m, diff);
        const engineLevel = getMatchIntensityLevel(pack, m, diff);
        expect(ui.level).toBe(engineLevel);
      }
    }
  });

  it('matches computeFatigueFactor exactly across stamina thresholds', () => {
    const samples = [100, 82, 70, 55, 35, 20];
    for (const stamina of samples) {
      const ui = getDatapackFatigueSummary(stamina);
      const engine = computeFatigueFactor(stamina / 100);
      expect(ui.band).toBe(engine.band);
      expect(ui.efficiency).toBeCloseTo(engine.efficiency, 6);
      expect(ui.positioningEfficiency).toBeCloseTo(engine.positioningEfficiency, 6);
      expect(ui.eventEfficiency).toBeCloseTo(engine.eventEfficiency, 6);
    }
  });

  it('matches role familiarity event impact tiers and computes role workload deterministically', () => {
    const tiers: Array<['Role++' | 'Role+' | 'Base' | 'Unfamiliar', 'plus_plus' | 'plus' | 'base' | 'unfamiliar']> = [
      ['Role++', 'plus_plus'],
      ['Role+', 'plus'],
      ['Base', 'base'],
      ['Unfamiliar', 'unfamiliar'],
    ];

    for (const [affinity, engineTier] of tiers) {
      const uiMeta = getDatapackRoleFamiliarityMeta(affinity);
      const engineImpact = getFamiliarityMatchImpact(pack, engineTier);
      expect(uiMeta.tier).toBe(engineTier);
      expect(1 + uiMeta.eventDeltaPct / 100).toBeCloseTo(engineImpact.eventFactor, 6);
    }

    expect(getRoleWorkloadSummary('Box-to-Box', 'Offensive').tier).toBe('High');
    expect(getRoleWorkloadSummary('Goalkeeper', 'Balanced').tier).toBe('Low');
  });

  it('produces deterministic live substitution advice prioritizing injured and exhausted starters', () => {
    const lineup = [
      { playerId: 'gk-1', name: 'Donnarumma', pos: 'GK', fitness: 92, goals: 0, assists: 0, yellowCards: 0, redCarded: false, injured: false },
      { playerId: 'cm-1', name: 'Barella', pos: 'CM', fitness: 32, goals: 0, assists: 0, yellowCards: 0, redCarded: false, injured: false },
      { playerId: 'st-1', name: 'Lautaro', pos: 'ST', fitness: 88, goals: 1, assists: 0, yellowCards: 0, redCarded: false, injured: true },
      { playerId: 'cb-1', name: 'Bastoni', pos: 'CB', fitness: 90, goals: 0, assists: 0, yellowCards: 0, redCarded: false, injured: false },
    ];
    const bench = [
      { id: 'gk-2', name: 'Sommer', pos: 'GK', ovr: 84, fitness: 98 },
      { id: 'cm-2', name: 'Frattesi', pos: 'CM', ovr: 81, fitness: 96 },
      { id: 'st-2', name: 'Taremi', pos: 'ST', ovr: 80, fitness: 97 },
      { id: 'cb-2', name: 'Bisseck', pos: 'CB', ovr: 79, fitness: 95 },
    ];

    const first = suggestLiveMatchSubstitutions({
      minute: 74,
      scoreDiff: -1,
      subsRemaining: 3,
      pressingStyle: 'High Press',
      lineup,
      bench,
      maxSuggestions: 2,
    });
    const second = suggestLiveMatchSubstitutions({
      minute: 74,
      scoreDiff: -1,
      subsRemaining: 3,
      pressingStyle: 'High Press',
      lineup,
      bench,
      maxSuggestions: 2,
    });

    expect(first).toEqual(second);
    expect(first).toHaveLength(2);
    expect(first[0].outPlayerId).toBe('st-1');
    expect(first[0].inPlayerId).toBe('st-2');
    expect(first[0].reason).toBe('Injury');
    expect(first[1].outPlayerId).toBe('cm-1');
    expect(first[1].inPlayerId).toBe('cm-2');

    expect(
      suggestLiveMatchSubstitutions({
        minute: 74,
        scoreDiff: -1,
        subsRemaining: 0,
        pressingStyle: 'High Press',
        lineup,
        bench,
      })
    ).toEqual([]);
  });
});
