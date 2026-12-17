import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createNewCareer } from '../src/career-engine/career-bootstrap';
import { FREE_AGENT_CLUB_ID } from '../src/core-domain/types';
import { applyDataPackToCareerState, validateDataPack } from '../src/data-loader/datapack-loader';
import { buildRealWorld } from '../src/data-loader/real-world-loader';
import { loadRealWorldAsync } from '../src/data-loader/world-loader-async';

describe('26-League Real-World Database & Data Pack Loader', () => {
  it('loads Top-5 (Tiers 1-3) + 8 European Tier-1 + 40 UEFA expansion leagues (73 divisions, 53 nations, Free Agents)', () => {
    const world = buildRealWorld(2027);
    expect(world.leagues.length).toBe(73);
    expect(world.leagues.filter((l) => l.simulationTier !== 'CPU_BACKGROUND').length).toBe(41);
    expect(world.leagues.filter((l) => l.simulationTier === 'CPU_BACKGROUND').length).toBe(32);

    const top5 = ['Italy', 'England', 'Spain', 'Germany', 'France'];
    const tier1Extras = [
      'Netherlands',
      'Portugal',
      'Belgium',
      'Turkey',
      'Greece',
      'Scotland',
      'Switzerland',
      'Sweden',
    ];
    const countries = new Set(world.leagues.map((l) => l.country));
    expect(countries.size).toBe(53);
    for (const c of [...top5, ...tier1Extras]) {
      expect(countries.has(c)).toBe(true);
    }

    for (const country of top5) {
      const tiers = new Set(world.leagues.filter((l) => l.country === country).map((l) => l.tier));
      expect(tiers).toEqual(new Set([1, 2, 3]));
    }
    for (const country of tier1Extras) {
      const countryLeagues = world.leagues.filter((l) => l.country === country);
      expect(countryLeagues.length).toBe(1);
      expect(countryLeagues[0].tier).toBe(1);
    }

    const clubList = Object.values(world.clubs);
    expect(clubList.length).toBeGreaterThanOrEqual(850);
    const coreLeagueIds = new Set(
      world.leagues.filter((l) => l.uefaBlock === 'CORE').map((l) => l.id)
    );
    const coreClubs = clubList.filter((c) => coreLeagueIds.has(c.leagueId));
    const coreClubIdSet = new Set(coreClubs.map((c) => c.id));
    const allPlayers = Object.values(world.players);
    expect(allPlayers.length).toBeGreaterThanOrEqual(16000);

    const freeAgents = allPlayers.filter((p) => p.clubId === FREE_AGENT_CLUB_ID);
    expect(freeAgents.length).toBeGreaterThanOrEqual(60);

    const withLogos = coreClubs.filter((c) => Boolean(c.logoUrl)).length;
    expect(withLogos / coreClubs.length).toBeGreaterThanOrEqual(0.9);

    for (const club of clubList) {
      expect(club.manager.name.trim().length).toBeGreaterThan(2);
      expect(club.stadiumName.trim().length).toBeGreaterThan(2);
    }

    // Clean Latin FirstName LastName + EA transparent face cutouts prioritized on core DB
    const nonLatinPattern = /[^\u0000-\u024F\u1E00-\u1EFF\s'.-]/;
    for (const player of allPlayers) {
      expect((player.firstName || player.lastName).trim().length).toBeGreaterThan(0);
      expect(player.lastName.trim().length).toBeGreaterThan(0);
      expect(nonLatinPattern.test(`${player.firstName} ${player.lastName}`)).toBe(false);
      expect(player.faceUrl ?? '').not.toContain('cdn.sofifa.net');
    }
    const corePlayers = allPlayers.filter(
      (p) => coreClubIdSet.has(p.clubId) || p.clubId === FREE_AGENT_CLUB_ID
    );
    const withEaCutouts = corePlayers.filter((p) => (p.faceUrl ?? '').includes('pulse.ea.com')).length;
    expect(withEaCutouts / corePlayers.length).toBeGreaterThanOrEqual(0.65);

    // Odd-sized league (Championnat National) schedule must not leak __BYE__ fixtures
    expect(world.fixtures.some((f) => f.homeClubId === '__BYE__' || f.awayClubId === '__BYE__')).toBe(false);

    for (const league of world.leagues) {
      const leagueClubs = clubList.filter((c) => c.leagueId === league.id);
      const normClub = (name: string) =>
        name
          .replace(/ı/g, 'i')
          .replace(/İ/g, 'I')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
      const uniqueKeys = new Set(leagueClubs.map((c) => normClub(c.name)));
      expect(uniqueKeys.size).toBe(leagueClubs.length);
    }

    const superLig = clubList.filter((c) => c.leagueId === 'league-super-lig');
    expect(superLig.length).toBe(18);

    const inter = clubList.find((c) => c.name === 'Inter');
    const realMadrid = clubList.find((c) => c.name === 'Real Madrid');
    const arsenal = clubList.find((c) => c.name === 'Arsenal');
    expect(inter?.logoUrl).toContain('http');
    expect(realMadrid?.logoUrl).toContain('http');
    expect(arsenal?.logoUrl).toContain('http');
  });

  it('validates and rejects malformed Data Packs and applies valid overrides cleanly', () => {
    const bad = validateDataPack({ name: 'Incomplete' });
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBeGreaterThan(0);

    const sampleRaw = JSON.parse(
      fs.readFileSync(
        path.resolve(process.cwd(), 'datapacks/examples/custom-showcase.datapack.json'),
        'utf-8'
      )
    );
    const valid = validateDataPack(sampleRaw);
    expect(valid.valid).toBe(true);
    expect(valid.pack).toBeDefined();

    const career = createNewCareer('real-club-44', 'Cristian Chivu', 12345, null, 'Romania', 46);
    expect(career.clubs['real-club-44'].manager.name).toBe('Cristian Chivu');
    expect(career.clubs['real-club-44'].manager.nationality).toBe('Romania');
    expect(career.clubs['real-club-44'].manager.age).toBe(46);

    const applied = applyDataPackToCareerState(career, valid.pack!);
    expect(applied.summary.leaguesUpdated).toBe(1);
    expect(applied.summary.clubsUpdated).toBe(2);
    expect(applied.state.clubs['real-club-44'].name).toBe('FC Internazionale Milano');
    expect(applied.state.leagues[0].name).toBe('Serie A Enilive');
  });

  it('loads real world deterministically via lazy loadRealWorldAsync with exact parity to buildRealWorld', async () => {
    const syncWorld = buildRealWorld(202701);
    const asyncWorld = await loadRealWorldAsync(202701);

    expect(asyncWorld.leagues).toHaveLength(syncWorld.leagues.length);
    expect(Object.keys(asyncWorld.clubs)).toHaveLength(Object.keys(syncWorld.clubs).length);
    expect(Object.keys(asyncWorld.players)).toHaveLength(Object.keys(syncWorld.players).length);
    expect(asyncWorld.clubs['real-club-45']?.name).toBe(syncWorld.clubs['real-club-45']?.name);
  });
});
