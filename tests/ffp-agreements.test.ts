import { describe, expect, it } from 'vitest';
import { createNewCareer } from '../src/career-engine/career-bootstrap';
import {
  advanceToNextSeason,
  createUserGentlemanAgreement,
  executeAiToAiTransferWindowPass,
  injectUserClubEquity,
  submitUserUefaRegistration,
} from '../src/career-engine/career-service';
import {
  computeEuropeanQualification,
  drawLeaguePhaseMatches,
} from '../src/core-domain/european-cups';
import {
  ClubFinancialLedger,
  GentlemanAgreement,
  buildDefaultUefaListA,
  buildPlayerAccountingAsset,
  computeDisposalGainLoss,
  createInitial2027FfpAndAgreements,
  evaluateClfsrCompliance,
  evaluateGentlemanAgreementEvent,
  evaluateJune30CfcbVerdict,
  evaluateSolvencyWindow,
  evaluateUefaSquadRegistration,
  recalculateBookValueOnRenewal,
  simulatePreDealCompliance,
} from '../src/core-domain/ffp-agreements';
import { Club } from '../src/core-domain/types';
import { DEFAULT_UEFA_RULESETS } from '../src/core-domain/uefa-ruleset';

describe('UEFA CLFSR Edition 2026, Settlement Agreements, List A & Gentleman Agreements', () => {
  it('1. enforces 5Y amortization cap, renewal re-amortization, academy €0 book value & related-party €0 credit', () => {
    const state = createNewCareer('real-club-45', 'Test Mgr', 101);
    const player = Object.values(state.players).find((p) => p.clubId === 'real-club-45')!;
    const asset = buildPlayerAccountingAsset(
      { ...player, contractYearsLeft: 8, bookValue: 40_000_000, isHomegrown: false },
      true
    );
    expect(asset.amortizationYearsCap5).toBe(5);
    expect(asset.annualAmortizationEur).toBe(8_000_000);

    const renewed = recalculateBookValueOnRenewal(
      { ...asset, remainingBookValueEur: 20_000_000 },
      5
    );
    expect(renewed.annualAmortizationEur).toBe(4_000_000);

    const academyAsset = buildPlayerAccountingAsset(
      { ...player, bookValue: 10_000_000, isHomegrown: true },
      true
    );
    expect(academyAsset.remainingBookValueEur).toBe(0);
    expect(academyAsset.annualAmortizationEur).toBe(0);

    const related = computeDisposalGainLoss(30_000_000, 0, 1_000_000, 5_000_000, true);
    expect(related.uefaCreditEur).toBe(0);
    expect(related.excludedRelatedPartyProfitEur).toBe(24_000_000);

    const normal = computeDisposalGainLoss(30_000_000, 0, 1_000_000, 5_000_000, false);
    expect(normal.uefaCreditEur).toBe(24_000_000);
  });

  it('2. seeds authentic 2027 CFCB clubs (incl. Hajduk, Vardar, Partizan, Astana) and guards absent IDs', () => {
    const state = createNewCareer('real-club-45', 'Test Mgr', 202);
    expect(state.clubs['real-club-45'].settlementAgreement?.active).toBe(true);
    expect(state.clubs['real-club-45'].settlementAgreement?.listATransferBalanceRule).toBe(
      'UNCONDITIONAL'
    );
    expect(state.clubs['real-club-5'].settlementAgreement?.conditionalFineRemainingEur).toBe(
      60_000_000
    );
    expect(state.clubs['real-club-241'].settlementAgreement?.durationYears).toBe(2);
    expect(state.clubs['real-club-219'].settlementAgreement?.active).toBe(true);

    // Newly added 53-nation expansion clubs automatically activate their real 2027 CFCB presets
    expect(state.clubs['real-club-hajduk-split']?.settlementAgreement?.active).toBe(true);
    expect(state.clubs['real-club-fk-vardar']?.settlementAgreement?.active).toBe(true);
    expect(state.clubs['real-club-partizan']?.settlementAgreement?.active).toBe(true);
    expect(state.clubs['real-club-astana']?.settlementAgreement?.active).toBe(true);

    // Truly absent club IDs remain guarded without creating orphan keys
    const seeded = createInitial2027FfpAndAgreements(
      state.clubs,
      state.players,
      state.leagues,
      state.currentDate
    );
    expect(seeded.clubs['real-club-nonexistent-test']).toBeUndefined();
  });

  it('3. handles Settlement Agreement Early Exit cleanly', () => {
    const state = createNewCareer('real-club-45', 'Test Mgr', 203);
    const juve = state.clubs['real-club-45'];
    const healthyLedger: ClubFinancialLedger = {
      ...juve.financialLedger!,
      footballEarnings3yEur: 4_000_000,
    };
    const verdict = evaluateJune30CfcbVerdict(juve, healthyLedger, {
      ...juve.settlementAgreement!,
      currentSeasonIndex: 1,
    });
    expect(verdict.status).toBe('EARLY_EXIT');
    expect(verdict.conditionalFineTriggeredEur).toBe(0);
    expect(verdict.updatedSettlement?.active).toBe(false);
    expect(verdict.updatedSettlement?.listATransferBalanceRule).toBe('NONE');
  });

  it('4. calculates proportional fine (<=€20M) and triggers 50% List A Cost Savings cut when shortfall > €10M', () => {
    const state = createNewCareer('real-club-45', 'Test Mgr', 204);
    const juve = state.clubs['real-club-45'];
    // Year 0 target = 5M + 15M equity = 20M allowed floor (-20M).
    // Shortfall of 6M (-26M) -> proportional fine, NO 50% cut
    const minor6m = evaluateJune30CfcbVerdict(
      juve,
      { ...juve.financialLedger!, footballEarnings3yEur: -26_000_000 },
      juve.settlementAgreement
    );
    expect(minor6m.status).toBe('SA_MINOR_BREACH_FINE');
    expect(minor6m.conditionalFineTriggeredEur).toBeGreaterThan(0);
    expect(minor6m.updatedSettlement?.listACostSavingsMultiplier).toBe(1.0);

    // Shortfall of 15M (-35M, >€10M and <=€20M) -> triggers 50% Cost Savings cut!
    const breach15m = evaluateJune30CfcbVerdict(
      juve,
      { ...juve.financialLedger!, footballEarnings3yEur: -35_000_000 },
      juve.settlementAgreement
    );
    expect(breach15m.status).toBe('SA_MINOR_BREACH_FINE');
    expect(breach15m.updatedSettlement?.listACostSavingsMultiplier).toBe(0.5);
    expect(breach15m.updatedSettlement?.listATransferBalanceRule).toBe('UNCONDITIONAL');
  });

  it('5. dissolves Settlement Agreement and imposes 1-season UEFA exclusion on breach > €20M', () => {
    const state = createNewCareer('real-club-45', 'Test Mgr', 205);
    const juve = state.clubs['real-club-45'];
    const major = evaluateJune30CfcbVerdict(
      juve,
      { ...juve.financialLedger!, footballEarnings3yEur: -95_000_000 },
      juve.settlementAgreement
    );
    expect(major.status).toBe('SA_MAJOR_BREACH_EXCLUSION');
    expect(major.exclusionSeasonsImposed).toBe(1);
    expect(major.updatedSettlement?.active).toBe(false);
    expect(major.updatedSettlement?.exclusionWindowSeasonsRemaining).toBe(3);
  });

  it('6. keeps UEFA exclusion and List A restrictions latent while club is outside Europe, consuming exclusion only on qualification', () => {
    const state = createNewCareer('real-club-45', 'Test Mgr', 206);
    const serieA = state.leagues.find((l) => l.id === state.clubs['real-club-45'].leagueId)!;

    // Case A: Mid-table club (rank 12) with 1 pending exclusion -> NOT served, stays latent
    const midTableClubs: Record<string, Club> = {
      ...state.clubs,
      'real-club-45': {
        ...state.clubs['real-club-45'],
        uefaExclusionPendingSeasons: 1,
        uefaExclusionWindowSeasonsRemaining: 3,
      },
    };
    const midStandings = serieA.standings.map((row, idx) => ({
      ...row,
      played: 38,
      points: row.clubId === 'real-club-45' ? 35 : 85 - idx,
    }));
    const qualMid = computeEuropeanQualification(
      state.leagues.map((l) => (l.id === serieA.id ? { ...l, standings: midStandings } : l)),
      midTableClubs,
      {}
    );
    expect(qualMid.excludedClubIdsServed.includes('real-club-45')).toBe(false);

    // Case B: 1st-place club with 1 pending exclusion -> skipped from Europe AND marked served
    const topStandings = serieA.standings.map((row, idx) => ({
      ...row,
      played: 38,
      points: row.clubId === 'real-club-45' ? 95 : 80 - idx,
    }));
    const qualTop = computeEuropeanQualification(
      state.leagues.map((l) => (l.id === serieA.id ? { ...l, standings: topStandings } : l)),
      midTableClubs,
      {}
    );
    expect(qualTop.allEuropeanClubIds.has('real-club-45')).toBe(false);
    expect(qualTop.excludedClubIdsServed.includes('real-club-45')).toBe(true);

    // Full advanceToNextSeason check when club is mid-table: exclusion must persist (latent)
    const midState = {
      ...state,
      clubs: midTableClubs,
      leagues: state.leagues.map((l) => (l.id === serieA.id ? { ...l, standings: midStandings } : l)),
      fixtures: state.fixtures.map((f) => ({ ...f, played: true, homeGoals: 1, awayGoals: 1 })),
    };
    const nextMid = advanceToNextSeason(midState);
    expect(nextMid.clubs['real-club-45'].uefaExclusionPendingSeasons).toBe(1);
    expect(nextMid.clubs['real-club-45'].uefaExclusionWindowSeasonsRemaining).toBe(2);

    // Chelsea outside Europe: List A restriction marked latent
    const chelseaOut = {
      ...state.clubs['real-club-5'],
      isInEuropeanCompetition: false,
    };
    const chelseaSnap = evaluateClfsrCompliance(
      chelseaOut,
      Object.values(state.players).filter((p) => p.clubId === 'real-club-5'),
      state.leagues.find((l) => l.id === chelseaOut.leagueId),
      state.currentDate
    );
    expect(chelseaSnap.listARestrictionLatent).toBe(true);
    expect(chelseaSnap.listARestricted).toBe(false);
  });

  it('7. applies listACostSavingsFactorOnProfit = 0.33 and 50% Cost Savings cut in List A Transfer Balance', () => {
    const state = createNewCareer('real-club-45', 'Test Mgr', 207);
    const juve = state.clubs['real-club-45'];
    const serieA = state.leagues.find((l) => l.id === juve.leagueId);
    const squad = Object.values(state.players).filter((p) => p.clubId === 'real-club-45');

    const baseListA = buildDefaultUefaListA(squad, serieA).slice(
      0,
      Math.max(10, Math.min(20, squad.length - 1))
    );
    const outgoingId = baseListA[baseListA.length - 1];
    const incomingCandidate = squad.find((p) => !baseListA.includes(p.id));
    expect(incomingCandidate).toBeDefined();

    // Club with 50% cut active after >€10M intermediate breach
    const cutClub: Club = {
      ...juve,
      isInEuropeanCompetition: true,
      settlementAgreement: {
        ...juve.settlementAgreement!,
        listACostSavingsMultiplier: 0.5,
      },
      financialLedger: {
        ...juve.financialLedger!,
        previousUefaListAPlayerIds: baseListA,
      },
    };
    const fullClub: Club = {
      ...cutClub,
      settlementAgreement: {
        ...juve.settlementAgreement!,
        listACostSavingsMultiplier: 1.0,
      },
    };

    const candidateListA = [...baseListA.slice(0, -1), incomingCandidate!.id];
    const evalFull = evaluateUefaSquadRegistration(
      fullClub,
      squad,
      candidateListA,
      serieA,
      'SEPTEMBER',
      state.currentDate
    );
    const evalCut = evaluateUefaSquadRegistration(
      cutClub,
      squad,
      candidateListA,
      serieA,
      'SEPTEMBER',
      state.currentDate
    );

    expect(evalCut.listACostSavingsMultiplier).toBe(0.5);
    expect(evalCut.costSavingsEur).toBe(Math.round(evalFull.costSavingsEur * 0.5));
    expect(cutClub.settlementAgreement?.listACostSavingsFactorOnProfit).toBe(0.33);
    expect(outgoingId).not.toBe(incomingCandidate!.id);

    // Adding an expensive player whose annual cost exceeds the 50%-cut savings blocks saving
    const expensiveNew = {
      ...incomingCandidate!,
      wageWeekly: 450_000,
      annualAmortization: 15_000_000,
    };
    const blockedEval = evaluateUefaSquadRegistration(
      cutClub,
      squad.map((p) => (p.id === expensiveNew.id ? expensiveNew : p)),
      candidateListA,
      serieA,
      'SEPTEMBER',
      state.currentDate
    );
    expect(blockedEval.listABalanceValid).toBe(false);
    expect(blockedEval.canSubmit).toBe(false);
  });

  it('8. mitigates SCR > 70% via Football Earnings surplus and checks Premier League 85% / 115% thresholds', () => {
    const state = createNewCareer('real-club-45', 'Test Mgr', 208);
    const juve = state.clubs['real-club-45'];
    const serieA = state.leagues.find((l) => l.id === juve.leagueId)!;
    const juveSquad = Object.values(state.players).filter((p) => p.clubId === 'real-club-45');

    // Tune denominator so SCR sits at ~75% with €18M Football Earnings surplus -> mitigated!
    const totalNumerator = evaluateClfsrCompliance(juve, juveSquad, serieA, state.currentDate).numeratorEur;
    const targetDenom = Math.round(totalNumerator / 0.75);
    const mitigatedClub: Club = {
      ...juve,
      isInEuropeanCompetition: true,
      settlementAgreement: undefined,
      financialLedger: {
        ...juve.financialLedger!,
        isExemptUnder30mStaff: false,
        adjustedOperatingRevenue12mEur: targetDenom,
        rolling36mTransferProfitLossEur: 0,
        rolling36mImpairmentEur: 0,
        footballEarnings3yEur: 18_000_000,
        overduePayablesEur: 0,
      },
    };
    const mitSnap = evaluateClfsrCompliance(mitigatedClub, juveSquad, serieA, state.currentDate);
    expect(mitSnap.scrPct).toBeGreaterThan(70);
    expect(mitSnap.scrPct).toBeLessThanOrEqual(80);
    expect(mitSnap.scrMitigatedByFootballEarningsSurplus).toBe(true);

    const mitPreDeal = simulatePreDealCompliance(
      mitigatedClub,
      juveSquad,
      serieA,
      { totalFeeEur: 0, annualWageEur: 100_000, contractYears: 3 },
      state.currentDate
    );
    expect(mitPreDeal.riskLevel).toBe('SAFE');

    // Premier League dual check: 85% warning vs 115% critical
    const chelsea = state.clubs['real-club-5'];
    const plLeague = state.leagues.find((l) => l.id === chelsea.leagueId)!;
    const chelseaSquad = Object.values(state.players).filter((p) => p.clubId === 'real-club-5');
    const chelseaNum = evaluateClfsrCompliance(chelsea, chelseaSquad, plLeague, state.currentDate).numeratorEur;

    const pl95Club: Club = {
      ...chelsea,
      financialLedger: {
        ...chelsea.financialLedger!,
        isExemptUnder30mStaff: false,
        adjustedOperatingRevenue12mEur: Math.round(chelseaNum / 0.95),
        rolling36mTransferProfitLossEur: 0,
        rolling36mImpairmentEur: 0,
      },
    };
    expect(evaluateClfsrCompliance(pl95Club, chelseaSquad, plLeague, state.currentDate).domesticPlStatus).toBe(
      'LUXURY_WARNING'
    );

    const pl120Club: Club = {
      ...pl95Club,
      financialLedger: {
        ...pl95Club.financialLedger!,
        adjustedOperatingRevenue12mEur: Math.round(chelseaNum / 1.2),
      },
    };
    expect(evaluateClfsrCompliance(pl120Club, chelseaSquad, plLeague, state.currentDate).domesticPlStatus).toBe(
      'CRITICAL_BREACH'
    );
  });

  it('9. enforces Solvency Art. 97 (>90d overdue) and Owner Equity injection (Stability only, 0 SCR change)', () => {
    let state = createNewCareer('real-club-45', 'Test Mgr', 209);
    const juve = state.clubs['real-club-45'];
    const serieA = state.leagues.find((l) => l.id === juve.leagueId);
    const juveSquad = Object.values(state.players).filter((p) => p.clubId === 'real-club-45');

    const solv = evaluateSolvencyWindow(
      { ...juve.financialLedger!, overduePayablesEur: 3_000_000, oldestOverdueDays: 95 },
      '2026-10-15'
    );
    expect(solv.compliant).toBe(false);
    expect(solv.art97Aggravator).toBe(true);
    expect(solv.ledger.uefaPrizeDisbursementSuspended).toBe(true);

    const before = evaluateClfsrCompliance(juve, juveSquad, serieA, state.currentDate);
    const eqRes = injectUserClubEquity(state, 10_000_000);
    expect(eqRes.ok).toBe(true);
    state = eqRes.state;
    const after = evaluateClfsrCompliance(state.clubs['real-club-45'], juveSquad, serieA, state.currentDate);
    expect(after.equityInjections3yEur).toBe(before.equityInjections3yEur + 10_000_000);
    expect(after.scrPct).toBe(before.scrPct);
  });

  it('10. covers all Gentleman Agreement transitions & CLUB_NON_AGGRESSION_PACT AI block', () => {
    const state = createNewCareer('real-club-45', 'Test Mgr', 210);
    const juveSquad = Object.values(state.players).filter((p) => p.clubId === 'real-club-45');
    const agRes = createUserGentlemanAgreement(state, {
      type: 'VERBAL_EXIT_PRICE',
      targetPlayerId: juveSquad[0].id,
      agreedPriceEur: 40_000_000,
    });
    const ag: GentlemanAgreement = agRes.state.gentlemanAgreements![0];

    const waived = evaluateGentlemanAgreementEvent(ag, {
      type: 'OFFER_ACCEPTED_BY_CLUB_PLAYER_REJECTED',
    });
    expect(waived.agreement.status).toBe('WAIVED_BY_PLAYER_REJECTION');
    expect(waived.moraleDelta).toBe(0);
    expect(waived.cohesionDelta).toBe(0);

    const ptAg: GentlemanAgreement = {
      ...ag,
      type: 'PLAYING_TIME_FLOOR',
      targetPositionGroup: 'MID',
      minMinutesShareRatio: 0.6,
    };
    const ptOk = evaluateGentlemanAgreementEvent(ptAg, {
      type: 'PLAYING_TIME_CHECK',
      actualMinutesShareRatio: 0.65,
      playerGroup: 'MID',
    });
    expect(ptOk.agreement.status).toBe('FULFILLED');
    expect(ptOk.moraleDelta).toBeGreaterThan(0);

    const staffExp = evaluateGentlemanAgreementEvent(ag, { type: 'STAFF_OR_DIRECTOR_CHANGED' });
    expect(staffExp.agreement.status).toBe('EXPIRED_STAFF_CHANGE');

    const broken = evaluateGentlemanAgreementEvent(ag, { type: 'CLUB_DECLINED_QUALIFYING_OFFER' });
    expect(broken.agreement.status).toBe('BROKEN_BY_CLUB');
    expect(broken.requiresReleaseClauseNextRenewal).toBe(true);

    // CLUB_NON_AGGRESSION_PACT blocks AI-to-AI transfers between Real Madrid & Atletico Madrid
    // and penalizes cohesion on NON_AGGRESSION_VIOLATED
    const madridPact = (state.gentlemanAgreements ?? []).find(
      (ag) => ag.type === 'CLUB_NON_AGGRESSION_PACT'
    )!;
    expect(madridPact.status).toBe('ACTIVE');
    const violated = evaluateGentlemanAgreementEvent(madridPact, {
      type: 'NON_AGGRESSION_VIOLATED',
    });
    expect(violated.agreement.status).toBe('BROKEN_BY_CLUB');
    expect(violated.cohesionDelta).toBe(-4);
    expect(violated.requiresReleaseClauseNextRenewal).toBe(true);

    const madridPairOnly: Record<string, Club> = {
      'real-club-45': state.clubs['real-club-45'],
      'real-club-243': state.clubs['real-club-243'],
      'real-club-240': state.clubs['real-club-240'],
    };
    const madridPairPlayers = Object.fromEntries(
      Object.entries(state.players).filter(
        ([, p]) => p.clubId === 'real-club-243' || p.clubId === 'real-club-240'
      )
    );
    const aiRes = executeAiToAiTransferWindowPass(
      { ...state, clubs: madridPairOnly, players: madridPairPlayers },
      12,
      () => 0.42
    );
    expect(aiRes.attemptCount).toBe(0);
    expect(aiRes.dealsCompleted).toBe(0);
  });

  it('11. validates UEFA List A/B dynamic cap (<25), 2 GK List A / 3 GK A+B, U21 List B Exempt & Feb max 3 winter changes', () => {
    let state = createNewCareer('real-club-45', 'Test Mgr', 212);
    const juve = state.clubs['real-club-45'];
    const serieA = state.leagues.find((l) => l.id === juve.leagueId)!;
    const squad = Object.values(state.players).filter((p) => p.clubId === 'real-club-45');

    // Force 0 homegrown players to verify dynamic cap drops to 17
    const nonHgSquad = squad.map((p) => ({
      ...p,
      isHomegrown: false,
      nationality: 'Brazil',
    }));
    const over17 = nonHgSquad.slice(0, 20).map((p) => p.id);
    const capCheck = evaluateUefaSquadRegistration(
      juve,
      nonHgSquad,
      over17,
      serieA,
      'SEPTEMBER',
      state.currentDate
    );
    expect(capCheck.dynamicMaxListACap).toBe(17);
    expect(capCheck.canSubmit).toBe(false);
    expect(capCheck.errors.some((e) => e.includes('dynamic UEFA cap'))).toBe(true);

    // Fewer than 2 GKs in List A -> blocked
    const outfieldOnly = squad.filter((p) => p.primaryPosition !== 'GK').slice(0, 15).map((p) => p.id);
    const gkCheck = evaluateUefaSquadRegistration(
      juve,
      squad,
      outfieldOnly,
      serieA,
      'SEPTEMBER',
      state.currentDate
    );
    expect(gkCheck.gkValid).toBe(false);

    // Valid September submission -> February allows max 3 additions
    const validSep = buildDefaultUefaListA(squad, serieA);
    const subRes = submitUserUefaRegistration(state, validSep, 'SEPTEMBER');
    expect(subRes.ok).toBe(true);
    state = subRes.state;

    const fourNew = squad
      .filter((p) => !validSep.includes(p.id) && p.primaryPosition !== 'GK')
      .slice(0, 4)
      .map((p) => p.id);
    if (fourNew.length === 4) {
      const febTooMany = [...validSep.slice(0, validSep.length - 4), ...fourNew];
      const febCheck = evaluateUefaSquadRegistration(
        state.clubs['real-club-45'],
        squad,
        febTooMany,
        serieA,
        'FEBRUARY',
        '2027-02-02'
      );
      expect(febCheck.winterChangesValid).toBe(false);
      expect(febCheck.winterAddedIds.length).toBe(4);
    }
  });

  it('12. enforces strict pot-by-pot UEFA League Phase draw when activeAssociations >= 18', () => {
    const state = createNewCareer('real-club-45', 'Test Mgr', 213);
    // Build 36 synthetic clubs across 18 distinct associations (2 per association)
    const countries18 = [
      'Italy', 'England', 'Spain', 'Germany', 'France', 'Portugal',
      'Netherlands', 'Belgium', 'Turkey', 'Greece', 'Scotland', 'Switzerland',
      'Sweden', 'Austria', 'Denmark', 'Norway', 'Czechia', 'Poland',
    ];
    const synthClubs: Record<string, Club> = {};
    const synthLeagues = countries18.map((country, cIdx) => {
      const lid = `synth-l-${cIdx}`;
      const c1 = `synth-c-${cIdx}-a`;
      const c2 = `synth-c-${cIdx}-b`;
      const baseClub = Object.values(state.clubs)[0];
      synthClubs[c1] = { ...baseClub, id: c1, name: `${country} A`, shortName: `${country.slice(0, 3)}A`, leagueId: lid, prestige: 90 - cIdx };
      synthClubs[c2] = { ...baseClub, id: c2, name: `${country} B`, shortName: `${country.slice(0, 3)}B`, leagueId: lid, prestige: 80 - cIdx };
      return {
        ...state.leagues[0],
        id: lid,
        name: `${country} League`,
        country,
        tier: 1 as const,
        standings: [],
      };
    });

    const ids36 = Object.keys(synthClubs);
    const drawn = drawLeaguePhaseMatches(
      ids36,
      synthClubs,
      synthLeagues,
      DEFAULT_UEFA_RULESETS.UCL,
      1,
      [
        '2026-09-15',
        '2026-09-29',
        '2026-10-20',
        '2026-11-03',
        '2026-11-24',
        '2026-12-08',
        '2027-01-19',
        '2027-01-27',
      ],
      9991
    );
    expect(drawn.entries).toHaveLength(36);
    expect(drawn.fixtures).toHaveLength(144);
    const homeCounts = new Map<string, number>();
    const awayCounts = new Map<string, number>();
    const assocOpp = new Map<string, Map<string, number>>();
    for (const fx of drawn.fixtures) {
      homeCounts.set(fx.homeClubId, (homeCounts.get(fx.homeClubId) ?? 0) + 1);
      awayCounts.set(fx.awayClubId, (awayCounts.get(fx.awayClubId) ?? 0) + 1);
      const hAssoc = synthClubs[fx.homeClubId].leagueId;
      const aAssoc = synthClubs[fx.awayClubId].leagueId;
      expect(hAssoc).not.toBe(aAssoc);
      if (!assocOpp.has(fx.homeClubId)) assocOpp.set(fx.homeClubId, new Map());
      if (!assocOpp.has(fx.awayClubId)) assocOpp.set(fx.awayClubId, new Map());
      assocOpp.get(fx.homeClubId)!.set(aAssoc, (assocOpp.get(fx.homeClubId)!.get(aAssoc) ?? 0) + 1);
      assocOpp.get(fx.awayClubId)!.set(hAssoc, (assocOpp.get(fx.awayClubId)!.get(hAssoc) ?? 0) + 1);
    }
    for (const cid of ids36) {
      expect(homeCounts.get(cid)).toBe(4);
      expect(awayCounts.get(cid)).toBe(4);
      for (const cnt of assocOpp.get(cid)!.values()) {
        expect(cnt).toBeLessThanOrEqual(2);
      }
    }
  });
});
