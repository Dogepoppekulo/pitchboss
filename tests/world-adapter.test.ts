import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LEGACY_DB_DIR,
  loadWorldFromNormalizedLegacyDb,
} from '../src/data-loader/world-adapter';
import {
  DEFAULT_SIM_DATAPACK_DIR,
  loadSimDatapack,
  resolveDiscreteEvent,
  resolveRole,
  stepPlayerStamina,
} from '../src/match-engine/sim-datapack';

const HEX_RE = /^#[0-9A-F]{6}$/;

describe('Blocco 3 — World, Squads, Rosters & Competitions Adapter', () => {
  const pack = loadSimDatapack(DEFAULT_SIM_DATAPACK_DIR, { verifyChecksums: true });

  it('loads Premier League & Serie A deterministically with zero broken references and full engine compatibility', () => {
    const worldA = loadWorldFromNormalizedLegacyDb(pack, {
      legacyDbDir: DEFAULT_LEGACY_DB_DIR,
      leagueIds: [13, 31], // England Premier League (1) & Italy Serie A (1)
      includeWomen: false,
    });
    const worldB = loadWorldFromNormalizedLegacyDb(pack, {
      legacyDbDir: DEFAULT_LEGACY_DB_DIR,
      leagueIds: [13, 31],
      includeWomen: false,
    });

    expect(worldA.integrityReport.nullChecksPassed).toBe(true);
    expect(worldA.integrityReport.brokenReferences).toBe(0);
    expect(worldA.integrityReport.leagueCount).toBe(2);
    expect(worldA.integrityReport.clubCount).toBe(40);
    expect(worldA.integrityReport.playerCount).toBeGreaterThan(900);

    // 100% deterministic load
    expect(Array.from(worldA.clubsById.keys())).toEqual(
      Array.from(worldB.clubsById.keys())
    );
    expect(Array.from(worldA.playersById.keys())).toEqual(
      Array.from(worldB.playersById.keys())
    );

    // Every club has valid #RRGGBB colors, starRating, stadium, manager, and starting XI
    for (const club of worldA.clubsById.values()) {
      expect(HEX_RE.test(club.primaryColor)).toBe(true);
      expect(HEX_RE.test(club.secondaryColor)).toBe(true);
      expect(club.starRating).toBeGreaterThanOrEqual(0);
      expect(club.starRating).toBeLessThanOrEqual(5);
      expect(club.rosterPlayerIds.length).toBeGreaterThanOrEqual(11);
      expect(club.startingXiPlayerIds.length).toBe(11);
      for (const pid of club.startingXiPlayerIds) {
        expect(worldA.playersById.has(pid)).toBe(true);
      }
    }

    // Every player has valid decoupled role, PlayStyles, dynamicOvrMod=0, <=6 secondaries, and resolved real names
    for (const player of worldA.playersById.values()) {
      expect(player.firstName.trim().length).toBeGreaterThan(0);
      expect(player.lastName.trim().length).toBeGreaterThan(0);
      expect(player.displayName.trim().length).toBeGreaterThan(0);
      expect(/^\d+$/.test(player.lastName)).toBe(false);
      expect(player.dynamicOvrMod).toBe(0);
      expect(player.secondaryPositions.length).toBeLessThanOrEqual(6);
      expect(() => resolveRole(pack, player.assignedRoleId)).not.toThrow();
      for (const ps of [...player.playstylesBase, ...player.playstylesPlus]) {
        expect(pack.playstylesBySlug.has(ps)).toBe(true);
      }
    }

    // Plug real adapted players directly into SimDatapack stamina + discrete event resolver
    const sampleClubs = Array.from(worldA.clubsById.values());
    const homeClub = sampleClubs[0];
    const awayClub = sampleClubs[1];
    const homeAtt = worldA.playersById.get(homeClub.startingXiPlayerIds[10])!;
    const awayGk = worldA.playersById.get(awayClub.startingXiPlayerIds[0])!;

    const stamRes = stepPlayerStamina(pack, {
      currentStamina: 0.9,
      staminaAttr: homeAtt.attributes.stamina,
      roleId: homeAtt.assignedRoleId,
      phase: 'in_possession',
      minute: 72,
      scoreDiff: -1,
      playstylesBase: homeAtt.playstylesBase,
      playstylesPlus: homeAtt.playstylesPlus,
    });
    expect(Number.isFinite(stamRes.stamina)).toBe(true);

    const shotRes = resolveDiscreteEvent(pack, {
      eventType: 'shot',
      phase: 'in_possession',
      attacker: {
        playerId: homeAtt.id,
        slotIndex: 10,
        roleId: homeAtt.assignedRoleId,
        familiarity: 'plus',
        stamina: stamRes.stamina,
        attributes: homeAtt.attributes,
        playstylesBase: homeAtt.playstylesBase,
        playstylesPlus: homeAtt.playstylesPlus,
      },
      defender: {
        playerId: awayGk.id,
        slotIndex: 0,
        roleId: awayGk.assignedRoleId,
        familiarity: 'plus_plus',
        stamina: 0.96,
        isGoalkeeper: true,
        attributes: awayGk.attributes,
        playstylesBase: awayGk.playstylesBase,
        playstylesPlus: awayGk.playstylesPlus,
      },
      matchId: 'WORLD_ADAPTER_MATCH_1',
      minute: 72,
      tickIndex: 3,
    });
    expect(Number.isFinite(shotRes.successProbability)).toBe(true);
    expect(shotRes.successProbability).toBeGreaterThan(0);
    expect(shotRes.successProbability).toBeLessThan(1);
  }, 15000);

  it('loads the full men world dataset with zero broken cross-references', () => {
    const world = loadWorldFromNormalizedLegacyDb(pack, {
      legacyDbDir: DEFAULT_LEGACY_DB_DIR,
      includeWomen: false,
    });
    expect(world.integrityReport.nullChecksPassed).toBe(true);
    expect(world.integrityReport.brokenReferences).toBe(0);
    expect(world.integrityReport.leagueCount).toBeGreaterThanOrEqual(40);
    expect(world.integrityReport.clubCount).toBeGreaterThanOrEqual(650);
    expect(world.integrityReport.playerCount).toBeGreaterThanOrEqual(15000);
    expect(world.integrityReport.competitionCount).toBeGreaterThan(100);
    expect(world.integrityReport.refereeCount).toBeGreaterThan(200);
  }, 15000);
});
