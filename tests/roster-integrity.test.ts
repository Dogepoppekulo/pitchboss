import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createNewCareer } from '../src/career-engine/career-bootstrap';
import { getLeagueSeasonDates } from '../src/core-domain/calendar';
import { FREE_AGENT_CLUB_ID } from '../src/core-domain/types';
import { calculateXTV } from '../src/core-domain/xtv';
import { parseImportedCareerJson } from '../src/data-loader/persistence';
import { buildRealWorld } from '../src/data-loader/real-world-loader';
import { SEASON_00_CERTIFIED_FLAGSHIP_CLUB_IDS } from '../src/data-loader/seasons/season-00-overlay';
import {
  SEASON_05_CERTIFIED_ROSTER_CLUB_IDS,
  SEASON_05_VERIFIED_INDIVIDUAL_DOB_IDS,
} from '../src/data-loader/seasons/season-05-overlay';
import { loadRealWorldAsync } from '../src/data-loader/world-loader-async';

function norm(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

describe('Roster, 2026/27 Transfers & Valuation Integrity', () => {
  const world = buildRealWorld(202701);
  const allPlayers = Object.values(world.players);
  const allClubs = Object.values(world.clubs);
  const leagueById = new Map(world.leagues.map((l) => [l.id, l]));

  it('has zero duplicate player IDs in raw real-world-db.json and zero orphan players at runtime', () => {
    const rawDb = JSON.parse(
      readFileSync(resolve(process.cwd(), 'src/data-loader/real-world-db.json'), 'utf8')
    );
    const seenIds = new Set<string>();
    const dupIds: string[] = [];
    for (const c of rawDb.clubs) {
      for (const p of c.players) {
        if (seenIds.has(p.id)) dupIds.push(p.id);
        seenIds.add(p.id);
      }
    }
    expect(dupIds).toEqual([]);

    const orphans = allPlayers.filter(
      (p) => p.clubId !== FREE_AGENT_CLUB_ID && !world.clubs[p.clubId]
    );
    expect(orphans.length).toBe(0);

    // Distinct club crests (e.g. Atlético Madrid must not share Real Madrid's crest)
    const atl = world.clubs['real-club-240'];
    const rma = world.clubs['real-club-243'];
    expect(atl?.logoUrl).toBe('https://tmssl.akamaized.net/images/wappen/head/13.png');
    expect(atl?.logoUrl).not.toBe(rma?.logoUrl);
    const seenLogos = new Set<string>();
    for (const c of allClubs) {
      if (!c.logoUrl) continue;
      expect(seenLogos.has(c.logoUrl)).toBe(false);
      seenLogos.add(c.logoUrl);
    }
  });

  it('has zero cross-source player duplicates (real-* vs exp-*) and zero mis-hydrated clubs', () => {
    const byNamePos = new Map<string, typeof allPlayers>();
    for (const p of allPlayers) {
      if (!p.firstName || !p.lastName) continue;
      const k = `${norm(p.firstName)}::${norm(p.lastName)}::${p.primaryPosition}`;
      const arr = byNamePos.get(k) ?? [];
      arr.push(p);
      byNamePos.set(k, arr);
    }

    const crossSourceDups: string[] = [];
    for (const [k, list] of byNamePos.entries()) {
      if (list.length < 2) continue;
      const prefixes = new Set(list.map((p) => p.id.split('-')[0]));
      if (prefixes.has('real') && prefixes.has('exp')) {
        const ages = list.map((p) => p.age);
        if (Math.max(...ages) - Math.min(...ages) <= 1) {
          crossSourceDups.push(k);
        }
      }
    }
    expect(crossSourceDups).toEqual([]);

    // Bohemians 1905 (CZE) must not clone Irish Bohemians; B-teams must not clone A-teams
    const countSharedNames = (cidA: string, cidB: string) => {
      const a = new Set(
        allPlayers
          .filter((p) => p.clubId === cidA)
          .map((p) => `${norm(p.firstName)}::${norm(p.lastName)}`)
      );
      return allPlayers.filter(
        (p) => p.clubId === cidB && a.has(`${norm(p.firstName)}::${norm(p.lastName)}`)
      ).length;
    };
    expect(countSharedNames('exp-club-cz1-bohemians-1905', 'exp-club-ie1-bohemians')).toBeLessThan(3);
    expect(countSharedNames('exp-club-at1-sk-sturm-graz', 'exp-club-at2-sk-sturm-graz-ii')).toBeLessThan(3);
    expect(countSharedNames('exp-club-at1-sk-rapid', 'exp-club-at2-sk-rapid-wien-ii')).toBeLessThan(3);

    // Belgian Pro League: OH Leuven has full squad and no duplicate Oud-Heverlee Leuven
    const belgianClubs = allClubs.filter((c) => c.leagueId === 'league-pro-league');
    expect(belgianClubs.some((c) => c.id === 'tm-club-2727')).toBe(false);
    const ohlSquad = allPlayers.filter((p) => p.clubId === 'real-club-100087');
    expect(ohlSquad.length).toBeGreaterThanOrEqual(20);
  });

  it('guarantees >= 16 players, >= 2 GKs, and zero wrong-club starters/savedSchemes across all 997 clubs', () => {
    const squadByClub = new Map<string, typeof allPlayers>();
    for (const p of allPlayers) {
      if (p.clubId === FREE_AGENT_CLUB_ID) continue;
      const arr = squadByClub.get(p.clubId) ?? [];
      arr.push(p);
      squadByClub.set(p.clubId, arr);
    }

    for (const c of allClubs) {
      const sq = squadByClub.get(c.id) ?? [];
      const gks = sq.filter((p) => p.primaryPosition === 'GK');
      expect(sq.length).toBeGreaterThanOrEqual(16);
      expect(gks.length).toBeGreaterThanOrEqual(2);

      const seenSlotPids = new Set<string>();
      for (const s of c.tactics.slots) {
        expect(s.playerId).toBeTruthy();
        const player = world.players[s.playerId!];
        expect(player).toBeDefined();
        expect(player.clubId).toBe(c.id);
        expect(seenSlotPids.has(s.playerId!)).toBe(false);
        seenSlotPids.add(s.playerId!);
      }

      for (const scheme of c.savedSchemes ?? []) {
        for (const s of scheme.tactics.slots) {
          if (s.playerId) {
            expect(world.players[s.playerId]?.clubId).toBe(c.id);
          }
        }
      }
    }
  });

  it('cleans doubled mononyms, caps over-29 potential, and aligns xTV with calculateXTV', () => {
    for (const p of allPlayers) {
      if (p.firstName && p.lastName) {
        expect(norm(p.firstName)).not.toBe(norm(p.lastName));
      }
      expect(p.potential).toBeGreaterThanOrEqual(p.baselineOvr);
      if (p.age >= 30) {
        expect(p.potential).toBe(p.baselineOvr);
      } else if (p.age === 29) {
        expect(p.potential).toBeLessThanOrEqual(p.baselineOvr + 1);
      }
      expect(Number.isFinite(p.xtv)).toBe(true);
      expect(p.xtv).toBeGreaterThan(0);
      expect(Number.isFinite(p.wageWeekly)).toBe(true);
      expect(p.wageWeekly).toBeGreaterThan(0);

      const club = world.clubs[p.clubId];
      const leaguePrestige = club ? (leagueById.get(club.leagueId)?.prestige ?? 75) : 75;
      const calcXtv = calculateXTV(p, leaguePrestige);
      const ratio = p.xtv / calcXtv;
      expect(ratio).toBeGreaterThanOrEqual(0.65);
      expect(ratio).toBeLessThanOrEqual(1.55);
    }
  });

  it('accurately reconciles 2026/27 Juventus & Beşiktaş squads (Vlahović -> Beşiktaş)', () => {
    const vlahovic = world.players['real-p-246430'];
    expect(vlahovic).toBeDefined();
    expect(vlahovic.clubId).toBe('real-club-327'); // Beşiktaş
    expect(vlahovic.onLoanFromClubId).toBeUndefined();

    const miretti = world.players['real-p-268802'];
    expect(miretti?.clubId).toBe('real-club-327');
    expect(miretti?.onLoanFromClubId).toBe('real-club-45');

    const abraham = world.players['real-p-231352'];
    expect(abraham?.clubId).toBe('real-club-52'); // Roma
    expect(abraham?.onLoanFromClubId).toBeUndefined();

    const juveSquadIds = new Set(
      allPlayers.filter((p) => p.clubId === 'real-club-45').map((p) => p.id)
    );
    // Arrivals present
    for (const pid of [
      'real-p-240091', // Vicario
      'real-p-228383', // Grabara
      'real-p-kolo-muani', // Kolo Muani
      'real-p-254022', // Woltemade
      'real-p-231207', // Lucumí
      'real-p-259868', // Pape Sarr
      'real-p-236499', // Douglas Luiz
      'real-p-240690', // Nico González
      'real-p-277954', // Kenan Yıldız
      'real-p-239580', // Bremer
    ]) {
      expect(juveSquadIds.has(pid)).toBe(true);
    }
    // Departures absent
    for (const pid of [
      'real-p-246430', // Vlahović
      'real-p-235840', // Di Gregorio
      'real-p-198009', // Perin
      'real-p-243630', // Jonathan David
      'real-p-208574', // Kostić
      'real-p-257290', // João Mário
    ]) {
      expect(juveSquadIds.has(pid)).toBe(false);
    }
  });

  it('is 100% deterministic for identical seeds', () => {
    const world2 = buildRealWorld(202701);
    expect(Object.keys(world2.clubs).length).toBe(allClubs.length);
    expect(Object.keys(world2.players).length).toBe(allPlayers.length);
    expect(world2.players['real-p-246430'].clubId).toBe(world.players['real-p-246430'].clubId);
    expect(world2.players['real-p-246430'].xtv).toBe(world.players['real-p-246430'].xtv);
    expect(world2.clubs['real-club-45'].tactics.slots.map((s) => s.playerId)).toEqual(
      world.clubs['real-club-45'].tactics.slots.map((s) => s.playerId)
    );
  });
});

describe('Multi-Database Seasonal Isolation (26-27 vs 25-26)', () => {
  const world27 = buildRealWorld(202701, '26-27');
  const world26 = buildRealWorld(202701, '25-26');

  it('maintains sync vs lazy-async parity for both 26-27 and 25-26 databases', async () => {
    const async27 = await loadRealWorldAsync(202701, '26-27');
    const async26 = await loadRealWorldAsync(202701, '25-26');

    expect(Object.keys(async27.clubs).length).toBe(Object.keys(world27.clubs).length);
    expect(Object.keys(async27.players).length).toBe(Object.keys(world27.players).length);
    expect(async27.players['real-p-246430'].clubId).toBe(world27.players['real-p-246430'].clubId);

    expect(Object.keys(async26.clubs).length).toBe(Object.keys(world26.clubs).length);
    expect(Object.keys(async26.players).length).toBe(Object.keys(world26.players).length);
    expect(async26.players['real-p-246430'].clubId).toBe(world26.players['real-p-246430'].clubId);
    expect(async26.players['real-p-246430'].age).toBe(world26.players['real-p-246430'].age);
  });

  it('isolates 2026/27 transfers, managers, loans, ages, and fixture years from 2025/26', () => {
    // 26-27 checks
    expect(world27.players['real-p-246430'].clubId).toBe('real-club-327'); // Vlahović @ Beşiktaş
    expect(world27.players['real-p-268802'].clubId).toBe('real-club-327'); // Miretti @ Beşiktaş loan
    expect(world27.players['real-p-231352'].clubId).toBe('real-club-52'); // Abraham @ Roma
    expect(world27.players['real-p-kolo-muani']?.clubId).toBe('real-club-45');
    expect(world27.clubs['real-club-45'].manager.name).toBe('Luciano Spalletti');
    expect(world27.clubs['real-club-327'].manager.name).toBe('Vincenzo Italiano');
    expect(world27.fixtures.some((f) => f.scheduledDate.startsWith('2026-'))).toBe(true);

    // 25-26 checks
    expect(world26.players['real-p-246430'].clubId).toBe('real-club-45'); // Vlahović @ Juventus
    expect(world26.players['real-p-246430'].age).toBe(world27.players['real-p-246430'].age - 1);
    expect(world26.players['real-p-235840'].clubId).toBe('real-club-45'); // Di Gregorio @ Juventus
    expect(world26.players['real-p-198009'].clubId).toBe('real-club-45'); // Perin @ Juventus
    expect(world26.players['real-p-243630'].clubId).toBe('real-club-45'); // Jonathan David @ Juventus
    expect(world26.players['real-p-268802'].clubId).toBe('real-club-45'); // Miretti @ Juventus
    expect(world26.players['real-p-kolo-muani']).toBeUndefined();
    expect(world26.players['real-p-231352'].clubId).toBe('real-club-327'); // Abraham @ Beşiktaş
    expect(world26.players['real-p-231352'].onLoanFromClubId).toBe('real-club-52'); // loan from Roma
    expect(world26.clubs['real-club-45'].manager.name).toBe('Igor Tudor');
    expect(world26.clubs['real-club-327'].manager.name).toBe('Ole Gunnar Solskjær');
    expect(world26.fixtures.some((f) => f.scheduledDate.startsWith('2025-'))).toBe(true);
  });

  it('enforces shared integrity pipeline across all 997 clubs on 25-26 database', () => {
    const leagueById = new Map(world26.leagues.map((l) => [l.id, l]));
    const allPlayers26 = Object.values(world26.players);
    const squadByClub = new Map<string, typeof allPlayers26>();
    for (const p of allPlayers26) {
      if (p.clubId === FREE_AGENT_CLUB_ID) continue;
      const arr = squadByClub.get(p.clubId) ?? [];
      arr.push(p);
      squadByClub.set(p.clubId, arr);

      if (p.firstName && p.lastName) {
        expect(norm(p.firstName)).not.toBe(norm(p.lastName));
      }
      const c = world26.clubs[p.clubId];
      const calc = calculateXTV(p, c ? (leagueById.get(c.leagueId)?.prestige ?? 75) : 75);
      const ratio = p.xtv / calc;
      expect(ratio).toBeGreaterThanOrEqual(0.65);
      expect(ratio).toBeLessThanOrEqual(1.55);
    }

    for (const club of Object.values(world26.clubs)) {
      const sq = squadByClub.get(club.id) ?? [];
      expect(sq.length).toBeGreaterThanOrEqual(16);
      expect(sq.filter((p) => p.primaryPosition === 'GK').length).toBeGreaterThanOrEqual(2);
      for (const s of club.tactics.slots) {
        expect(s.playerId).toBeTruthy();
        expect(world26.players[s.playerId!]?.clubId).toBe(club.id);
      }
    }
  });

  it('persists databaseSeason in CareerState and defaults legacy saves to 26-27', () => {
    const c26 = createNewCareer('real-club-45', 'Tester', 202701, null, undefined, undefined, '25-26');
    expect(c26.databaseSeason).toBe('25-26');
    expect(c26.currentDate).toBe('2025-07-01');

    const imported26 = parseImportedCareerJson(JSON.stringify(c26));
    expect(imported26.ok).toBe(true);
    expect(imported26.state?.databaseSeason).toBe('25-26');

    const legacyRaw = JSON.parse(JSON.stringify(c26)) as Record<string, unknown>;
    delete legacyRaw.databaseSeason;
    const importedLegacy = parseImportedCareerJson(JSON.stringify(legacyRaw));
    expect(importedLegacy.ok).toBe(true);
    expect(importedLegacy.state?.databaseSeason).toBe('26-27');
  });

  it('reconciles Summer 2026/27 transfers across Top-5 leagues on 26-27 without leaking into 25-26', () => {
    // Serie A 26-27
    expect(world27.players['real-p-203574'].clubId).toBe('real-club-44'); // John Stones -> Inter
    expect(world27.players['real-p-243702'].clubId).toBe('real-club-44'); // Djed Spence -> Inter
    expect(world27.players['real-p-242434'].clubId).toBe('real-club-44'); // Curtis Jones -> Inter
    expect(world27.players['real-p-278318'].clubId).toBe('real-club-44'); // Aleksandar Stanković -> Inter
    expect(world27.players['real-p-256903'].clubId).toBe('real-club-47'); // Gonçalo Ramos -> AC Milan
    expect(world27.players['real-p-270039'].clubId).toBe('real-club-47'); // Diego Moreira -> AC Milan
    expect(world27.players['real-p-268804'].clubId).toBe('real-club-47'); // Mario Gila -> AC Milan
    expect(world27.players['real-p-241721'].clubId).toBe('real-club-325'); // Rafael Leão -> Galatasaray
    expect(world27.players['real-p-231447'].clubId).toBe('real-club-52'); // Donyell Malen -> Roma
    expect(world27.players['real-p-267861'].clubId).toBe('real-club-52'); // Santiago Castro -> Roma
    expect(world27.players['real-p-208461'].clubId).toBe('real-club-52'); // Marten de Roon -> Roma
    expect(world27.players['real-p-kessie-26']?.clubId).toBe('real-club-115845'); // Franck Kessié -> Atalanta
    expect(world27.players['real-p-236610'].clubId).toBe('real-club-1745'); // Moise Kean -> Como

    // Premier League 26-27
    expect(world27.players['real-p-247090'].clubId).toBe('real-club-10'); // Enzo Fernández -> Man City
    expect(world27.players['real-p-254243'].clubId).toBe('real-club-10'); // Elliot Anderson -> Man City
    expect(world27.players['real-p-260247'].clubId).toBe('real-club-5'); // Morgan Rogers -> Chelsea
    expect(world27.players['real-p-264652'].clubId).toBe('real-club-9'); // Bradley Barcola -> Liverpool
    expect(world27.players['real-p-241096'].clubId).toBe('real-club-18'); // Sandro Tonali -> Tottenham
    expect(world27.players['real-p-270409'].clubId).toBe('real-club-18'); // Savinho -> Tottenham
    expect(world27.players['real-p-247851'].clubId).toBe('real-club-1'); // Bruno Guimarães -> Arsenal
    expect(world27.players['real-p-207421'].clubId).toBe('real-club-327'); // Leandro Trossard -> Beşiktaş
    expect(world27.players['real-p-272500'].clubId).toBe('real-club-11'); // Carlos Baleba -> Man Utd

    // La Liga & Bundesliga 26-27
    expect(world27.players['real-p-yan-diomande']?.clubId).toBe('real-club-243'); // Yan Diomande -> Real Madrid
    expect(world27.players['real-p-239231'].clubId).toBe('real-club-243'); // Marc Cucurella -> Real Madrid
    expect(world27.players['real-p-233096'].clubId).toBe('real-club-243'); // Denzel Dumfries -> Real Madrid
    expect(world27.players['real-p-218667'].clubId).toBe('real-club-243'); // Bernardo Silva -> Real Madrid
    expect(world27.players['real-p-231866'].clubId).toBe('real-club-241'); // Rodri -> FC Barcelona
    expect(world27.players['real-p-242964'].clubId).toBe('real-club-241'); // Anthony Gordon -> FC Barcelona
    expect(world27.players['real-p-251852'].clubId).toBe('real-club-241'); // Karim Adeyemi -> FC Barcelona
    expect(world27.players['real-p-244669'].clubId).toBe('real-club-240'); // Morten Hjulmand -> Atlético Madrid
    expect(world27.players['real-p-243780'].clubId).toBe('real-club-240'); // Lee Kang-in -> Atlético Madrid
    expect(world27.players['real-p-232488'].clubId).toBe('real-club-240'); // Cristian Romero -> Atlético Madrid
    expect(world27.players['real-p-210035'].clubId).toBe('real-club-240'); // Grimaldo -> Atlético Madrid
    expect(world27.players['real-p-269701'].clubId).toBe('real-club-21'); // Nathaniel Brown -> Bayern
    expect(world27.players['real-p-209658'].clubId).toBe('real-club-2'); // Leon Goretzka -> Aston Villa

    // Zero leakage into 25-26
    expect(world26.players['real-p-231866'].clubId).toBe('real-club-10'); // Rodri @ Man City
    expect(world26.players['real-p-247090'].clubId).toBe('real-club-5'); // Enzo @ Chelsea
    expect(world26.players['real-p-264652'].clubId).toBe('real-club-73'); // Barcola @ PSG
    expect(world26.players['real-p-241721'].clubId).toBe('real-club-47'); // Leão @ AC Milan
    expect(world26.players['real-p-233096'].clubId).toBe('real-club-44'); // Dumfries @ Inter
    expect(world26.players['real-p-209658'].clubId).toBe('real-club-21'); // Goretzka @ Bayern
    expect(world26.players['real-p-yan-diomande']).toBeUndefined();
    expect(world26.players['real-p-kessie-26']).toBeUndefined();
  });

  it('uses PITCHBOSS consistently as the visible game brand', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    const startScreen = readFileSync(
      resolve(process.cwd(), 'src/ui/screens/StartScreen.tsx'),
      'utf8'
    );
    expect(html).toContain('<title>PITCHBOSS');
    expect(html).not.toMatch(/PitchBoss\s*27/i);
    expect(startScreen).toContain('PITCHBOSS');
    expect(startScreen).not.toMatch(/PitchBoss\s*<span[^>]*>\s*27/i);
  });
});

describe('Remake History Historical Databases (20, 15, 10, 05, 00)', () => {
  it('loads 2020/21, 2015/16 and 2010/11 eras with sync/async parity and isolated legends', async () => {
    const sync20 = buildRealWorld(202001, '20');
    const async20 = await loadRealWorldAsync(202001, '20');
    expect(sync20.players['hist-20-messi']?.clubId).toBe('real-club-241');
    expect(async20.players['hist-20-messi']?.clubId).toBe('real-club-241');
    expect(sync20.players['hist-20-cristiano-ronaldo']?.clubId).toBe('real-club-45');
    expect(sync20.players['real-p-239085']?.clubId).toBe('real-club-22'); // Haaland @ Dortmund
    expect(sync20.players['real-p-231747']?.clubId).toBe('real-club-73'); // Mbappé @ PSG
    expect(sync20.clubs['real-club-45']?.manager.name).toBe('Andrea Pirlo');
    expect(sync20.clubs['real-club-44']?.manager.name).toBe('Antonio Conte');
    expect(sync20.fixtures.some((f) => f.scheduledDate.startsWith('2020-'))).toBe(true);

    const sync15 = buildRealWorld(201501, '15');
    const async15 = await loadRealWorldAsync(201501, '15');
    expect(sync15.players['hist-15-messi']?.clubId).toBe('real-club-241');
    expect(async15.players['hist-15-suarez']?.clubId).toBe('real-club-241');
    expect(sync15.players['hist-15-neymar']?.clubId).toBe('real-club-241');
    expect(sync15.players['hist-15-cristiano-ronaldo']?.clubId).toBe('real-club-243');
    expect(sync15.players['hist-15-buffon']?.clubId).toBe('real-club-45');
    expect(sync15.clubs['real-club-21']?.manager.name).toBe('Pep Guardiola');
    expect(sync15.fixtures.some((f) => f.scheduledDate.startsWith('2015-'))).toBe(true);

    const sync10 = buildRealWorld(201001, '10');
    const async10 = await loadRealWorldAsync(201001, '10');
    expect(sync10.players['hist-10-messi']?.clubId).toBe('real-club-241');
    expect(async10.players['hist-10-xavi']?.clubId).toBe('real-club-241');
    expect(sync10.players['hist-10-iniesta']?.clubId).toBe('real-club-241');
    expect(sync10.players['hist-10-sneijder']?.clubId).toBe('real-club-44');
    expect(sync10.players['hist-10-etoo']?.clubId).toBe('real-club-44');
    expect(sync10.players['hist-10-rooney']?.clubId).toBe('real-club-11');
    expect(sync10.clubs['real-club-243']?.manager.name).toBe('José Mourinho');
    expect(sync10.fixtures.some((f) => f.scheduledDate.startsWith('2010-'))).toBe(true);

    // Zero leakage of historical legend IDs into modern databases
    const modern27 = buildRealWorld(202701, '26-27');
    expect(modern27.players['hist-20-messi']).toBeUndefined();
    expect(modern27.players['hist-15-buffon']).toBeUndefined();
    expect(modern27.players['hist-10-sneijder']).toBeUndefined();
  });

  it('loads 2005/06 and 2000/01 eras with sync/async parity, enforces invariants and persists in saves', async () => {
    const sync05 = buildRealWorld(200501, '05');
    const async05 = await loadRealWorldAsync(200501, '05');
    expect(sync05.players['hist-05-ronaldinho']?.clubId).toBe('real-club-241');
    expect(async05.players['hist-05-messi']?.age).toBe(18);
    expect(sync05.players['hist-05-kaka']?.clubId).toBe('real-club-47');
    expect(sync05.players['hist-05-shevchenko']?.clubId).toBe('real-club-47');
    expect(sync05.players['hist-05-henry']?.clubId).toBe('real-club-1');
    expect(sync05.players['hist-05-buffon']?.clubId).toBe('real-club-45');
    expect(sync05.clubs['real-club-45']?.manager.name).toBe('Fabio Capello');
    expect(sync05.fixtures.some((f) => f.scheduledDate.startsWith('2005-'))).toBe(true);

    const sync00 = buildRealWorld(200001, '00');
    const async00 = await loadRealWorldAsync(200001, '00');
    expect(sync00.players['hist-00-zidane']?.clubId).toBe('real-club-45');
    expect(async00.players['hist-00-del-piero']?.clubId).toBe('real-club-45');
    expect(sync00.players['hist-00-totti']?.clubId).toBe('real-club-52');
    expect(sync00.players['hist-00-batistuta']?.clubId).toBe('real-club-52');
    expect(sync00.players['hist-00-raul']?.clubId).toBe('real-club-243');
    expect(sync00.players['hist-00-figo']?.clubId).toBe('real-club-243');
    expect(sync00.players['hist-00-ronaldo-nazario']?.clubId).toBe('real-club-44');
    expect(sync00.players['hist-00-buffon']?.clubId).toBe('real-club-50');
    expect(sync00.clubs['real-club-52']?.manager.name).toBe('Fabio Capello');
    expect(sync00.fixtures.some((f) => f.scheduledDate.startsWith('2000-'))).toBe(true);

    // Check finalizeAndValidateWorld invariants on historical worlds
    for (const world of [sync05, sync00]) {
      const leagueById = new Map(world.leagues.map((l) => [l.id, l]));
      const squadByClub = new Map<string, (typeof world.players)[string][]>();
      for (const p of Object.values(world.players)) {
        if (p.clubId === FREE_AGENT_CLUB_ID) continue;
        const arr = squadByClub.get(p.clubId) ?? [];
        arr.push(p);
        squadByClub.set(p.clubId, arr);
        expect(p.age).toBeGreaterThanOrEqual(16);
        const c = world.clubs[p.clubId];
        const calc = calculateXTV(p, c ? (leagueById.get(c.leagueId)?.prestige ?? 75) : 75);
        const ratio = p.xtv / calc;
        expect(ratio).toBeGreaterThanOrEqual(0.65);
        expect(ratio).toBeLessThanOrEqual(1.55);
      }

      for (const club of Object.values(world.clubs)) {
        if (club.id === FREE_AGENT_CLUB_ID) continue;
        const clubPlayers = squadByClub.get(club.id) ?? [];
        expect(clubPlayers.length).toBeGreaterThanOrEqual(16);
        expect(clubPlayers.filter((p) => p.primaryPosition === 'GK').length).toBeGreaterThanOrEqual(2);
        for (const s of club.tactics.slots) {
          expect(s.playerId).toBeTruthy();
          expect(world.players[s.playerId!]?.clubId).toBe(club.id);
        }
      }
    }

    // Career creation & save persistence for 05 and 00
    const career05 = createNewCareer('real-club-45', 'Fabio Capello', 200501, null, undefined, undefined, '05');
    expect(career05.databaseSeason).toBe('05');
    expect(career05.currentDate).toBe('2005-07-01');
    const parsed05 = parseImportedCareerJson(JSON.stringify(career05));
    expect(parsed05.ok).toBe(true);
    expect(parsed05.state?.databaseSeason).toBe('05');

    const career00 = createNewCareer('real-club-45', 'Marcello Lippi', 200001, null, undefined, undefined, '00');
    expect(career00.databaseSeason).toBe('00');
    expect(career00.currentDate).toBe('2000-07-01');
    const parsed00 = parseImportedCareerJson(JSON.stringify(career00));
    expect(parsed00.ok).toBe(true);
    expect(parsed00.state?.databaseSeason).toBe('00');
  });

  it('enforces anti-invention, July-2000 chronological ages, flagship certified squads, and controlled fallback provenance on 00', () => {
    const world00 = buildRealWorld(200001, '00');
    const all00Players = Object.values(world00.players);

    // 1. Zero modern players carried over or invented vintage names
    for (const p of all00Players) {
      const isFiller = /-(gk|sq)-fill-/.test(p.id);
      if (isFiller) {
        expect(p.isMinimumFallback).toBe(true);
        expect(p.historicalCertifiedSeason).toBeUndefined();
      } else {
        expect(p.id.startsWith('hist-00-')).toBe(true);
        expect(p.id.startsWith('real-p-')).toBe(false);
        expect(p.id.startsWith('tm-p-')).toBe(false);
        expect(p.historicalCertifiedSeason).toBe('00');
        expect(p.isMinimumFallback).toBe(false);
        expect(p.faceUrl).toBeUndefined();
        expect(p.age).toBeGreaterThanOrEqual(17);
        expect(p.age).toBeLessThanOrEqual(39);
        if (p.age >= 30) {
          expect(p.potential).toBe(p.baselineOvr);
        }
      }
    }

    // 2. Exact July 1, 2000 chronological ages
    expect(world00.players['hist-00-totti']?.age).toBe(23);
    expect(world00.players['hist-00-ronaldo-nazario']?.age).toBe(23);
    expect(world00.players['hist-00-shevchenko']?.age).toBe(23);
    expect(world00.players['hist-00-henry']?.age).toBe(22);
    expect(world00.players['hist-00-vieri']?.age).toBe(26);
    expect(world00.players['hist-00-zidane']?.age).toBe(28);
    expect(world00.players['hist-00-del-piero']?.age).toBe(25);
    expect(world00.players['hist-00-batistuta']?.age).toBe(31);
    expect(world00.players['hist-00-buffon']?.age).toBe(22);
    expect(world00.players['hist-00-casillas']?.age).toBe(19);
    expect(world00.players['hist-00-owen']?.age).toBe(20);
    expect(world00.players['hist-00-gerrard']?.age).toBe(20);
    expect(world00.players['hist-00-van-der-vaart']?.age).toBe(17);
    expect(world00.players['hist-00-maldini']?.age).toBe(32);
    expect(world00.players['hist-00-kahn']?.age).toBe(31);
    expect(world00.players['hist-00-roberto-baggio']?.age).toBe(33);
    expect(world00.players['hist-00-roberto-baggio']?.clubId).toBe(FREE_AGENT_CLUB_ID);

    // 3. Flagship clubs have >= 16 certified hist-00-* players, >= 2 certified GKs, and 0 fallback fillers
    for (const cid of SEASON_00_CERTIFIED_FLAGSHIP_CLUB_IDS) {
      const club = world00.clubs[cid];
      expect(club).toBeDefined();
      const sq = all00Players.filter((p) => p.clubId === cid);
      expect(sq.length).toBeGreaterThanOrEqual(16);
      expect(
        sq.every(
          (p) =>
            p.id.startsWith('hist-00-') &&
            !/-(gk|sq)-fill-/.test(p.id) &&
            !p.isMinimumFallback
        )
      ).toBe(true);
      expect(sq.filter((p) => p.primaryPosition === 'GK').length).toBeGreaterThanOrEqual(2);
      expect(club.savedSchemes?.length).toBeGreaterThanOrEqual(2);
    }

    // 4. Summer 2000 key transfers & July 2000 managers
    expect(world00.players['hist-00-figo']?.clubId).toBe('real-club-243');
    expect(world00.players['hist-00-makelele']?.clubId).toBe('real-club-243');
    expect(world00.players['hist-00-batistuta']?.clubId).toBe('real-club-52');
    expect(world00.players['hist-00-emerson']?.clubId).toBe('real-club-52');
    expect(world00.players['hist-00-samuel']?.clubId).toBe('real-club-52');
    expect(world00.players['hist-00-trezeguet']?.clubId).toBe('real-club-45');
    expect(world00.players['hist-00-crespo']?.clubId).toBe('real-club-115841');
    expect(world00.players['hist-00-claudio-lopez']?.clubId).toBe('real-club-115841');
    expect(world00.players['hist-00-jardel']?.clubId).toBe('real-club-325');
    expect(world00.clubs['real-club-44']?.manager.name).toBe('Marcello Lippi');
    expect(world00.clubs['real-club-52']?.manager.name).toBe('Fabio Capello');
    expect(world00.clubs['real-club-45']?.manager.name).toBe('Carlo Ancelotti');
    expect(world00.clubs['real-club-243']?.manager.name).toBe('Vicente del Bosque');

    // 5. Dossier 2000/01 QA: League cardinalities, anti-anachronism, kickoff dates, and 2000/01 Cups
    const leagueMap = new Map(world00.leagues.map((l) => [l.id, l]));
    expect(leagueMap.get('league-serie-a')?.standings.length).toBe(18);
    expect(leagueMap.get('league-serie-a')?.dataStatus).toBe('VERIFIED');
    expect(leagueMap.get('league-serie-b')?.standings.length).toBe(20);
    expect(leagueMap.get('league-serie-b')?.dataStatus).toBe('VERIFIED');
    expect(leagueMap.get('league-serie-c-a')?.name).toBe('Serie C1 - Girone A');
    expect(leagueMap.get('league-serie-c-a')?.standings.length).toBe(18);
    expect(leagueMap.get('league-serie-c-b')?.name).toBe('Serie C1 - Girone B');
    expect(leagueMap.get('league-serie-c-b')?.standings.length).toBe(16);
    expect(leagueMap.get('league-serie-c-b')?.dataStatus).toBe('PARTIAL_VERIFIED');
    expect(leagueMap.get('league-serie-c-c')).toBeUndefined();
    expect(leagueMap.get('league-premier-league')?.name).toBe('FA Premier League');
    expect(leagueMap.get('league-premier-league')?.standings.length).toBe(20);
    expect(leagueMap.get('league-championship')?.name).toBe('First Division');
    expect(leagueMap.get('league-league-one')?.name).toBe('Second Division');
    expect(leagueMap.get('league-bundesliga')?.standings.length).toBe(18);
    expect(world00.clubs['real-club-112172']).toBeUndefined(); // RB Leipzig purged in 2000/01
    expect(leagueMap.get('league-la-liga')?.standings.length).toBe(20);
    expect(leagueMap.get('league-la-liga-2')?.standings.some((r) => r.clubId === 'real-club-240')).toBe(true); // Atlético in Segunda
    expect(leagueMap.get('league-la-liga-2')?.standings.some((r) => r.clubId === 'real-club-449')).toBe(true); // Betis in Segunda
    expect(leagueMap.get('league-la-liga-2')?.standings.some((r) => r.clubId === 'real-club-481')).toBe(true); // Sevilla in Segunda
    expect(leagueMap.get('league-ligue-1')?.name).toBe('Division 1');

    // Anti-anachronism players & Serie B / PL managers
    expect(world00.players['hist-00-fiore']?.clubId).toBe('real-club-55'); // Udinese, NOT Lazio
    expect(world00.players['hist-00-giannichedda']?.clubId).toBe('real-club-55');
    expect(world00.players['hist-00-fiore']?.dob).toBe('1975-04-17');
    expect(world00.clubs['hist-00-club-chievo']?.manager.name).toBe('Luigi Delneri');
    expect(world00.clubs['real-club-54']?.manager.name).toBe('Luigi Simoni');
    expect(world00.clubs['real-club-5']?.manager.name).toBe('Gianluca Vialli');
    expect(world00.clubs['real-club-17']?.manager.name).toBe('Glenn Hoddle');
    expect(world00.clubs['real-club-325']?.manager.name).toBe('Mircea Lucescu');

    // 2000/01 authentic kickoff dates
    const minDateFor = (compId: string) =>
      world00.fixtures
        .filter((f) => f.competitionType === 'League' && f.competitionId === compId)
        .map((f) => f.scheduledDate)
        .sort()[0];
    expect(minDateFor('league-ligue-1')).toBe('2000-07-28');
    expect(minDateFor('league-bundesliga')).toBe('2000-08-11');
    expect(minDateFor('league-premier-league')).toBe('2000-08-19');
    expect(minDateFor('league-serie-b')).toBe('2000-09-03');
    expect(minDateFor('league-la-liga')).toBe('2000-09-09');
    expect(minDateFor('league-serie-a')).toBe('2000-09-30');

    // 2000/01 Cups: UCL (San Siro), UEFA Cup (Dortmund), UEFA Super Cup 2000, Supercoppa Italiana 2000, NO UECL
    const cupById = new Map(world00.cups.map((c) => [c.id, c]));
    expect(cupById.get('cup-ucl')?.finalVenue).toBe('San Siro, Milan');
    expect(cupById.get('cup-uel')?.name).toBe('UEFA Cup');
    expect(cupById.get('cup-uecl')).toBeUndefined();
    expect(cupById.get('cup-uefa-super-cup')?.roundDates?.[0]).toBe('2000-08-25');
    expect(cupById.get('cup-supercoppa-ita')?.roundDates?.[0]).toBe('2000-09-08');

    // 6. Zero contamination into other eras (26-27, 25-26, 05)
    const world27 = buildRealWorld(202701, '26-27');
    const world05 = buildRealWorld(200501, '05');
    expect(world27.players['hist-00-zidane']).toBeUndefined();
    expect(world27.players['real-p-246430']?.clubId).toBe('real-club-327'); // Vlahović @ Beşiktaş
    expect(world05.players['hist-00-zidane']).toBeUndefined();
    expect(world05.players['hist-05-ronaldinho']?.clubId).toBe('real-club-241');
  });

  it('enforces 2005/06 Dossier pyramid, July-2005 managers, all 16 anti-anachronism guards, 2005/06 calendars & UEFA Cup format on 05', () => {
    const world05 = buildRealWorld(200501, '05');
    const all05Players = Object.values(world05.players);

    // 1. Anti-invention provenance: zero modern carryovers, ISO DOB only on certified CSV clubs + individual DOBs
    const certified05Set = new Set<string>(SEASON_05_CERTIFIED_ROSTER_CLUB_IDS);
    const individualDobSet = new Set<string>(SEASON_05_VERIFIED_INDIVIDUAL_DOB_IDS);
    for (const p of all05Players) {
      const isFiller = /-(gk|sq)-fill-/.test(p.id);
      if (isFiller) {
        expect(p.isMinimumFallback).toBe(true);
        expect(p.historicalCertifiedSeason).toBeUndefined();
      } else {
        expect(p.id.startsWith('hist-05-')).toBe(true);
        expect(p.id.startsWith('real-p-')).toBe(false);
        expect(p.id.startsWith('tm-p-')).toBe(false);
        expect(p.historicalCertifiedSeason).toBe('05');
        expect(p.isMinimumFallback).toBe(false);
        if (certified05Set.has(p.clubId) || individualDobSet.has(p.id)) {
          expect(p.dob).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          expect(p.age).toBeGreaterThanOrEqual(16);
        } else {
          expect(p.dob).toBeUndefined();
        }
      }
    }

    // 1b. Certified full CSV rosters: Lyon (27/4), Barcelona (22/2), ASSE (26/3) & Toulouse (27/3)
    const olSquad = all05Players.filter((p) => p.clubId === 'real-club-66');
    expect(olSquad.length).toBe(27);
    expect(olSquad.filter((p) => p.primaryPosition === 'GK').length).toBe(4);
    expect(olSquad.every((p) => !p.isMinimumFallback && p.historicalCertifiedSeason === '05')).toBe(true);
    expect(world05.players['hist-05-ol-benzema']?.age).toBe(17);
    expect(world05.players['hist-05-ol-ben-arfa']?.age).toBe(17);
    expect(world05.players['hist-05-ol-cris']?.firstName).toBe('');
    expect(world05.players['hist-05-ol-juninho']?.firstName).toBe('');
    expect(world05.players['hist-05-ol-fred']?.firstName).toBe('');

    const barcaSquad = all05Players.filter((p) => p.clubId === 'real-club-241');
    expect(barcaSquad.length).toBe(22);
    expect(barcaSquad.filter((p) => p.primaryPosition === 'GK').length).toBe(2);
    expect(barcaSquad.every((p) => !p.isMinimumFallback && p.historicalCertifiedSeason === '05')).toBe(true);
    expect(world05.players['hist-05-barca-valdes']?.dob).toBe('1982-01-14');
    expect(world05.players['hist-05-ronaldinho']?.dob).toBe('1980-03-21');
    expect(world05.players['hist-05-ronaldinho']?.age).toBe(25);
    expect(world05.players['hist-05-messi']?.dob).toBe('1987-06-24');
    expect(world05.players['hist-05-messi']?.age).toBe(18);
    expect(world05.players['hist-05-barca-deco']?.firstName).toBe('');
    expect(world05.players['hist-05-barca-sylvinho']?.firstName).toBe('');
    expect(world05.players['hist-05-barca-edmilson']?.firstName).toBe('');
    expect(world05.players['hist-05-barca-gabri']?.firstName).toBe('');

    expect(world05.players['hist-05-cech']?.dob).toBe('1982-05-20');
    expect(world05.players['hist-05-rensing']?.dob).toBe('1984-05-14');
    expect(world05.players['hist-05-abbiati']?.onLoanFromClubId).toBe('real-club-47');
    const muSquad = all05Players.filter((p) => p.clubId === 'real-club-11');
    expect(muSquad.some((p) => /evra|vidic/i.test(p.lastName))).toBe(false);
    expect(world05.players['hist-05-van-der-sar']?.clubId).toBe('real-club-11');
    expect(world05.players['hist-05-park-ji-sung']?.clubId).toBe('real-club-11');
    expect(world05.players['hist-05-van-nistelrooy']?.clubId).toBe('real-club-11');
    expect(world05.players['hist-05-gary-neville']?.clubId).toBe('real-club-11');

    // Arsenal 18/3 GK & Jan 2006 / Vieira anti-anachronism
    const arsenalVerified05 = all05Players.filter(
      (p) => p.clubId === 'real-club-1' && !/-(gk|sq)-fill-/.test(p.id)
    );
    expect(arsenalVerified05.length).toBe(18);
    expect(arsenalVerified05.filter((p) => p.primaryPosition === 'GK').length).toBe(3);
    expect(arsenalVerified05.some((p) => /diaby|adebayor|walcott|vieira/i.test(p.lastName))).toBe(false);
    expect(world05.players['hist-05-poom']?.onLoanFromClubId).toBe('real-club-106');
    expect(world05.players['hist-05-alex-song']?.joinedDate).toBe('2005-07-01');
    expect(world05.players['hist-05-bendtner']?.joinedDate).toBe('2005-07-01');

    // Bayern Munich 20/3 GK, Rensing DOB, Lahm, Ballack, Makaay
    const bayernVerified05 = all05Players.filter(
      (p) => p.clubId === 'real-club-21' && !/-(gk|sq)-fill-/.test(p.id)
    );
    expect(bayernVerified05.length).toBe(20);
    expect(bayernVerified05.filter((p) => p.primaryPosition === 'GK').length).toBe(3);
    expect(world05.players['hist-05-lahm']?.clubId).toBe('real-club-21');
    expect(world05.players['hist-05-ballack']?.dob).toBeUndefined();
    expect(world05.players['hist-05-makaay']?.dob).toBeUndefined();

    // Chelsea +Essien, Real Madrid anti-anachronism, Osasuna loan & mononyms
    expect(world05.players['hist-05-essien']?.clubId).toBe('real-club-5');
    expect(world05.players['hist-05-essien']?.joinedDate).toBe('2005-07-01');
    expect(world05.players['hist-05-essien']?.dob).toBeUndefined();
    const madridVerified05 = all05Players.filter(
      (p) => p.clubId === 'real-club-243' && !/-(gk|sq)-fill-/.test(p.id)
    );
    expect(madridVerified05.length).toBe(15);
    expect(madridVerified05.filter((p) => p.primaryPosition === 'GK').length).toBe(2);
    expect(madridVerified05.some((p) => /cicinho|cassano/i.test(p.lastName))).toBe(false);
    expect(world05.players['hist-05-diego-lopez']?.clubId).toBe('real-club-243');
    expect(world05.players['hist-05-beckham']?.clubId).toBe('real-club-243');
    expect(world05.players['hist-05-osasuna-sosa']?.onLoanFromClubId).toBe('real-club-240');

    // Part 5: Inter (16/3 GK), AC Milan (14/3 GK), Liverpool (19/3 GK, no Agger), Juventus (17/2 GK), Stuttgart (17/3 GK)
    const interVerified05 = all05Players.filter(
      (p) => p.clubId === 'real-club-44' && !/-(gk|sq)-fill-/.test(p.id)
    );
    expect(interVerified05.length).toBe(16);
    expect(interVerified05.filter((p) => p.primaryPosition === 'GK').length).toBe(3);
    expect(world05.players['hist-05-toldo']?.dob).toBe('1971-12-02');
    expect(world05.players['hist-05-julio-cesar']?.firstName).toBe('');
    expect(world05.players['hist-05-julio-cesar']?.dob).toBe('1979-09-03');
    expect(world05.players['hist-05-orlandoni']?.dob).toBe('1972-08-12');
    expect(world05.players['hist-05-materazzi']?.dob).toBe('1973-08-19');
    expect(world05.players['hist-05-stankovic']?.dob).toBe('1978-09-11');
    expect(world05.players['hist-05-zanetti']?.clubId).toBe('real-club-44');
    expect(world05.players['hist-05-cambiasso']?.clubId).toBe('real-club-44');

    const milanVerified05 = all05Players.filter(
      (p) => p.clubId === 'real-club-47' && !/-(gk|sq)-fill-/.test(p.id)
    );
    expect(milanVerified05.length).toBe(14);
    expect(milanVerified05.filter((p) => p.primaryPosition === 'GK').length).toBe(3);
    expect(world05.players['hist-05-kalac']?.dob).toBe('1972-12-16');
    expect(world05.players['hist-05-nesta']?.clubId).toBe('real-club-47');
    expect(world05.players['hist-05-gattuso']?.clubId).toBe('real-club-47');

    const liverpoolVerified05 = all05Players.filter(
      (p) => p.clubId === 'real-club-9' && !/-(gk|sq)-fill-/.test(p.id)
    );
    expect(liverpoolVerified05.length).toBe(19);
    expect(liverpoolVerified05.filter((p) => p.primaryPosition === 'GK').length).toBe(3);
    expect(liverpoolVerified05.some((p) => /agger/i.test(p.lastName))).toBe(false);
    expect(world05.players['hist-05-scott-carson']?.dob).toBe('1985-09-03');
    expect(world05.players['hist-05-pepe-reina']?.clubId).toBe('real-club-9');
    expect(world05.players['hist-05-carragher']?.clubId).toBe('real-club-9');

    const juveVerified05 = all05Players.filter(
      (p) => p.clubId === 'real-club-45' && !/-(gk|sq)-fill-/.test(p.id)
    );
    expect(juveVerified05.length).toBe(17);
    expect(juveVerified05.filter((p) => p.primaryPosition === 'GK').length).toBe(2);
    expect(world05.players['hist-05-thuram']?.dob).toBe('1972-01-01');
    expect(world05.players['hist-05-balzaretti']?.clubId).toBe('real-club-45');

    const stuttgartVerified05 = all05Players.filter(
      (p) => p.clubId === 'real-club-36' && !/-(gk|sq)-fill-/.test(p.id)
    );
    expect(stuttgartVerified05.length).toBe(17);
    expect(stuttgartVerified05.filter((p) => p.primaryPosition === 'GK').length).toBe(3);
    expect(world05.players['hist-05-heinen']?.dob).toBe('1970-12-03');
    expect(world05.players['hist-05-langer']?.dob).toBe('1985-01-06');
    const asseSquad = all05Players.filter((p) => p.clubId === 'real-club-1819');
    expect(asseSquad.length).toBe(26);
    expect(asseSquad.filter((p) => p.primaryPosition === 'GK').length).toBe(3);
    expect(asseSquad.every((p) => !p.isMinimumFallback && p.historicalCertifiedSeason === '05')).toBe(true);
    expect(world05.players['hist-05-asse-janot']?.dob).toBe('1977-10-11');
    expect(world05.players['hist-05-asse-janot']?.age).toBe(27);
    expect(world05.players['hist-05-asse-gomis']?.dob).toBe('1988-08-06');
    expect(world05.players['hist-05-asse-gomis']?.age).toBe(16);

    const toulouseSquad = all05Players.filter((p) => p.clubId === 'real-club-1809');
    expect(toulouseSquad.length).toBe(27);
    expect(toulouseSquad.filter((p) => p.primaryPosition === 'GK').length).toBe(3);
    expect(toulouseSquad.every((p) => !p.isMinimumFallback && p.historicalCertifiedSeason === '05')).toBe(true);
    expect(world05.players['hist-05-toulouse-revault']?.dob).toBe('1972-03-22');
    expect(world05.players['hist-05-toulouse-revault']?.age).toBe(33);
    expect(world05.players['hist-05-toulouse-mathieu']?.dob).toBe('1983-10-29');
    expect(world05.players['hist-05-toulouse-mathieu']?.age).toBe(21);

    // 2. League cardinalities & historical club placements
    const leagueMap = new Map(world05.leagues.map((l) => [l.id, l]));
    expect(leagueMap.get('league-serie-a')?.standings.length).toBe(20);
    expect(leagueMap.get('league-serie-a')?.dataStatus).toBe('VERIFIED');
    expect(leagueMap.get('league-serie-b')?.standings.length).toBe(22);
    expect(leagueMap.get('league-serie-b')?.dataStatus).toBe('VERIFIED');
    expect(leagueMap.get('league-serie-c-a')?.standings.length).toBe(18);
    expect(leagueMap.get('league-serie-c-b')?.standings.length).toBe(18);
    expect(leagueMap.get('league-serie-c-c')).toBeUndefined();
    expect(leagueMap.get('league-premier-league')?.name).toBe('FA Premier League');
    expect(leagueMap.get('league-premier-league')?.standings.length).toBe(20);
    expect(leagueMap.get('league-la-liga')?.standings.length).toBe(20);
    expect(leagueMap.get('league-bundesliga')?.standings.length).toBe(18);
    expect(world05.clubs['real-club-112172']).toBeUndefined(); // RB Leipzig purged in 2005/06
    expect(leagueMap.get('league-ligue-1')?.standings.length).toBe(20);

    // Specific club placements
    expect(world05.clubs['real-club-48']?.leagueId).toBe('league-serie-c-b'); // Napoli Soccer
    expect(world05.clubs['real-club-110556']?.leagueId).toBe('league-serie-c-a'); // Genoa
    expect(world05.clubs['tm-club-380']?.leagueId).toBe('league-serie-c-a'); // Salernitana
    expect(world05.clubs['real-club-189']?.leagueId).toBe('league-serie-b'); // Bologna
    expect(world05.clubs['real-club-115845']?.leagueId).toBe('league-serie-b'); // Atalanta
    expect(world05.clubs['real-club-54']?.leagueId).toBe('league-serie-b'); // Torino
    expect(world05.clubs['hist-05-club-treviso']?.leagueId).toBe('league-serie-a');

    // 3. July 1, 2005 managers (blocking mid-season replacements)
    expect(world05.clubs['real-club-13']?.manager.name).toBe('Graeme Souness');
    expect(world05.clubs['real-club-1790']?.manager.name).toBe('Alain Perrin');
    expect(world05.clubs['real-club-106']?.manager.name).toBe('Mick McCarthy');
    expect(world05.clubs['real-club-36']?.manager.name).toBe('Giovanni Trapattoni');
    expect(world05.clubs['real-club-32']?.manager.name).toBe('Klaus Augenthaler');
    expect(world05.clubs['real-club-34']?.manager.name).toBe('Ralf Rangnick');
    expect(world05.clubs['real-club-1842']?.manager.name).toBe('Attilio Tesser');
    expect(world05.clubs['tm-club-1210']?.manager.name).toBe('Roberto Donadoni');
    expect(world05.clubs['real-club-1843']?.manager.name).toBe('Luigi Delneri');
    expect(world05.clubs['real-club-55']?.manager.name).toBe('Serse Cosmi');
    expect(world05.clubs['real-club-243']?.manager.name).toBe('Vanderlei Luxemburgo');
    expect(world05.clubs['real-club-66']?.manager.name).toBe('Gérard Houllier');
    expect(world05.clubs['tm-club-4083']?.manager.name).toBe('Gian Piero Gasperini');
    expect(world05.clubs['hist-05-club-pescara']?.manager.name).toBe('Maurizio Sarri');
    expect(world05.clubs['real-club-1744']?.manager.name).toBe('Stefano Pioli');
    expect(world05.clubs['real-club-54']?.manager.name).toBe('Gianni De Biasi');

    // 3b. La Liga & Ligue 1 newly verified managers, anti-anachronism & Mallorca/Rayo fix
    expect(world05.clubs['real-club-453']?.leagueId).toBe('league-la-liga'); // Mallorca in La Liga
    expect(world05.clubs['real-club-480']?.leagueId).not.toBe('league-la-liga'); // Rayo not in La Liga
    expect(world05.clubs['real-club-240']?.manager.name).toBe('Carlos Bianchi');
    expect(world05.clubs['real-club-241']?.manager.name).toBe('Frank Rijkaard');
    expect(world05.clubs['real-club-242']?.manager.name).toBe('Joaquín Caparrós');
    expect(world05.clubs['real-club-452']?.manager.name).toBe('Miguel Ángel Lotina');
    expect(world05.clubs['real-club-1860']?.manager.name).toBe('Bernd Schuster');
    expect(world05.clubs['real-club-573']?.manager.name).toBe('Antonio Tapia');
    expect(world05.clubs['real-club-453']?.manager.name).toBe('Héctor Cúper');
    expect(world05.clubs['real-club-449']?.manager.name).toBe('Lorenzo Serra Ferrer');
    expect(world05.clubs['hist-05-club-zaragoza']?.manager.name).toBe('Víctor Muñoz');
    expect(world05.clubs['real-club-483']?.manager.name).toBe('Manuel Pellegrini');
    expect(world05.clubs['real-club-463']?.manager.name).toBe('Chuchi Cos');
    expect(world05.clubs['real-club-457']?.manager.name).toBe('José María Amorrortu');
    expect(world05.clubs['real-club-457']?.manager.name).not.toBe('Gonzalo Arconada');
    expect(leagueMap.get('league-la-liga')?.dataStatus).toBe('VERIFIED');

    expect(world05.clubs['real-club-69']?.manager.name).toBe('Didier Deschamps');
    expect(world05.clubs['real-club-69']?.manager.name).not.toBe('Francesco Guidolin');
    expect(world05.clubs['real-club-57']?.manager.name).toBe('Jacques Santini');
    expect(world05.clubs['real-club-57']?.manager.name).not.toBe('Guy Roux');
    expect(world05.clubs['real-club-64']?.manager.name).toBe('Francis Gillot');
    expect(world05.clubs['real-club-65']?.manager.name).toBe('Claude Puel');
    expect(world05.clubs['real-club-1823']?.manager.name).toBe('Pablo Correa');
    expect(world05.clubs['real-club-72']?.manager.name).toBe('Frédéric Antonetti');
    expect(world05.clubs['real-club-76']?.manager.name).toBe('Jacky Duguépéroux');
    expect(world05.clubs['real-club-294']?.manager.name).toBe('Jean-Marc Furlan');
    expect(leagueMap.get('league-ligue-1')?.dataStatus).toBe('VERIFIED');
    expect(world05.clubs['real-club-110556']?.manager.name).toBe('Giovanni Vavassori');
    expect(world05.clubs['hist-05-club-fermana']?.manager.name).toBe('Vincenzo Mora & Gianluca De Angelis');
    expect(world05.clubs['real-club-48']?.manager.name).toBe('Edoardo Reja');
    expect(world05.clubs['hist-05-club-spezia']?.manager.name).toBe('Antonio Soda');
    expect(world05.clubs['real-club-111657']?.manager.name).toBe('Ivo Iaconi');
    expect(world05.clubs['hist-05-club-grosseto']?.manager.name).toBe('Massimiliano Allegri');
    expect(world05.clubs['hist-05-club-lucchese']?.manager.name).toBe('Paolo Indiani');
    expect(world05.clubs['hist-05-club-lucchese']?.manager.name).not.toBe('Luigi Simoni');
    expect(world05.clubs['tm-club-4330']?.manager.name).toBe('Giuseppe Galderisi');
    expect(world05.clubs['tm-club-839']?.manager.name).toBe('Vincenzo Patania');
    expect(world05.clubs['tm-club-2253']?.manager.name).toBe('Antonello Cuccureddu');
    expect(leagueMap.get('league-serie-c-a')?.dataStatus).toBe('VERIFIED');
    expect(leagueMap.get('league-serie-c-b')?.dataStatus).toBe('VERIFIED');
    for (const row of [
      ...(leagueMap.get('league-serie-c-a')?.standings ?? []),
      ...(leagueMap.get('league-serie-c-b')?.standings ?? []),
    ]) {
      expect(world05.clubs[row.clubId]?.manager.name).not.toBe('Pending Verification');
    }
    expect(world05.clubs['real-club-73']?.manager.name).toBe('Laurent Fournier');
    expect(world05.clubs['tm-club-750']?.manager.name).toBe('Dominique Bijotat');
    expect(world05.clubs['real-club-219']?.manager.name).toBe('Jean Fernandez');
    expect(world05.clubs['hist-05-club-bordeaux']?.manager.name).toBe('Ricardo');
    expect(world05.clubs['real-club-74']?.manager.name).toBe('László Bölöni');
    expect(world05.clubs['real-club-1819']?.manager.name).toBe('Élie Baup');
    expect(world05.clubs['real-club-1809']?.manager.name).toBe('Erick Mombaerts');
    expect(world05.clubs['real-club-68']?.manager.name).toBe('Joël Muller');
    expect(world05.clubs['real-club-71']?.manager.name).toBe('Serge Le Dizet');
    expect(world05.clubs['hist-05-club-ajaccio']?.manager.name).toBe('Rolland Courbis');
    expect(world05.clubs['real-club-1739']?.manager.name).toBe('Frédéric Hantz');

    // 3c. Pre-season 2005/06 disciplinary points deductions (Serie C1/A) & Juventus 0 pts (pre-Calciopoli)
    const c1aRows = leagueMap.get('league-serie-c-a')?.standings ?? [];
    const genoaRow = c1aRows.find((r) => r.clubId === 'real-club-110556');
    const teramoRow = c1aRows.find((r) => r.clubId === 'hist-05-club-teramo');
    const sambRow = c1aRows.find((r) => r.clubId === 'tm-club-4330');
    expect(genoaRow?.points).toBe(-3);
    expect(genoaRow?.pointsDeduction).toBe(-3);
    expect(teramoRow?.points).toBe(-4);
    expect(teramoRow?.pointsDeduction).toBe(-4);
    expect(sambRow?.points).toBe(-6);
    expect(sambRow?.pointsDeduction).toBe(-6);
    const juveRow = (leagueMap.get('league-serie-a')?.standings ?? []).find(
      (r) => r.clubId === 'real-club-45'
    );
    expect(juveRow?.points).toBe(0);
    expect(juveRow?.pointsDeduction).toBeUndefined();

    // 4. All 16 anti-anachronism guard pairs from Block 4.2
    expect(world05.players['hist-05-figo']?.clubId).toBe('real-club-44'); // Inter
    expect(world05.players['hist-05-samuel']?.clubId).toBe('real-club-44'); // Inter
    expect(world05.players['hist-05-owen']?.clubId).toBe('real-club-13'); // Newcastle
    expect(world05.players['hist-05-sergio-ramos']?.clubId).toBe('real-club-243'); // Real Madrid
    expect(world05.players['hist-05-robinho']?.clubId).toBe('real-club-243'); // Real Madrid
    expect(world05.players['hist-05-julio-baptista']?.clubId).toBe('real-club-243'); // Real Madrid
    expect(world05.players['hist-05-ibrahimovic']?.clubId).toBe('real-club-45'); // Juventus
    expect(world05.players['hist-05-vieira']?.clubId).toBe('real-club-45'); // Juventus
    expect(world05.players['hist-05-cannavaro']?.clubId).toBe('real-club-45'); // Juventus
    expect(world05.players['hist-05-zambrotta']?.clubId).toBe('real-club-45'); // Juventus
    expect(world05.players['hist-05-thuram']?.clubId).toBe('real-club-45'); // Juventus
    expect(world05.players['hist-05-berbatov']?.clubId).toBe('real-club-32'); // Leverkusen
    expect(world05.players['hist-05-lahm']?.clubId).toBe('real-club-21'); // Bayern
    expect(world05.players['hist-05-hleb']?.clubId).toBe('real-club-1'); // Arsenal
    expect(world05.players['hist-05-kuranyi']?.clubId).toBe('real-club-34'); // Schalke 04
    expect(world05.players['hist-05-tomasson']?.clubId).toBe('real-club-36'); // Stuttgart
    expect(world05.players['hist-05-cassano']?.clubId).toBe('real-club-52'); // Roma

    // 4b. Mononyms have empty firstName and zero invented DOBs on non-certified players
    for (const mononymId of [
      'hist-05-dida',
      'hist-05-emerson',
      'hist-05-ronaldo-nazario',
      'hist-05-robinho',
      'hist-05-kaka',
      'hist-05-adriano',
      'hist-05-lucio',
      'hist-05-doni',
      'hist-05-raul',
      'hist-05-guti',
      'hist-05-osasuna-ricardo',
      'hist-05-osasuna-josetxo',
      'hist-05-osasuna-valdo',
    ]) {
      expect(world05.players[mononymId]?.firstName).toBe('');
      expect(world05.players[mononymId]?.dob).toBeUndefined();
    }
    expect(world05.players['hist-05-ronaldinho']?.firstName).toBe('');

    // 5. Authentic 2005/06 kickoffs & Cups
    const minDateFor = (compId: string) =>
      world05.fixtures
        .filter((f) => f.competitionType === 'League' && f.competitionId === compId)
        .map((f) => f.scheduledDate)
        .sort()[0];
    expect(minDateFor('league-ligue-1')).toBe('2005-07-29');
    expect(minDateFor('league-bundesliga')).toBe('2005-08-05');
    expect(minDateFor('league-premier-league')).toBe('2005-08-13');
    expect(minDateFor('league-serie-a')).toBe('2005-08-27');
    expect(minDateFor('league-serie-b')).toBe('2005-08-27');
    expect(minDateFor('league-la-liga')).toBe('2005-08-27');

    const cupById = new Map(world05.cups.map((c) => [c.id, c]));
    expect(cupById.get('cup-ucl')?.finalVenue).toBe('Stade de France, Saint-Denis (Paris)');
    expect(cupById.get('cup-ucl')?.defendingChampionName).toBe('Liverpool');
    expect(cupById.get('cup-uel')?.name).toBe('UEFA Cup');
    expect(cupById.get('cup-uel')?.finalVenue).toBe('Philips Stadion, Eindhoven');
    expect(cupById.get('cup-uel')?.defendingChampionName).toBe('CSKA Moscow');
    expect(cupById.get('cup-uecl')).toBeUndefined();
    expect(cupById.get('cup-uefa-super-cup')?.roundDates?.[0]).toBe('2005-08-26');
    expect(cupById.get('cup-supercoppa-ita')?.roundDates?.[0]).toBe('2005-08-20');
    expect(cupById.get('cup-community-shield')?.participatingClubIds).toEqual(['real-club-5', 'real-club-1']);
    expect(cupById.get('cup-community-shield')?.roundDates?.[0]).toBe('2005-08-07');
    expect(cupById.get('cup-community-shield')?.finalVenue).toBe('Millennium Stadium, Cardiff');
    expect(cupById.get('cup-community-shield')?.historicalFormatNote?.toLowerCase()).not.toContain('pending');
    expect(cupById.get('cup-supercopa-esp')?.participatingClubIds).toEqual(['real-club-241', 'real-club-449']);
    expect(cupById.get('cup-supercopa-esp')?.roundDates?.[0]).toBe('2005-08-20');
    expect(cupById.get('cup-supercopa-esp')?.historicalFormatNote).toContain('13 Aug & 20 Aug 2005');

    const faCup05 = cupById.get('cup-fa-cup');
    expect(faCup05?.defendingChampionName).toBe('Arsenal');
    expect(faCup05?.finalVenue).toBe('Millennium Stadium, Cardiff');
    expect(faCup05?.roundDates?.[0]).toBe('2005-08-20');
    expect(faCup05?.roundDates?.[faCup05.roundDates.length - 1]).toBe('2006-05-13');

    const cdr05 = cupById.get('cup-copa-del-rey');
    expect(cdr05?.defendingChampionName).toBe('Real Betis');
    expect(cdr05?.finalVenue).toBe('Estadio Santiago Bernabéu, Madrid');
    expect(cdr05?.roundDates?.[cdr05.roundDates.length - 1]).toBe('2006-04-12');

    const dfb05 = cupById.get('cup-dfb-pokal');
    expect(dfb05?.defendingChampionName).toBe('FC Bayern München');
    expect(dfb05?.finalVenue).toBe('Olympiastadion, Berlin');
    expect(dfb05?.roundDates?.[0]).toBe('2005-08-19');
    expect(dfb05?.roundDates?.[dfb05.roundDates.length - 1]).toBe('2006-04-29');

    const cdf05 = cupById.get('cup-coupe-de-france');
    expect(cdf05?.defendingChampionName).toBe('AJ Auxerre');
    expect(cdf05?.finalVenue).toBe('Stade de France, Saint-Denis');
    expect(cdf05?.roundDates?.[cdf05.roundDates.length - 1]).toBe('2006-04-29');

    const coppa05 = cupById.get('cup-coppa-italia');
    expect(coppa05?.defendingChampionName).toBe('Inter');
    expect(coppa05?.roundDates?.[0]).toBe('2005-08-06');
    expect(coppa05?.roundDates?.[coppa05.roundDates.length - 1]).toBe('2006-05-11');

    const buliDates05 = getLeagueSeasonDates('league-bundesliga', 1, 2005);
    expect(buliDates05.winterBreakStart).toBe('2005-12-19');
    expect(buliDates05.winterBreakEnd).toBe('2006-01-27');
    const serieADates05 = getLeagueSeasonDates('league-serie-a', 1, 2005);
    expect(serieADates05.winterBreakStart).toBe('2005-12-22');
    expect(serieADates05.winterBreakEnd).toBe('2006-01-07');
    const ligue1Dates05 = getLeagueSeasonDates('league-ligue-1', 1, 2005);
    expect(ligue1Dates05.winterBreakStart).toBe('2005-12-18');
    expect(ligue1Dates05.winterBreakEnd).toBe('2006-01-03');
    const laLigaDates05 = getLeagueSeasonDates('league-la-liga', 1, 2005);
    expect(laLigaDates05.winterBreakStart).toBe('2005-12-22');
    expect(laLigaDates05.winterBreakEnd).toBe('2006-01-06');
    const plDates05 = getLeagueSeasonDates('league-premier-league', 1, 2005);
    expect(plDates05.winterBreakStart).toBeNull();
    expect(plDates05.winterBreakEnd).toBeNull();

    // 6. Zero contamination into 2000/01 or 2026/27
    const world00Check = buildRealWorld(200001, '00');
    expect(world00Check.players['hist-05-asse-janot']).toBeUndefined();
    const world27Check = buildRealWorld(202701, '26-27');
    expect(world27Check.players['hist-05-toulouse-revault']).toBeUndefined();
  });
});
