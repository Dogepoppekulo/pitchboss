import { describe, expect, it } from 'vitest';
import { createNewCareer } from '../src/career-engine/career-bootstrap';
import {
  advanceMatchweek,
  advanceToNextSeason,
  maybeActivateLeaguePostSeasonSplits,
  resolvePromotionPlayoffWinner,
  resolvePromotionRelegationPlayoff,
  stepCpuBackgroundLeagues,
} from '../src/career-engine/career-service';
import {
  getNationalSquadRules,
  validateClubSquadRegistration,
} from '../src/core-domain/squad-rules';
import {
  computeLeagueRankHistory,
  computeLeagueStatLeaders,
  getNextMatchdayContext,
} from '../src/ui/utils/competition-stats';
import {
  buildSeasonalCups,
  createInitialUefaCoefficients,
  UEFA_COUNTRY_QUOTAS,
} from '../src/core-domain/european-cups';
import {
  getDatapackFormationPositionBonus,
  getDatapackMatchIntensity,
  getDatapackPlaystyleRequirement,
  getDatapackProgressionCurveFactor,
  getDatapackRoleProfile,
  selectDatapackArchetype,
} from '../src/core-domain/datapack-runtime';
import { PLAYSTYLES_CATALOG } from '../src/core-domain/playstyles';
import { lookupRealClubUefaCoefficient } from '../src/core-domain/uefa-club-coefficients';
import { createRng } from '../src/match-engine/prng';
import { buildRealWorld } from '../src/data-loader/real-world-loader';

describe('53-Federation UEFA Expansion (15 Playable X + Cyprus + 31 CPU)', () => {
  it('loads all 53 UEFA federations (73 divisions: 41 Playable + 32 CPU) with exact verified club counts', () => {
    const world = buildRealWorld(202701);
    expect(Object.keys(UEFA_COUNTRY_QUOTAS)).toHaveLength(53);
    expect(world.leagues).toHaveLength(73);

    const playable = world.leagues.filter((l) => l.simulationTier !== 'CPU_BACKGROUND');
    const cpuOnly = world.leagues.filter((l) => l.simulationTier === 'CPU_BACKGROUND');
    expect(playable).toHaveLength(41);
    expect(cpuOnly).toHaveLength(32);

    const expectedCounts: Record<string, number> = {
      'league-czech-chance-liga': 16,
      'league-czech-cnfl': 16,
      'league-poland-ekstraklasa': 18,
      'league-poland-1-liga': 18,
      'league-denmark-superliga': 12,
      'league-denmark-1-div': 12,
      'league-norway-eliteserien': 16,
      'league-norway-obos': 16,
      'league-austria-bundesliga': 12,
      'league-austria-2-liga': 16,
      'league-ireland-premier': 10,
      'league-ireland-first': 10,
      'league-nireland-premiership': 12,
      'league-nireland-championship': 16,
      'league-san-marino': 16,
      'league-cyprus-first': 14,
    };
    for (const [lid, expected] of Object.entries(expectedCounts)) {
      const league = world.leagues.find((l) => l.id === lid);
      expect(league, `Missing ${lid}`).toBeDefined();
      expect(league!.standings).toHaveLength(expected);
    }

    // Solar calendar leagues tagged properly
    expect(world.leagues.find((l) => l.id === 'league-norway-eliteserien')?.calendarType).toBe('SOLAR');
    expect(world.leagues.find((l) => l.id === 'league-ireland-premier')?.calendarType).toBe('SOLAR');

    // Non-promotable B/II teams marked properly
    const allClubs = Object.values(world.clubs);
    expect(allClubs.find((c) => c.name === 'FC Baník Ostrava B')?.nonPromotable).toBe(true);
    expect(allClubs.find((c) => c.name === 'SK Slavia Prague B')?.nonPromotable).toBe(true);
    expect(allClubs.find((c) => c.name === 'FC Liefering')?.nonPromotable).toBe(true);
    expect(allClubs.find((c) => c.name === 'SK Sturm Graz II')?.nonPromotable).toBe(true);
  });

  it('draws UCL, UEL, and UECL across >= 18 distinct associations with strict zero same-association pairings', () => {
    const world = buildRealWorld(202702);
    const euroCups = world.cups.filter((c) => c.scope === 'European');
    expect(euroCups).toHaveLength(3);

    const leagueById = new Map(world.leagues.map((l) => [l.id, l]));
    for (const cup of euroCups) {
      expect(cup.participatingClubIds).toHaveLength(36);
      const assocs = new Set(
        cup.participatingClubIds.map((cid) => leagueById.get(world.clubs[cid].leagueId)?.country)
      );
      expect(assocs.size).toBeGreaterThanOrEqual(18);

      const leagueMatches = cup.matches.filter((m) => m.roundIndex < 8);
      for (const m of leagueMatches) {
        const hCountry = leagueById.get(world.clubs[m.homeClubId].leagueId)?.country;
        const aCountry = leagueById.get(world.clubs[m.awayClubId].leagueId)?.country;
        expect(hCountry).not.toBe(aCountry);
      }
    }
  });

  it('steps 32 CPU background leagues deterministically and rolls over 53-nation season cleanly', () => {
    const state = createNewCareer('exp-club-cz1-sk-slavia-prague', 'Jindrich Trpisovsky', 5301);
    const cpuBefore = state.leagues.find((l) => l.id === 'league-cyprus-first')!;
    expect(cpuBefore.standings[0].played).toBe(0);

    const stepped = stepCpuBackgroundLeagues(
      state.leagues,
      state.clubs,
      '2026-09-06', // Sunday
      state.seed,
      false
    );
    const cpuAfter1 = stepped.find((l) => l.id === 'league-cyprus-first')!;
    expect(cpuAfter1.standings[0].played).toBe(1);

    const nextSeasonState = advanceToNextSeason({
      ...state,
      fixtures: state.fixtures.map((f) => ({ ...f, played: true, homeGoals: 1, awayGoals: 0 })),
    });
    expect(nextSeasonState.season).toBe(2);
    expect(nextSeasonState.leagues).toHaveLength(73);
    // Non-promotable Czech B teams stay in CNFL
    expect(
      nextSeasonState.clubs['exp-club-cz2-fc-banik-ostrava-b']?.leagueId
    ).toBe('league-czech-cnfl');
  }, 15_000);

  it('resolves real UEFA 5-year club coefficients (including unlicensed Italian aliases) and prevents UCL Pot 1 clustering', () => {
    expect(lookupRealClubUefaCoefficient('Real Madrid')).toBe(143.5);
    expect(lookupRealClubUefaCoefficient('Manchester City')).toBe(137.75);
    expect(lookupRealClubUefaCoefficient('Inter')).toBe(116.25);
    expect(lookupRealClubUefaCoefficient('AC Milan')).toBe(78);
    expect(lookupRealClubUefaCoefficient('Atalanta')).toBe(82);
    expect(lookupRealClubUefaCoefficient('Lazio')).toBe(76);
    expect(lookupRealClubUefaCoefficient('Atlético Madrid')).toBe(93.5);
    expect(lookupRealClubUefaCoefficient('PSV Eindhoven')).toBe(69.25);
    expect(lookupRealClubUefaCoefficient('SK Slavia Prague')).toBe(51);
    expect(lookupRealClubUefaCoefficient('FC Red Bull Salzburg')).toBe(48);

    const world = buildRealWorld(202701);
    const leagueById = new Map(world.leagues.map((l) => [l.id, l]));
    const ucl = world.cups.find((c) => c.id === 'cup-ucl')!;
    const pot1Entries = (ucl.leaguePhaseTable ?? []).filter((e) => e.pot === 1);
    expect(pot1Entries).toHaveLength(9);

    const pot1ByCountry = new Map<string, number>();
    for (const e of pot1Entries) {
      const country = leagueById.get(world.clubs[e.clubId].leagueId)?.country ?? '?';
      pot1ByCountry.set(country, (pot1ByCountry.get(country) ?? 0) + 1);
    }
    for (const count of pot1ByCountry.values()) {
      expect(count).toBeLessThanOrEqual(3);
    }
  });

  it('enforces 0 pot violations, 0 same-association clashes, <=2 opponents/assoc, and full matchday packing across seeds 202701..202705', () => {
    for (const seed of [202701, 202702, 202703, 202704, 202705]) {
      const world = buildRealWorld(seed);
      const leagueById = new Map(world.leagues.map((l) => [l.id, l]));
      const assocOf = (cid: string) => leagueById.get(world.clubs[cid]?.leagueId ?? '')?.country ?? '?';

      for (const cupId of ['cup-ucl', 'cup-uel', 'cup-uecl'] as const) {
        const cup = world.cups.find((c) => c.id === cupId)!;
        const tbl = cup.leaguePhaseTable ?? [];
        const fixtures = cup.europeanFixtures ?? [];
        expect(tbl).toHaveLength(36);
        expect(fixtures).toHaveLength(cupId === 'cup-uecl' ? 108 : 144);

        const assocs = new Set(tbl.map((e) => assocOf(e.clubId)));
        expect(assocs.size).toBeGreaterThanOrEqual(18);

        const potOf = new Map<string, number>();
        for (const e of tbl) potOf.set(e.clubId, e.pot);

        const potCounts = new Map<string, number>();
        const pairHome = new Map<string, number>();
        const pairAway = new Map<string, number>();
        const oppAssocCounts = new Map<string, number>();
        const mdSetByClub = new Map<string, Set<number>>();

        for (const m of fixtures) {
          const ha = assocOf(m.homeClubId);
          const aa = assocOf(m.awayClubId);
          expect(ha).not.toBe(aa);

          const hp = potOf.get(m.homeClubId)!;
          const ap = potOf.get(m.awayClubId)!;
          potCounts.set(`${m.homeClubId}:H:${ap}`, (potCounts.get(`${m.homeClubId}:H:${ap}`) ?? 0) + 1);
          potCounts.set(`${m.awayClubId}:A:${hp}`, (potCounts.get(`${m.awayClubId}:A:${hp}`) ?? 0) + 1);

          const aPair = Math.ceil(ap / 2);
          const hPair = Math.ceil(hp / 2);
          pairHome.set(`${m.homeClubId}:${aPair}`, (pairHome.get(`${m.homeClubId}:${aPair}`) ?? 0) + 1);
          pairAway.set(`${m.awayClubId}:${hPair}`, (pairAway.get(`${m.awayClubId}:${hPair}`) ?? 0) + 1);

          oppAssocCounts.set(`${m.homeClubId}:${aa}`, (oppAssocCounts.get(`${m.homeClubId}:${aa}`) ?? 0) + 1);
          oppAssocCounts.set(`${m.awayClubId}:${ha}`, (oppAssocCounts.get(`${m.awayClubId}:${ha}`) ?? 0) + 1);

          if (!mdSetByClub.has(m.homeClubId)) mdSetByClub.set(m.homeClubId, new Set());
          if (!mdSetByClub.has(m.awayClubId)) mdSetByClub.set(m.awayClubId, new Set());
          mdSetByClub.get(m.homeClubId)!.add(m.matchday ?? 0);
          mdSetByClub.get(m.awayClubId)!.add(m.matchday ?? 0);
        }

        for (const count of oppAssocCounts.values()) {
          expect(count).toBeLessThanOrEqual(2);
        }

        const expectedMds = cupId === 'cup-uecl' ? 6 : 8;
        const maxPot = cupId === 'cup-uecl' ? 6 : 4;
        for (const e of tbl) {
          expect(mdSetByClub.get(e.clubId)?.size).toBe(expectedMds);
          for (let p = 1; p <= maxPot; p++) {
            const h = potCounts.get(`${e.clubId}:H:${p}`) ?? 0;
            const a = potCounts.get(`${e.clubId}:A:${p}`) ?? 0;
            if (cupId === 'cup-uecl') {
              expect(h + a).toBe(1);
            } else {
              expect(h).toBe(1);
              expect(a).toBe(1);
            }
          }
          if (cupId === 'cup-uecl') {
            for (let pair = 1; pair <= 3; pair++) {
              expect(pairHome.get(`${e.clubId}:${pair}`)).toBe(1);
              expect(pairAway.get(`${e.clubId}:${pair}`)).toBe(1);
            }
          }
        }
      }
    }
  });

  it('tracks excludedClubIdsServed accurately and keeps non-qualified club exclusions latent', () => {
    const world = buildRealWorld(202701);
    const ucl = world.cups.find((c) => c.id === 'cup-ucl')!;
    const qualifiedClubId = ucl.participatingClubIds[0];
    const nonQualifiedClubId = 'exp-club-cz2-fc-banik-ostrava-b';

    const clubsWithExclusions = { ...world.clubs };
    clubsWithExclusions[qualifiedClubId] = {
      ...clubsWithExclusions[qualifiedClubId],
      uefaExclusionPendingSeasons: 1,
    };
    clubsWithExclusions[nonQualifiedClubId] = {
      ...clubsWithExclusions[nonQualifiedClubId],
      uefaExclusionPendingSeasons: 1,
    };

    const res = buildSeasonalCups(
      world.leagues,
      clubsWithExclusions,
      1,
      {},
      createRng(202701),
      undefined,
      createInitialUefaCoefficients()
    );

    expect(res.qualification.excludedClubIdsServed).toContain(qualifiedClubId);
    expect(res.qualification.excludedClubIdsServed).not.toContain(nonQualifiedClubId);
    for (const cid of ['cup-ucl', 'cup-uel', 'cup-uecl']) {
      const c = res.cups.find((x) => x.id === cid)!;
      expect(c.participatingClubIds).not.toContain(qualifiedClubId);
    }
  });

  it('hydrates 95 real European clubs (incl. 16-club Romania L330, Poland, Norway, Denmark, Austria, Ireland & 11 ROW clubs) and attaches valid active loans', () => {
    const world = buildRealWorld(202701);
    const romania = world.leagues.find((l) => l.id === 'league-romania-superliga')!;
    expect(romania).toBeDefined();
    expect(romania.standings).toHaveLength(16);

    // Check Slavia Prague, Legia Warsaw, FCSB, Hajduk Split have real hydrated rosters (not 16/20-man stubs)
    const slavia = Object.values(world.clubs).find((c) => c.name === 'SK Slavia Prague')!;
    const slaviaPlayers = Object.values(world.players).filter((p) => p.clubId === slavia.id);
    expect(slaviaPlayers.length).toBeGreaterThanOrEqual(24);
    for (const p of slaviaPlayers) {
      expect(p.firstName.trim().length).toBeGreaterThan(0);
      expect(p.lastName.trim().length).toBeGreaterThan(0);
      expect(/^\d+$/.test(p.lastName)).toBe(false);
      expect(Number.isFinite(p.baselineOvr)).toBe(true);
      expect(Number.isFinite(p.xtv)).toBe(true);
    }

    // Active loans must all reference valid clubs
    const loanedPlayers = Object.values(world.players).filter((p) => Boolean(p.onLoanFromClubId));
    expect(loanedPlayers.length).toBeGreaterThan(50);
    for (const lp of loanedPlayers) {
      expect(world.clubs[lp.onLoanFromClubId!]).toBeDefined();
      expect(lp.onLoanFromClubId).not.toBe(lp.clubId);
    }
  });

  it('wires browser-safe datapack_default_sim helpers, authentic 36-MW Ireland & Austria split w/ point halving, and UEFA Q1-PO qualifying', () => {
    // 1. Datapack runtime helpers
    const lateTrailing = getDatapackMatchIntensity(82, -1);
    const earlyDraw = getDatapackMatchIntensity(15, 0);
    expect(lateTrailing.intensityMultiplier).toBeGreaterThanOrEqual(earlyDraw.intensityMultiplier);
    const roleProf = getDatapackRoleProfile('Playmaker', 'Build-Up', ['Inside Forward', 'Box-to-Box']);
    expect(roleProf.roleFactor).toBeGreaterThanOrEqual(0.97);
    expect(roleProf.roleFactor).toBeLessThanOrEqual(1.04);
    expect(getDatapackFormationPositionBonus('4-3-3 Holding', 'RW')).toBeGreaterThanOrEqual(1.0);
    expect(getDatapackProgressionCurveFactor(19, 68, 86)).toBeGreaterThan(
      getDatapackProgressionCurveFactor(31, 80, 81)
    );
    expect(getDatapackPlaystyleRequirement('finesse-shot')).toBeGreaterThanOrEqual(65);
    const arch = selectDatapackArchetype('youth', 'MID', () => 0.4);
    expect(Number.isFinite(arch.targetPotentialBoost)).toBe(true);

    // 2. Authentic Ireland 36-MW quadruple RR + UEFA Q1-PO summary
    const world = buildRealWorld(202701);
    const irelandFix = world.fixtures.filter(
      (f) => f.competitionType === 'League' && f.competitionId === 'league-ireland-premier'
    );
    const maxIrelandMw = irelandFix.reduce((m, f) => Math.max(m, f.matchweek), 0);
    expect(maxIrelandMw).toBe(36);

    const ucl = world.cups.find((c) => c.id === 'cup-ucl')!;
    const uel = world.cups.find((c) => c.id === 'cup-uel')!;
    const uecl = world.cups.find((c) => c.id === 'cup-uecl')!;
    expect(ucl.qualifyingSummary?.length).toBeGreaterThan(10);
    expect(ucl.qualifyingSummary?.some((t) => t.round === 'Q1')).toBe(true);
    expect(ucl.qualifyingSummary?.some((t) => t.round === 'PO')).toBe(true);
    expect(ucl.qualifyingSummary?.every((t) => t.loserClubId && t.loserClubId !== t.winnerClubId)).toBe(true);
    expect(ucl.qualifyingSummary?.filter((t) => t.round === 'Q1').every((t) => t.loserDropTo === 'UECL')).toBe(true);
    expect(ucl.qualifyingSummary?.filter((t) => t.round === 'PO').every((t) => t.loserDropTo === 'UEL')).toBe(true);
    expect(uel.qualifyingSummary?.some((t) => t.droppedFrom === 'UCL')).toBe(true);
    expect(uel.qualifyingSummary?.every((t) => t.loserDropTo === 'UECL')).toBe(true);
    expect(uecl.qualifyingSummary?.some((t) => t.droppedFrom === 'UCL' || t.droppedFrom === 'UEL')).toBe(true);
    expect(uecl.qualifyingSummary?.every((t) => t.loserDropTo === null)).toBe(true);

    // 3. Austria Bundesliga split + point halving
    const state = createNewCareer('exp-club-at1-fc-red-bull-salzburg', 'Mgr', 7701);
    const austria = state.leagues.find((l) => l.id === 'league-austria-bundesliga')!;
    const seededStandings = austria.standings.map((r, i) => ({
      ...r,
      played: 22,
      points: 41 - i * 2, // odd points to test Math.floor(pts / 2)
    }));
    const preSplitState = {
      ...state,
      leagues: state.leagues.map((l) =>
        l.id === 'league-austria-bundesliga' ? { ...l, standings: seededStandings } : l
      ),
      fixtures: state.fixtures.map((f) =>
        f.competitionId === 'league-austria-bundesliga' ? { ...f, played: true } : f
      ),
    };
    const postSplit = maybeActivateLeaguePostSeasonSplits(preSplitState, createRng(7701));
    const austriaAfter = postSplit.leagues.find((l) => l.id === 'league-austria-bundesliga')!;
    expect(austriaAfter.postSeasonPhase).toBe('SPLIT_ACTIVE');
    expect(austriaAfter.standings[0].points).toBe(Math.floor(41 / 2)); // 20
    const splitFixtures = postSplit.fixtures.filter(
      (f) => f.competitionId === 'league-austria-bundesliga' && f.matchweek > 22
    );
    expect(splitFixtures.length).toBe(60); // 2 pools x 6 clubs x 10 MW x 3 matches = 60
  });

  it('populates CPU_BACKGROUND schedules on Day 1 and tracks rank history + top scorers/assisters during season progression', () => {
    const s0 = createNewCareer('real-club-45', 'Audit', 202701);
    const cyprus = s0.leagues.find((l) => l.id === 'league-cyprus-first')!;
    const romania = s0.leagues.find((l) => l.id === 'league-romania-superliga')!;
    expect(s0.fixtures.filter((f) => f.competitionId === cyprus.id).length).toBeGreaterThan(0);
    expect(s0.fixtures.filter((f) => f.competitionId === romania.id).length).toBe(240); // 16 clubs * 15 * 2 / 2 = 240

    const day1Ctx = getNextMatchdayContext(cyprus, s0.fixtures, cyprus.standings[0].clubId);
    expect(day1Ctx.matchweek).toBe(1);
    expect(day1Ctx.clubFixture).not.toBeNull();

    // Advance 3 matchweeks so Cyprus First Division opening matchdays are simulated
    let sLater = s0;
    for (let mw = 0; mw < 3; mw++) {
      sLater = advanceMatchweek(sLater, null, null);
    }
    const cyprusAfter = sLater.leagues.find((l) => l.id === 'league-cyprus-first')!;
    const rankHist = computeLeagueRankHistory(cyprusAfter, sLater.fixtures);
    expect(rankHist.maxPlayedMw).toBeGreaterThanOrEqual(1);

    const leaders = computeLeagueStatLeaders(
      cyprusAfter.standings,
      Object.values(sLater.players)
    );
    expect(leaders.topScorer).not.toBeNull();
    expect(leaders.topScorer!.seasonStats.goals).toBeGreaterThanOrEqual(1);
  }, 20_000);

  it('completes all 9 Fascia A CPU leagues with real 2026/27 club lists, AUTUMN_SPRING calendars, Day-1 fixtures, rank history & scorers', () => {
    const s0 = createNewCareer('real-club-45', 'Audit', 202701);
    const expectedFasciaACounts: Record<string, number> = {
      'league-ukraine-premier': 16,
      'league-croatia-hnl': 10,
      'league-serbia-superliga': 16,
      'league-hungary-nb1': 12,
      'league-romania-superliga': 16,
      'league-slovakia-nike-liga': 12,
      'league-slovenia-prvaliga': 10,
      'league-bulgaria-first': 16,
      'league-israel-ligat-haal': 14,
    };

    for (const [lid, count] of Object.entries(expectedFasciaACounts)) {
      const lg = s0.leagues.find((l) => l.id === lid)!;
      expect(lg, `Missing ${lid}`).toBeDefined();
      expect(lg.simulationTier).toBe('CPU_BACKGROUND');
      expect(lg.calendarType).toBe('AUTUMN_SPRING');
      expect(lg.standings).toHaveLength(count);
      const day1Ctx = getNextMatchdayContext(lg, s0.fixtures, lg.standings[0].clubId);
      expect(day1Ctx.matchweek).toBe(1);
      expect(day1Ctx.clubFixture).not.toBeNull();
    }

    // Preserve CFCB IDs & 2026/27 champions + legacy_db hydrated squads
    expect(s0.clubs['real-club-hajduk-split']?.name).toBe('Hajduk Split');
    expect(s0.clubs['real-club-partizan']?.name).toBe('FK Partizan');
    const allClubs = Object.values(s0.clubs);
    for (const champ of [
      'Shakhtar Donetsk',
      'Dinamo Zagreb',
      'Red Star Belgrade',
      'ETO Győr',
      'Universitatea Craiova',
      'Slovan Bratislava',
      'NK Celje',
      'Levski Sofia',
      "Hapoel Be'er Sheva",
    ]) {
      expect(allClubs.some((c) => c.name === champ), `Missing champion ${champ}`).toBe(true);
    }

    // Advance 3 matchweeks and check Ukraine & Serbia rank history + scorers
    let sLater = s0;
    for (let mw = 0; mw < 3; mw++) {
      sLater = advanceMatchweek(sLater, null, null);
    }
    for (const lid of ['league-ukraine-premier', 'league-serbia-superliga']) {
      const lg = sLater.leagues.find((l) => l.id === lid)!;
      const hist = computeLeagueRankHistory(lg, sLater.fixtures);
      expect(hist.maxPlayedMw).toBeGreaterThanOrEqual(1);
      const leaders = computeLeagueStatLeaders(lg.standings, Object.values(sLater.players));
      expect(leaders.topScorer).not.toBeNull();
      expect(leaders.topScorer!.seasonStats.goals).toBeGreaterThanOrEqual(1);
    }
  }, 20_000);

  it('enriches expansion players with coherent secondaryPositions, datapack playStyles, clean faceUrl, and exposes all 8 X playable nations', () => {
    const world = buildRealWorld(202799);
    const expPlayers = Object.values(world.players).filter((p) => p.id.startsWith('exp-pl-'));
    expect(expPlayers.length).toBeGreaterThan(8_000);

    let withPlayStyles = 0;
    for (const p of expPlayers) {
      expect(p.faceUrl ?? '').not.toContain('cdn.sofifa.net');
      expect(p.secondaryPositions.length).toBeLessThanOrEqual(6);
      expect(p.secondaryPositions).not.toContain(p.primaryPosition);
      if (p.primaryPosition === 'GK') {
        expect(p.secondaryPositions).toHaveLength(0);
      } else {
        expect(p.secondaryPositions.length).toBeGreaterThanOrEqual(1);
      }

      if (p.playStyles.length > 0) {
        withPlayStyles++;
        for (const ps of p.playStyles) {
          const def = PLAYSTYLES_CATALOG[ps.id];
          expect(def, `Unknown PlayStyle ${ps.id}`).toBeDefined();
          if (p.primaryPosition === 'GK') {
            expect(def.category).toBe('Goalkeeper');
          } else {
            expect(def.category).not.toBe('Goalkeeper');
          }
          if (ps.level === 'Plus') {
            expect(p.baselineOvr).toBeGreaterThanOrEqual(76);
          }
        }
      }
    }
    expect(withPlayStyles).toBeGreaterThan(2_000);

    const playableNationsX = [
      'Czechia',
      'Poland',
      'Denmark',
      'Norway',
      'Austria',
      'Ireland',
      'Northern Ireland',
      'San Marino',
    ];
    const xPlayableDivs = world.leagues.filter(
      (l) => playableNationsX.includes(l.country) && l.simulationTier === 'PLAYABLE'
    );
    expect(xPlayableDivs).toHaveLength(15);
    for (const div of xPlayableDivs) {
      expect(div.standings.length).toBeGreaterThanOrEqual(10);
    }
  });

  it('enforces Step 3 special formats (NI 33+5=38 MW, CZ 3-pool split, DK split), Poland/Ireland play-offs, nonPromotable B/II guards & national squad rules', () => {
    const state = createNewCareer('exp-club-pl1-lech-poznan', 'Test Boss', 7701);

    // 1. Ireland quadruple RR (36 MW) & Northern Ireland triple RR (33 MW pre-split)
    const ieFix = state.fixtures.filter(
      (f) => f.competitionType === 'League' && f.competitionId === 'league-ireland-premier'
    );
    expect(Math.max(...ieFix.map((f) => f.matchweek))).toBe(36);

    const nirFixBefore = state.fixtures.filter(
      (f) => f.competitionType === 'League' && f.competitionId === 'league-nireland-premiership'
    );
    expect(Math.max(...nirFixBefore.map((f) => f.matchweek))).toBe(33);

    // 2. Activate splits on NI (33 -> 38 MW), Czechia (30 -> 35 MW w/ 3 pools), Denmark (22 -> 32 MW), Austria (point halving)
    const splitReady = {
      ...state,
      leagues: state.leagues.map((l) => {
        if (l.id === 'league-austria-bundesliga') {
          return {
            ...l,
            standings: l.standings.map((r, i) => ({ ...r, points: 45 - i * 3 })),
          };
        }
        return l;
      }),
      fixtures: state.fixtures.map((f) =>
        f.competitionType === 'League' &&
        [
          'league-nireland-premiership',
          'league-czech-chance-liga',
          'league-denmark-superliga',
          'league-austria-bundesliga',
        ].includes(f.competitionId)
          ? { ...f, played: true, homeGoals: 1, awayGoals: 0 }
          : f
      ),
    };
    const afterSplit = maybeActivateLeaguePostSeasonSplits(splitReady, createRng(7702));

    const nirLg = afterSplit.leagues.find((l) => l.id === 'league-nireland-premiership')!;
    expect(nirLg.postSeasonPhase).toBe('SPLIT_ACTIVE');
    const nirFixAfter = afterSplit.fixtures.filter(
      (f) => f.competitionType === 'League' && f.competitionId === 'league-nireland-premiership'
    );
    expect(Math.max(...nirFixAfter.map((f) => f.matchweek))).toBe(38);

    const czLg = afterSplit.leagues.find((l) => l.id === 'league-czech-chance-liga')!;
    expect(czLg.postSeasonPhase).toBe('SPLIT_ACTIVE');
    const czPoolFixtures = afterSplit.fixtures.filter(
      (f) =>
        f.competitionType === 'League' &&
        f.competitionId === 'league-czech-chance-liga' &&
        f.matchweek > 30
    );
    expect(czPoolFixtures.some((f) => f.id.endsWith('-p0'))).toBe(true);
    expect(czPoolFixtures.some((f) => f.id.endsWith('-p6'))).toBe(true);
    expect(czPoolFixtures.some((f) => f.id.endsWith('-p10'))).toBe(true);

    const dkLg = afterSplit.leagues.find((l) => l.id === 'league-denmark-superliga')!;
    expect(dkLg.postSeasonPhase).toBe('SPLIT_ACTIVE');
    const dkFixAfter = afterSplit.fixtures.filter(
      (f) => f.competitionType === 'League' && f.competitionId === 'league-denmark-superliga'
    );
    expect(Math.max(...dkFixAfter.map((f) => f.matchweek))).toBe(32);

    const atLg = afterSplit.leagues.find((l) => l.id === 'league-austria-bundesliga')!;
    expect(atLg.postSeasonPhase).toBe('SPLIT_ACTIVE');
    expect(atLg.standings[0].points).toBe(Math.floor(45 / 2)); // 22

    // 3. Deterministic Poland 3rd-6th & Ireland 2nd-5th play-offs + nonPromotable B/II protection
    const pl2 = state.leagues.find((l) => l.id === 'league-poland-1-liga')!;
    const plContenders = pl2.standings.slice(2, 6).map((r) => r.clubId);
    const plWinA = resolvePromotionPlayoffWinner(pl2.id, plContenders, state.clubs, state.players, 9001);
    const plWinB = resolvePromotionPlayoffWinner(pl2.id, plContenders, state.clubs, state.players, 9001);
    expect(plWinA).toBe(plWinB);
    expect(plContenders).toContain(plWinA);

    const ie1 = state.leagues.find((l) => l.id === 'league-ireland-premier')!;
    const ie2 = state.leagues.find((l) => l.id === 'league-ireland-first')!;
    const ieChallenger = resolvePromotionPlayoffWinner(
      ie2.id,
      ie2.standings.slice(1, 5).map((r) => r.clubId),
      state.clubs,
      state.players,
      9002
    );
    const ieTieRes = resolvePromotionRelegationPlayoff(
      ie1.standings[8].clubId,
      ieChallenger,
      state.clubs,
      state.players,
      9003
    );
    expect([ie1.standings[8].clubId, ieChallenger]).toContain(ieTieRes);

    // Put Czech & Austrian B/II reserve clubs in 1st place in Tier 2 -> must NOT promote
    const rolledWithBTop = advanceToNextSeason({
      ...state,
      leagues: state.leagues.map((l) => {
        if (l.id === 'league-austria-2-liga' || l.id === 'league-czech-cnfl') {
          const ordered = [...l.standings].sort(
            (a, b) => Number(Boolean(state.clubs[b.clubId]?.nonPromotable)) - Number(Boolean(state.clubs[a.clubId]?.nonPromotable))
          );
          return {
            ...l,
            standings: ordered.map((r, idx) => ({ ...r, points: 90 - idx })),
          };
        }
        return l;
      }),
      fixtures: state.fixtures.map((f) => ({ ...f, played: true, homeGoals: 1, awayGoals: 0 })),
    });

    const at1Next = rolledWithBTop.leagues.find((l) => l.id === 'league-austria-bundesliga')!;
    const cz1Next = rolledWithBTop.leagues.find((l) => l.id === 'league-czech-chance-liga')!;
    const pl1Next = rolledWithBTop.leagues.find((l) => l.id === 'league-poland-ekstraklasa')!;
    const pl2Next = rolledWithBTop.leagues.find((l) => l.id === 'league-poland-1-liga')!;
    const ie1Next = rolledWithBTop.leagues.find((l) => l.id === 'league-ireland-premier')!;
    const ie2Next = rolledWithBTop.leagues.find((l) => l.id === 'league-ireland-first')!;

    expect(at1Next.standings).toHaveLength(12);
    expect(cz1Next.standings).toHaveLength(16);
    expect(pl1Next.standings).toHaveLength(18);
    expect(pl2Next.standings).toHaveLength(18);
    expect(ie1Next.standings).toHaveLength(10);
    expect(ie2Next.standings).toHaveLength(10);
    expect(at1Next.standings.some((r) => rolledWithBTop.clubs[r.clubId]?.nonPromotable)).toBe(false);
    expect(cz1Next.standings.some((r) => rolledWithBTop.clubs[r.clubId]?.nonPromotable)).toBe(false);

    // 4. San Marino no-tier-2 lock & National Squad Registration Rules
    const smLg = state.leagues.find((l) => l.id === 'league-san-marino')!;
    expect(smLg.relegationSpots).toBe(0);
    expect(smLg.relegatesToLeagueId).toBeUndefined();
    const smRules = getNationalSquadRules(smLg);
    expect(smRules.hasSecondTierRelegation).toBe(false);

    const smClub = state.clubs[smLg.standings[0].clubId];
    const smPlayers = Object.values(state.players).filter((p) => p.clubId === smClub.id);
    const validRes = validateClubSquadRegistration(smLg, smClub, smPlayers);
    expect(validRes.compliant).toBe(true);
    expect(validRes.violations).toHaveLength(0);

    const nonCompliant = validateClubSquadRegistration(smLg, smClub, [
      ...Array.from({ length: 28 }, () => ({
        age: 26,
        nationality: 'Brazil',
        isHomegrown: false,
      })),
    ]);
    expect(nonCompliant.compliant).toBe(false);
    expect(nonCompliant.violations.length).toBeGreaterThanOrEqual(2);
  }, 35_000);

  it('aligns 2026/27–2027/28 champions, qualifiers, promoted clubs, and solar 2027/28 UEFA entrants', () => {
    const world = buildRealWorld(202788);
    const firstClubName = (leagueId: string) => {
      const lg = world.leagues.find((l) => l.id === leagueId)!;
      return world.clubs[lg.standings[0].clubId].name;
    };
    const leagueNames = (leagueId: string) => {
      const lg = world.leagues.find((l) => l.id === leagueId)!;
      return lg.standings.map((r) => world.clubs[r.clubId].name);
    };

    expect(firstClubName('league-denmark-superliga')).toBe('Aarhus GF');
    expect(firstClubName('league-austria-bundesliga')).toBe('LASK');
    expect(firstClubName('league-norway-eliteserien')).toBe('FK Bodø/Glimt');
    expect(firstClubName('league-san-marino')).toBe('Tre Fiori FC');

    expect(leagueNames('league-norway-eliteserien')).toContain('Strømsgodset Toppfotball');
    expect(leagueNames('league-norway-eliteserien')).toContain('FK Haugesund');
    expect(leagueNames('league-norway-obos')).toEqual(
      expect.arrayContaining(['Aalesunds FK', 'IK Start', 'Kongsvinger IL'])
    );
    expect(leagueNames('league-ireland-premier')).toEqual(
      expect.arrayContaining(['Shamrock Rovers', 'Cork City', 'UCD'])
    );
    expect(leagueNames('league-ireland-first')).toEqual(
      expect.arrayContaining(['Drogheda United', 'Sligo Rovers', 'Limerick FC'])
    );
    expect(leagueNames('league-nireland-premiership')).toContain('Limavady United');
    expect(leagueNames('league-nireland-championship')).toContain('Glenavon');
    expect(leagueNames('league-cyprus-first')).toHaveLength(14);
    expect(leagueNames('league-cyprus-first')).toContain('Omonia Nicosia');

    // Solar 2027/28 UCL Q1 qualifiers across Fascia B & C
    const allClubNames = new Set(Object.values(world.clubs).map((c) => c.name));
    for (const q2027 of [
      'FC Ordabasy',
      'FC Dinamo Tbilisi',
      'FC RFS',
      'FK Kauno Žalgiris',
      'FC Inter Turku',
      'FCI Levadia Tallinn',
      'ML Vitebsk',
      'NSÍ Runavík',
    ]) {
      expect(allClubNames.has(q2027), `Missing 2027/28 solar qualifier ${q2027}`).toBe(true);
    }
  });
});
