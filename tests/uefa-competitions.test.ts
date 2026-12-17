import { describe, expect, it } from 'vitest';
import {
  advanceCupRoundsIfReady,
  advanceToNextSeason,
} from '../src/career-engine/career-service';
import { createNewCareer } from '../src/career-engine/career-bootstrap';
import {
  UEFA_COUNTRY_QUOTAS,
  computeEuropeanQualification,
  createInitialUefaCoefficients,
  drawLeaguePhaseMatches,
  resolveTwoLeggedTie,
  rolloverEuropeanSeason,
  sortLeaguePhaseStandings,
} from '../src/core-domain/european-cups';
import {
  DEFAULT_UEFA_RULESETS,
  LeaguePhaseEntry,
  applyCardAndCheckReset,
  getUefaSeasonCalendar,
} from '../src/core-domain/uefa-ruleset';
import { buildRealWorld } from '../src/data-loader/real-world-loader';
import { createRng } from '../src/match-engine/prng';

describe('UEFA 2026/27 & 2027/28 Format Rulesets & Draw Engine', () => {
  it('configures 36-club Swiss rulesets, zero card fines, Art. 52.04 resets, and official calendars', () => {
    expect(DEFAULT_UEFA_RULESETS.UCL.leaguePhase.teamCount).toBe(36);
    expect(DEFAULT_UEFA_RULESETS.UCL.leaguePhase.potCount).toBe(4);
    expect(DEFAULT_UEFA_RULESETS.UCL.leaguePhase.matchesPerTeam).toBe(8);
    expect(DEFAULT_UEFA_RULESETS.UEL.leaguePhase.matchesPerTeam).toBe(8);
    expect(DEFAULT_UEFA_RULESETS.UECL.leaguePhase.potCount).toBe(6);
    expect(DEFAULT_UEFA_RULESETS.UECL.leaguePhase.matchesPerTeam).toBe(6);
    expect(DEFAULT_UEFA_RULESETS.UCL.discipline.finesEnabled).toBe(false);
    expect(DEFAULT_UEFA_RULESETS.UCL.discipline.expireYellowsAfterStage).toContain('QF');
    expect(DEFAULT_UEFA_RULESETS.UCL.knockout.awayGoalsRuleEnabled).toBe(false);
    expect(UEFA_COUNTRY_QUOTAS.Portugal.uefaRank).toBeLessThan(
      UEFA_COUNTRY_QUOTAS.Netherlands.uefaRank
    );

    const ucl26 = getUefaSeasonCalendar('UCL', 1);
    expect(ucl26.leaguePhaseDates[0]).toBe('2026-09-09');
    expect(ucl26.leaguePhaseDates[7]).toBe('2027-01-27');
    expect(ucl26.finalDate).toBe('2027-06-05');

    const ucl27 = getUefaSeasonCalendar('UCL', 2);
    expect(ucl27.leaguePhaseDates[0]).toBe('2027-09-08');
    expect(ucl27.finalDate).toBe('2028-05-27');
  });

  it('draws deterministic 36-club League Phase schedules with association protection for UCL, UEL, UECL', () => {
    const world = buildRealWorld(4242);
    const qual = computeEuropeanQualification(world.leagues, world.clubs, {});
    const leagueById = new Map(world.leagues.map((l) => [l.id, l]));

    const checks: {
      ids: string[];
      comp: 'UCL' | 'UEL' | 'UECL';
      expectedMatches: number;
      perClub: number;
    }[] = [
      { ids: qual.ucl36Ids, comp: 'UCL', expectedMatches: 144, perClub: 8 },
      { ids: qual.uel36Ids, comp: 'UEL', expectedMatches: 144, perClub: 8 },
      { ids: qual.uecl36Ids, comp: 'UECL', expectedMatches: 108, perClub: 6 },
    ];

    for (const c of checks) {
      const ruleSet = DEFAULT_UEFA_RULESETS[c.comp];
      const cal = getUefaSeasonCalendar(c.comp, 1);
      const drawA = drawLeaguePhaseMatches(
        c.ids,
        world.clubs,
        world.leagues,
        ruleSet,
        1,
        cal.leaguePhaseDates,
        77777
      );
      const drawB = drawLeaguePhaseMatches(
        c.ids,
        world.clubs,
        world.leagues,
        ruleSet,
        1,
        cal.leaguePhaseDates,
        77777
      );

      expect(drawA.entries.length).toBe(36);
      expect(drawA.fixtures.length).toBe(c.expectedMatches);
      expect(drawA.fixtures.map((f) => `${f.homeClubId}-${f.awayClubId}`)).toEqual(
        drawB.fixtures.map((f) => `${f.homeClubId}-${f.awayClubId}`)
      );

      const homeCount = new Map<string, number>();
      const awayCount = new Map<string, number>();
      const oppsByClub = new Map<string, Set<string>>();
      const assocOppCount = new Map<string, Map<string, number>>();
      for (const id of c.ids) {
        homeCount.set(id, 0);
        awayCount.set(id, 0);
        oppsByClub.set(id, new Set());
        assocOppCount.set(id, new Map());
      }

      for (const fx of drawA.fixtures) {
        const hAssoc = leagueById.get(world.clubs[fx.homeClubId].leagueId)?.country;
        const aAssoc = leagueById.get(world.clubs[fx.awayClubId].leagueId)?.country;
        expect(hAssoc).not.toBe(aAssoc);

        homeCount.set(fx.homeClubId, (homeCount.get(fx.homeClubId) ?? 0) + 1);
        awayCount.set(fx.awayClubId, (awayCount.get(fx.awayClubId) ?? 0) + 1);
        oppsByClub.get(fx.homeClubId)!.add(fx.awayClubId);
        oppsByClub.get(fx.awayClubId)!.add(fx.homeClubId);

        const hMap = assocOppCount.get(fx.homeClubId)!;
        hMap.set(aAssoc!, (hMap.get(aAssoc!) ?? 0) + 1);
        const aMap = assocOppCount.get(fx.awayClubId)!;
        aMap.set(hAssoc!, (aMap.get(hAssoc!) ?? 0) + 1);
      }

      for (const id of c.ids) {
        expect(homeCount.get(id)).toBe(c.perClub / 2);
        expect(awayCount.get(id)).toBe(c.perClub / 2);
        expect(oppsByClub.get(id)!.size).toBe(c.perClub);
        for (const cnt of assocOppCount.get(id)!.values()) {
          expect(cnt).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it('applies UEFA tiebreakers, Art. 52.04 discipline resets, and two-legged ET/Penalties resolution', () => {
    const entries: LeaguePhaseEntry[] = Array.from({ length: 36 }, (_, i) => ({
      clubId: `c${i + 1}`,
      associationId: `assoc-${i % 10}`,
      clubCoefficient: 100 - i,
      pot: Math.floor(i / 9) + 1,
      played: 8,
      wins: i < 8 ? 6 : i < 24 ? 3 : 1,
      draws: 1,
      losses: 1,
      goalsFor: 20 - Math.floor(i / 2),
      goalsAgainst: 8 + Math.floor(i / 3),
      awayGoalsFor: 8 - (i % 4),
      awayWins: 2,
      disciplinaryPoints: i,
      points: 36 - i,
      opponentIds: [],
      qualificationStatus: 'PENDING',
    }));

    const sorted = sortLeaguePhaseStandings(entries, DEFAULT_UEFA_RULESETS.UCL, true);
    expect(sorted[0].qualificationStatus).toBe('R16_DIRECT');
    expect(sorted[7].qualificationStatus).toBe('R16_DIRECT');
    expect(sorted[8].qualificationStatus).toBe('KO_PLAYOFF_SEEDED');
    expect(sorted[15].qualificationStatus).toBe('KO_PLAYOFF_SEEDED');
    expect(sorted[16].qualificationStatus).toBe('KO_PLAYOFF_UNSEEDED');
    expect(sorted[23].qualificationStatus).toBe('KO_PLAYOFF_UNSEEDED');
    expect(sorted[24].qualificationStatus).toBe('ELIMINATED');
    expect(sorted[35].qualificationStatus).toBe('ELIMINATED');

    // Art. 52.04: 3 yellow cards trigger 1-match ban, 0 EUR fine, QF reset clears yellows
    let disc = {
      playerId: 'p1',
      competitionId: 'UCL' as const,
      yellowCardsActive: 0,
      pendingSuspensionMatches: 0,
      yellowBanPendingMatches: 0,
      redCardsSeason: 0,
    };
    const r1 = applyCardAndCheckReset(disc, 3, 0, null, DEFAULT_UEFA_RULESETS.UCL);
    expect(r1.fineEur).toBe(0);
    expect(r1.triggeredYellowBan).toBe(true);
    expect(r1.nextState.pendingSuspensionMatches).toBe(1);

    const r2 = applyCardAndCheckReset(r1.nextState, 0, 0, 'QF', DEFAULT_UEFA_RULESETS.UCL);
    expect(r2.nextState.yellowCardsActive).toBe(0);
    expect(r2.nextState.pendingSuspensionMatches).toBe(0);

    // Two-legged tie level on aggregate triggers ET / Penalties
    const tie = resolveTwoLeggedTie({
      leg1HomeGoals: 2,
      leg1AwayGoals: 1,
      leg2HomeGoals: 2,
      leg2AwayGoals: 1,
      leg2HomeClubId: 'seeded',
      leg2AwayClubId: 'unseeded',
      rng: createRng(101),
    });
    expect(['seeded', 'unseeded']).toContain(tie.winnerClubId);
    expect(tie.wentToExtraTime).toBe(true);
  });

  it('simulates full UCL Swiss-36 + KO Play-Offs -> R16 -> QF -> SF -> Final and rolls over coefficients', () => {
    let state = createNewCareer('real-club-1', 'Test Boss', 555);
    const rng = createRng(999);

    const getUcl = () => state.cups.find((c) => c.id === 'cup-ucl')!;
    expect(getUcl().stage).toBe('LEAGUE_PHASE');

    // Step through all 17 rounds of UCL (8 League Phase MDs + 4 two-legged KO rounds + Final)
    for (let step = 0; step < 20 && !getUcl().championClubId; step++) {
      const ucl = getUcl();
      const targetDate = ucl.roundDates?.[ucl.currentRoundIndex] ?? '2027-06-10';
      state = {
        ...state,
        currentDate: targetDate,
        fixtures: state.fixtures.map((f) =>
          f.competitionType === 'Cup' && f.competitionId === 'cup-ucl'
            ? { ...f, played: true }
            : f
        ),
      };
      const res = advanceCupRoundsIfReady(state, rng.nextFloat, true);
      state = { ...state, cups: res.cups };
    }

    const finalUcl = getUcl();
    expect(finalUcl.championClubId).toBeDefined();
    expect(finalUcl.knockoutTies?.filter((t) => t.stage === 'KO_PLAYOFF').length).toBe(8);
    expect(finalUcl.knockoutTies?.filter((t) => t.stage === 'R16').length).toBe(8);
    expect(finalUcl.knockoutTies?.filter((t) => t.stage === 'QF').length).toBe(4);
    expect(finalUcl.knockoutTies?.filter((t) => t.stage === 'SF').length).toBe(2);
    expect(finalUcl.knockoutTies?.filter((t) => t.stage === 'FINAL').length).toBe(1);

    const rolled = rolloverEuropeanSeason(
      createInitialUefaCoefficients(),
      state.cups,
      state.leagues,
      state.clubs
    );
    expect(rolled.titleHolders.UCL).toBe(finalUcl.championClubId);
    expect(rolled.epsCountries.length).toBe(2);
    expect(rolled.epsCountries[0]).not.toBe(rolled.epsCountries[1]);

    const nextSeason = advanceToNextSeason(state);
    expect(nextSeason.season).toBe(2);
    expect(nextSeason.uefaCoefficients?.titleHolders.UCL).toBe(finalUcl.championClubId);
  }, 35_000);
});
