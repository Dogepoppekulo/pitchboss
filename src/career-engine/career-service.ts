import {
  awardCoachMatchWinXp,
  computeCoachTacticalEffects,
  createInitialCoachingStaff,
  deriveCoachMatchVision,
  generateWeeklyCoachMarket,
  getBoardStaffExpansionInfo,
  positionGroupToDepartment,
  syncDerivedCoachVision,
} from '../core-domain/coaching-staff';
import {
  advancePlayerRoleMastery,
  advancePlayerTechnicalStarTraining,
  canStartTechnicalStarTraining,
  getDevelopmentPlanById,
  getDevelopmentPlanForPlayer,
  TECHNICAL_STAR_UPGRADE_CONFIG,
} from '../core-domain/development-plans';
import {
  evaluateOutgoingLoanFit,
  simulateBiMonthlyRushTournament,
  simulateWeeklyU18PrimaveraRound,
} from '../core-domain/academy-ecosystem';
import {
  RESERVE_TEAM_CREATION_COST,
  canCreateReserveTeam,
  generateReserveClubAndSquad,
} from '../core-domain/b-teams';
import {
  addDays,
  assignFixtureDates,
  formatShortCalendarDate,
  getDayOfWeek,
  getSeasonEndDate,
  getSeasonStartDate,
  isTransferWindowOpenOnDate,
} from '../core-domain/calendar';
import { deriveCalendarStepSeed } from '../core-domain/calendar-sim';
import {
  buildKnockoutPlayoffTies,
  buildMainKnockoutBracket,
  buildSeasonalCups,
  createInitialUefaCoefficients,
  recomputeLeaguePhaseTable,
  resolveTwoLeggedTie,
  rolloverEuropeanSeason,
  syncUserCupFixtures,
} from '../core-domain/european-cups';
import {
  CompetitionStage,
  DEFAULT_UEFA_RULESETS,
  EuropeanCompetitionId,
  PlayerDisciplinaryState,
  applyCardAndCheckReset,
  getUefaSeasonCalendar,
} from '../core-domain/uefa-ruleset';
import {
  GentlemanAgreement,
  GentlemanAgreementType,
  UefaRegistrationWindow,
  evaluateGentlemanAgreementEvent,
  evaluateJune30CfcbVerdict,
  evaluateUefaSquadRegistration,
  getPositionGroupForAgreement,
  simulatePreDealCompliance,
} from '../core-domain/ffp-agreements';
import { evaluateLoanClauseProgress } from '../core-domain/loan-clauses';
import {
  calculateFriendlyRevenue,
  generatePreSeasonState,
  getClubOccupiedDates,
  getTournamentJoinCheck,
  validatePreSeasonDate,
  validateYearRoundFriendlyDate,
} from '../core-domain/preseason';
import { ensureClubSchemes, sanitizeTacticsForSquad } from '../core-domain/schemes';
import {
  getSeasonStartYear,
} from '../core-domain/season-database';
import {
  computeWeeklySponsorIncomeFromContracts,
  generateInitialSponsors,
} from '../core-domain/sponsors';
import {
  FacilityKey,
  calculateAgentFee,
  calculateAnnualAmortization,
  calculateMatchdayRevenue,
  calculateNetDisposalProfit,
  processWeeklyFinances,
  upgradeFacility,
} from '../core-domain/finances';
import {
  applyMonthlyDevelopment,
  applySeasonalDynamicPotential,
  computeDynamicOvrMod,
  shouldPlayerRetire,
} from '../core-domain/growth';
import {
  checkTransparentPlayerTalks,
  maybeGenerateJobOffer,
} from '../core-domain/narrative';
import { computeClubScrReport } from '../core-domain/scr';
import {
  ensureYouthAcademyUpgraded,
  generateRegen,
  maybeGeneratePregen,
  runMonthlyYouthScouting,
} from '../core-domain/spawning';
import {
  createDefaultClubTrainingConfig,
  createInitialPlayerTrainingFocus,
  createInitialPlayerWorkload,
  resolveCollectiveSchedule,
  stepDailyPlayerWorkload,
} from '../core-domain/training-workload';
import { getScoutMonthlyOperatingCost } from '../core-domain/youth-scouting';
import { autoPickBestLineup } from '../core-domain/tactics';
import {
  CareerState,
  Club,
  ClubTrainingConfig,
  CupCompetition,
  CupRoundMatch,
  DayAdvanceResult,
  DayStopReason,
  FREE_AGENT_CLUB_ID,
  Fixture,
  FriendlySquadType,
  InboxMessage,
  League,
  LeagueStandingRow,
  LoanBuyClause,
  MatchPlayerPerformance,
  MatchSummary,
  Player,
  PlayerTrainingFocus,
  SponsorContract,
  TeamTactics,
  TransferInstallment,
  TransferOffer,
  TransferTerms,
  YouthScout,
  getPositionGroup,
} from '../core-domain/types';
import {
  calculateXTV,
  evaluateIncomingCounterOffer,
  evaluateLoanOffer,
  evaluateTransferOffer,
  generateIncomingAiOffer,
} from '../core-domain/xtv';
import {
  generateAuthenticLeagueFixtures,
  generateDoubleRoundRobinFixtures,
} from '../data-loader/procedural-generator';
import { simulateMatch, simulateMatchQuick } from '../match-engine/engine';
import { createRng, SeededRng } from '../match-engine/prng';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function isTransferWindowOpen(matchweek: number): boolean {
  return matchweek <= 4 || (matchweek >= 15 && matchweek <= 19);
}

export function sortStandings(rows: LeagueStandingRow[]): LeagueStandingRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    return b.goalsFor - a.goalsFor;
  });
}

function applyMatchResultsBatch(
  state: CareerState,
  results: { fixture: Fixture; summary: MatchSummary }[],
  preIndexedPlayerIdsByClub?: Map<string, string[]>
): CareerState {
  if (results.length === 0) return state;

  const nextClubs = { ...state.clubs };
  const nextPlayers = { ...state.players };
  const nextLeagues = state.leagues.map((l) => ({
    ...l,
    standings: l.standings.map((r) => ({ ...r, form: [...r.form] })),
  }));
  const nextFixtures = [...state.fixtures];

  const fixtureIdxById = new Map<string, number>();
  for (let i = 0; i < nextFixtures.length; i++) {
    fixtureIdxById.set(nextFixtures[i].id, i);
  }
  const leagueById = new Map(nextLeagues.map((l) => [l.id, l]));
  const rowByLeagueClub = new Map<string, LeagueStandingRow>();
  for (const league of nextLeagues) {
    for (const row of league.standings) {
      rowByLeagueClub.set(`${league.id}::${row.clubId}`, row);
    }
  }

  let playerIdsByClub = preIndexedPlayerIdsByClub;
  if (!playerIdsByClub) {
    playerIdsByClub = new Map<string, string[]>();
    for (const p of Object.values(nextPlayers)) {
      let arr = playerIdsByClub.get(p.clubId);
      if (!arr) {
        arr = [];
        playerIdsByClub.set(p.clubId, arr);
      }
      arr.push(p.id);
    }
  }

  const touchedLeagueIds = new Set<string>();

  for (const { fixture, summary } of results) {
    const homeWon = summary.stats.homeGoals > summary.stats.awayGoals;
    const awayWon = summary.stats.awayGoals > summary.stats.homeGoals;
    const drew = summary.stats.homeGoals === summary.stats.awayGoals;
    const isFriendly =
      fixture.competitionType === 'Friendly' || fixture.competitionType === 'PreSeasonTournament';

    if (fixture.competitionType === 'League') {
      const homeRow = rowByLeagueClub.get(`${fixture.competitionId}::${fixture.homeClubId}`);
      const awayRow = rowByLeagueClub.get(`${fixture.competitionId}::${fixture.awayClubId}`);
      if (homeRow && awayRow) {
        touchedLeagueIds.add(fixture.competitionId);
        homeRow.played += 1;
        awayRow.played += 1;
        homeRow.goalsFor += summary.stats.homeGoals;
        homeRow.goalsAgainst += summary.stats.awayGoals;
        awayRow.goalsFor += summary.stats.awayGoals;
        awayRow.goalsAgainst += summary.stats.homeGoals;

        if (homeWon) {
          homeRow.won += 1;
          homeRow.points += 3;
          homeRow.form = [...homeRow.form.slice(-4), 'W'];
          awayRow.lost += 1;
          awayRow.form = [...awayRow.form.slice(-4), 'L'];
        } else if (awayWon) {
          awayRow.won += 1;
          awayRow.points += 3;
          awayRow.form = [...awayRow.form.slice(-4), 'W'];
          homeRow.lost += 1;
          homeRow.form = [...homeRow.form.slice(-4), 'L'];
        } else if (drew) {
          homeRow.drawn += 1;
          homeRow.points += 1;
          homeRow.form = [...homeRow.form.slice(-4), 'D'];
          awayRow.drawn += 1;
          awayRow.points += 1;
          awayRow.form = [...awayRow.form.slice(-4), 'D'];
        }
      }
    }

    const playedIds = new Set<string>();
    for (const perf of summary.performances) {
      playedIds.add(perf.playerId);
      const p = nextPlayers[perf.playerId];
      if (!p) continue;

      if (isFriendly) {
        nextPlayers[p.id] = {
          ...p,
          fitness: clamp(Math.max(perf.fitnessEnd, 72), 45, 100),
          sharpness: clamp(p.sharpness + 6, 45, 100),
          morale: clamp(p.morale + (perf.rating >= 7.2 ? 2 : 0), 25, 100),
        };
        continue;
      }

      const oppGoals =
        perf.clubId === fixture.homeClubId ? summary.stats.awayGoals : summary.stats.homeGoals;
      const cleanSheet =
        oppGoals === 0 &&
        perf.minutesPlayed >= 60 &&
        (getPositionGroup(p.primaryPosition) === 'GK' || getPositionGroup(p.primaryPosition) === 'DEF')
          ? 1
          : 0;

      const nextApps = p.seasonStats.appearances + 1;
      const nextRatingSum = p.seasonStats.ratingSum + perf.rating;
      const nextYellowTotal = p.yellowCardsSeason + perf.yellowCards;
      const yellowSuspension =
        perf.yellowCards > 0 && nextYellowTotal % 5 === 0 ? 1 : 0;
      const redSuspension = perf.redCards > 0 ? 1 : 0;

      const nextInjWeeks = Math.max(p.injuredWeeks, perf.injuredWeeks);
      const nextInjDays =
        perf.injuredWeeks > 0
          ? Math.max(p.injuredDays ?? 0, perf.injuredWeeks * 7)
          : p.injuredDays;

      let nextPlayer: Player = {
        ...p,
        fitness: clamp(perf.fitnessEnd, 35, 100),
        sharpness: clamp(p.sharpness + 3, 40, 100),
        injuredWeeks: nextInjWeeks,
        injuredDays: nextInjDays,
        injuryType: perf.injuredWeeks > 0 ? perf.injuryType : p.injuryType,
        injuryCategory: perf.injuredWeeks > 0 ? perf.injuryCategory : p.injuryCategory,
        yellowCardsSeason: nextYellowTotal,
        suspendedMatches: Math.max(p.suspendedMatches, yellowSuspension + redSuspension),
        recentRatings: [...p.recentRatings.slice(-7), perf.rating],
        recentMinutes: [...p.recentMinutes.slice(-7), perf.minutesPlayed],
        loanMatchesSinceJoined: p.onLoanFromClubId ? (p.loanMatchesSinceJoined ?? 0) + 1 : p.loanMatchesSinceJoined,
        loanMinutesPlayed: p.onLoanFromClubId ? (p.loanMinutesPlayed ?? 0) + perf.minutesPlayed : p.loanMinutesPlayed,
        loanAvailableMinutes: p.onLoanFromClubId ? (p.loanAvailableMinutes ?? 0) + 90 : p.loanAvailableMinutes,
        morale: clamp(
          p.morale + (perf.rating >= 7.5 ? 2 : perf.rating < 6.0 ? -2 : 0),
          20,
          100
        ),
        seasonStats: {
          appearances: nextApps,
          starts: p.seasonStats.starts + (perf.started ? 1 : 0),
          minutes: p.seasonStats.minutes + perf.minutesPlayed,
          goals: p.seasonStats.goals + perf.goals,
          assists: p.seasonStats.assists + perf.assists,
          cleanSheets: p.seasonStats.cleanSheets + cleanSheet,
          yellowCards: p.seasonStats.yellowCards + perf.yellowCards,
          redCards: p.seasonStats.redCards + perf.redCards,
          ratingSum: Math.round(nextRatingSum * 10) / 10,
          avgRating: Math.round((nextRatingSum / nextApps) * 100) / 100,
        },
      };

      if (p.clubId === state.userClubId || p.onLoanFromClubId === state.userClubId) {
        const clubCfg =
          nextClubs[nextPlayer.clubId]?.trainingConfig ?? createDefaultClubTrainingConfig();
        const wlStep = stepDailyPlayerWorkload(nextPlayer, {
          schedule: 'ONE_MATCH_WEEK',
          matrix: clubCfg.autoIntensityMatrix,
          doubleIntensityU21Auto: clubCfg.doubleIntensityU21Auto,
          matchMinutesToday: perf.minutesPlayed,
          isMatchDay: true,
          skipRecoveryStep: true,
          rngFloat: () => 0.99,
        });
        nextPlayer = wlStep.player;
      }

      nextPlayers[p.id] = nextPlayer;
    }

    for (const clubId of [fixture.homeClubId, fixture.awayClubId]) {
      const clubPids = playerIdsByClub.get(clubId) ?? [];
      for (const pid of clubPids) {
        if (playedIds.has(pid)) continue;
        const p = nextPlayers[pid];
        if (!p) continue;
        nextPlayers[pid] = {
          ...p,
          fitness: clamp(p.fitness + 14, 40, 100),
          recentMinutes:
            !isFriendly && p.injuredWeeks === 0 && p.suspendedMatches === 0
              ? [...p.recentMinutes.slice(-7), 0]
              : p.recentMinutes,
          loanMatchesSinceJoined:
            !isFriendly && p.onLoanFromClubId
              ? (p.loanMatchesSinceJoined ?? 0) + 1
              : p.loanMatchesSinceJoined,
          loanAvailableMinutes:
            !isFriendly && p.onLoanFromClubId
              ? (p.loanAvailableMinutes ?? 0) + 90
              : p.loanAvailableMinutes,
        };
      }
    }

    if (fixture.homeClubId === state.userClubId || fixture.awayClubId === state.userClubId) {
      const isHome = fixture.homeClubId === state.userClubId;
      const userGoals = isHome ? summary.stats.homeGoals : summary.stats.awayGoals;
      const oppGoals = isHome ? summary.stats.awayGoals : summary.stats.homeGoals;
      const userClub = nextClubs[state.userClubId];
      const oppId = isHome ? fixture.awayClubId : fixture.homeClubId;
      const isRival = userClub.rivalClubIds.includes(oppId);
      const mult = isRival ? 2 : 1;

      const delta = isFriendly
        ? userGoals > oppGoals
          ? 1
          : 0
        : userGoals > oppGoals
          ? 2 * mult
          : userGoals < oppGoals
            ? -2 * mult
            : 0;
      nextClubs[userClub.id] = {
        ...userClub,
        trust: {
          fans: clamp(userClub.trust.fans + delta, 10, 100),
          dressingRoom: clamp(
            userClub.trust.dressingRoom + (userGoals > oppGoals ? 2 : isFriendly ? 0 : userGoals < oppGoals ? -1 : 0),
            10,
            100
          ),
          board: clamp(
            userClub.trust.board + (isFriendly ? 0 : userGoals > oppGoals ? 1 : userGoals < oppGoals ? -1 : 0),
            10,
            100
          ),
        },
      };
    }

    const isUserFixture =
      fixture.homeClubId === state.userClubId || fixture.awayClubId === state.userClubId;
    const storedSummary: MatchSummary = isUserFixture
      ? summary
      : { fixtureId: summary.fixtureId, seed: summary.seed, stats: summary.stats, events: [], performances: [] };

    const fIdx = fixtureIdxById.get(fixture.id);
    if (fIdx !== undefined) {
      nextFixtures[fIdx] = { ...fixture, played: true, result: storedSummary };
    }
  }

  for (const lid of touchedLeagueIds) {
    const l = leagueById.get(lid);
    if (l) l.standings = sortStandings(l.standings);
  }

  return {
    ...state,
    clubs: nextClubs,
    players: nextPlayers,
    leagues: nextLeagues,
    fixtures: nextFixtures,
  };
}

function applyMatchResultToState(
  state: CareerState,
  fixture: Fixture,
  summary: MatchSummary
): CareerState {
  return applyMatchResultsBatch(state, [{ fixture, summary }]);
}

export function advanceCupRoundsIfReady(
  state: CareerState,
  rngFloat: () => number,
  forceTrigger: boolean = false
): { cups: CupCompetition[]; inbox: InboxMessage[] } {
  const newInbox: InboxMessage[] = [];
  const cupMatchweeks = new Set([5, 11, 17, 23, 28]);
  if (!forceTrigger && !cupMatchweeks.has(state.matchweek)) {
    return { cups: state.cups, inbox: newInbox };
  }

  const cupRoundDates = (season: number): string[] => {
    const y1 = getSeasonStartYear(state.databaseSeason) + season - 1;
    const y2 = y1 + 1;
    return [
      `${y1}-09-23`,
      `${y1}-11-04`,
      `${y1}-12-16`,
      `${y2}-02-10`,
      `${y2}-04-07`,
    ];
  };
  const roundDateList = cupRoundDates(state.season);
  const fallbackEndYear = getSeasonStartYear(state.databaseSeason) + state.season;
  const anyCupDue = state.cups.some((cup) => {
    if (cup.championClubId) return false;
    const rIdx = cup.currentRoundIndex;
    if (forceTrigger) {
      const targetDate =
        cup.roundDates?.[rIdx] ?? roundDateList[rIdx] ?? `${fallbackEndYear}-04-15`;
      if (state.currentDate < targetDate) return false;
    }
    return true;
  });
  if (!anyCupDue) {
    return { cups: state.cups, inbox: newInbox };
  }

  const playersByClub = new Map<string, Player[]>();
  for (const p of Object.values(state.players)) {
    let arr = playersByClub.get(p.clubId);
    if (!arr) {
      arr = [];
      playersByClub.set(p.clubId, arr);
    }
    arr.push(p);
  }
  const refIds = Object.keys(state.referees);
  const userPlayableCupFixtureIds = forceTrigger
    ? new Set(
        state.fixtures
          .filter((f) => f.competitionType === 'Cup' && !f.played)
          .map((f) => f.id)
      )
    : new Set<string>();

  const nextCups = state.cups.map((cup) => {
    if (cup.championClubId) return cup;
    const roundIdx = cup.currentRoundIndex;
    if (forceTrigger) {
      const targetDate =
        cup.roundDates?.[roundIdx] ?? roundDateList[roundIdx] ?? `${fallbackEndYear}-04-15`;
      if (state.currentDate < targetDate) return cup;
    }
    const roundMatches = cup.matches.filter((m) => m.roundIndex === roundIdx);
    if (roundMatches.length === 0) return cup;
    const hasUnplayed = roundMatches.some((m) => !m.played);
    if (!hasUnplayed && cup.format !== 'UEFA_SWISS_36') return cup;

    // --- UEFA 36-Club Swiss League Phase & Two-Legged Knockout Engine ---
    if (cup.format === 'UEFA_SWISS_36') {
      const compId = (cup.tier === 'UCL' || cup.tier === 'UEL' || cup.tier === 'UECL'
        ? cup.tier
        : 'UCL') as EuropeanCompetitionId;
      const ruleSet = cup.ruleSet ?? DEFAULT_UEFA_RULESETS[compId];
      const calendar = getUefaSeasonCalendar(compId, state.season);
      const numMds = ruleSet.leaguePhase.matchesPerTeam;
      const isLeaguePhase = roundIdx < numMds;
      const stage = roundMatches[0]?.stage ?? (isLeaguePhase ? 'LEAGUE_PHASE' : 'KO_PLAYOFF');
      const disciplineMap: Record<string, PlayerDisciplinaryState> = {
        ...(cup.disciplineByPlayer ?? {}),
      };

      let updatedMatches = cup.matches.map((m) => {
        if (m.roundIndex !== roundIdx || m.played) return m;
        if (
          forceTrigger &&
          (m.homeClubId === state.userClubId || m.awayClubId === state.userClubId) &&
          userPlayableCupFixtureIds.has(m.id)
        ) {
          return m;
        }
        const homeClub = state.clubs[m.homeClubId];
        const awayClub = state.clubs[m.awayClubId];
        if (!homeClub || !awayClub) return m;
        const homePlayers = playersByClub.get(homeClub.id) ?? [];
        const awayPlayers = playersByClub.get(awayClub.id) ?? [];
        const ref = state.referees[refIds[Math.floor(rngFloat() * Math.max(1, refIds.length))]];

        const summary = simulateMatchQuick({
          fixtureId: m.id,
          seed: state.seed + state.season * 331 + roundIdx * 997 + m.homeClubId.length * 17,
          homeClub,
          awayClub,
          homePlayers,
          awayPlayers,
          referee: ref,
          weather: 'Clear',
          isKnockout: !isLeaguePhase && (m.leg === 2 || stage === 'FINAL'),
        });

        for (const perf of summary.performances) {
          if (perf.yellowCards > 0 || perf.redCards > 0) {
            const cur = disciplineMap[perf.playerId] ?? {
              playerId: perf.playerId,
              competitionId: compId,
              yellowCardsActive: 0,
              pendingSuspensionMatches: 0,
              yellowBanPendingMatches: 0,
              redCardsSeason: 0,
            };
            disciplineMap[perf.playerId] = applyCardAndCheckReset(
              cur,
              perf.yellowCards,
              perf.redCards,
              null,
              ruleSet
            ).nextState;
          }
        }

        if (isLeaguePhase || m.leg === 1) {
          return {
            ...m,
            played: true,
            homeGoals: summary.stats.homeGoals,
            awayGoals: summary.stats.awayGoals,
          };
        }

        // Leg 2 or Final: resolve two-legged aggregate or single-leg final with ET + Penalties
        const leg1 =
          m.leg === 2 && m.tieId
            ? cup.matches.find((x) => x.tieId === m.tieId && x.leg === 1)
            : undefined;
        const res = resolveTwoLeggedTie({
          leg1HomeGoals: leg1?.homeGoals ?? 0,
          leg1AwayGoals: leg1?.awayGoals ?? 0,
          leg2HomeGoals: summary.stats.homeGoals,
          leg2AwayGoals: summary.stats.awayGoals,
          leg2HomeClubId: homeClub.id,
          leg2AwayClubId: awayClub.id,
          rng: createRng(state.seed + state.season * 719 + roundIdx * 53 + m.id.length),
        });

        return {
          ...m,
          played: true,
          homeGoals: res.finalLeg2HomeGoals,
          awayGoals: res.finalLeg2AwayGoals,
          winnerClubId: res.winnerClubId,
          wentToExtraTime: res.wentToExtraTime,
          penalties: res.penalties,
        };
      });

      const currentRoundAfter = updatedMatches.filter((m) => m.roundIndex === roundIdx);
      const allRoundPlayed = currentRoundAfter.every((m) => m.played);
      let nextTable = isLeaguePhase
        ? recomputeLeaguePhaseTable(cup.leaguePhaseTable ?? [], updatedMatches, ruleSet)
        : cup.leaguePhaseTable ?? [];

      if (!allRoundPlayed) {
        return {
          ...cup,
          matches: updatedMatches,
          leaguePhaseTable: nextTable,
          disciplineByPlayer: disciplineMap,
        };
      }

      // League Phase complete -> build KO Play-Offs (9-16 vs 17-24)
      if (isLeaguePhase) {
        if (roundIdx + 1 < numMds) {
          return {
            ...cup,
            currentRoundIndex: roundIdx + 1,
            matches: updatedMatches,
            leaguePhaseTable: nextTable,
            disciplineByPlayer: disciplineMap,
          };
        }

        const koPo = buildKnockoutPlayoffTies(
          cup.id,
          compId,
          state.season,
          nextTable,
          calendar.koPlayoffDates,
          numMds,
          createRng(state.seed + state.season * 419 + numMds)
        );
        const userRankIdx = nextTable.findIndex((e) => e.clubId === state.userClubId);
        if (userRankIdx >= 0) {
          const rank = userRankIdx + 1;
          newInbox.push({
            id: `uefa-lp-end-${cup.id}-s${state.season}`,
            matchweek: state.matchweek,
            category: 'Match',
            title: `${cup.shortName} League Phase Complete (#${rank})`,
            body:
              rank <= 8
                ? `Finished #${rank} in ${cup.name}: qualified directly for the Round of 16 (seeded)!`
                : rank <= 24
                  ? `Finished #${rank} in ${cup.name}: advances to the two-legged Knockout Play-Offs.`
                  : `Finished #${rank} in ${cup.name}: eliminated from European competition.`,
            read: false,
          });
        }
        return {
          ...cup,
          stage: 'KO_PLAYOFF' as CompetitionStage,
          currentRoundIndex: numMds,
          matches: [...updatedMatches, ...koPo.matches],
          leaguePhaseTable: nextTable,
          knockoutTies: koPo.ties,
          disciplineByPlayer: disciplineMap,
        };
      }

      // Knockout Leg 1 finished -> advance to Leg 2
      if (currentRoundAfter[0]?.leg === 1) {
        return {
          ...cup,
          currentRoundIndex: roundIdx + 1,
          matches: updatedMatches,
          disciplineByPlayer: disciplineMap,
        };
      }

      // Update tie winners from Leg 2 or Final
      const winnerByTie = new Map<string, string>();
      for (const m of currentRoundAfter) {
        if (m.tieId && m.winnerClubId) {
          winnerByTie.set(m.tieId, m.winnerClubId);
        }
      }
      let updatedTies = (cup.knockoutTies ?? []).map((t) =>
        winnerByTie.has(t.tieId) ? { ...t, winnerClubId: winnerByTie.get(t.tieId)! } : t
      );

      if (stage === 'FINAL') {
        const champId = currentRoundAfter[0]?.winnerClubId;
        if (champId) {
          newInbox.push({
            id: `cup-win-${cup.id}-s${state.season}`,
            matchweek: state.matchweek,
            category: 'Match',
            title: `${cup.name} Champion Crowned!`,
            body: `${state.clubs[champId]?.name ?? champId} lifted the ${cup.name} in ${cup.finalVenue ?? 'the Final'}!`,
            read: false,
          });
        }
        return {
          ...cup,
          matches: updatedMatches,
          knockoutTies: updatedTies,
          disciplineByPlayer: disciplineMap,
          championClubId: champId,
        };
      }

      const nextRoundIdx = roundIdx + 1;
      if (stage === 'KO_PLAYOFF') {
        // Art. 52.04: expire yellow cards after Qualifying / Play-off stage
        for (const pid of Object.keys(disciplineMap)) {
          disciplineMap[pid] = applyCardAndCheckReset(
            disciplineMap[pid],
            0,
            0,
            'PO_LP',
            ruleSet
          ).nextState;
        }
        const bracket = buildMainKnockoutBracket(
          cup.id,
          compId,
          state.season,
          nextTable,
          updatedTies,
          calendar.r16Dates,
          nextRoundIdx
        );
        return {
          ...cup,
          stage: 'R16' as CompetitionStage,
          currentRoundIndex: nextRoundIdx,
          matches: [...updatedMatches, ...bracket.matches],
          knockoutTies: [...updatedTies, ...bracket.ties],
          disciplineByPlayer: disciplineMap,
        };
      }

      // Populate next stage (QF, SF, or FINAL) from completed ties
      const nextStage: CompetitionStage =
        stage === 'R16' ? 'QF' : stage === 'QF' ? 'SF' : 'FINAL';
      if (stage === 'QF') {
        // Art. 52.04: expire all accumulated yellow cards after Quarter-Finals
        for (const pid of Object.keys(disciplineMap)) {
          disciplineMap[pid] = applyCardAndCheckReset(
            disciplineMap[pid],
            0,
            0,
            'QF',
            ruleSet
          ).nextState;
        }
      }

      const rankByClub = new Map(nextTable.map((e, i) => [e.clubId, i + 1]));
      const incomingByNextTie = new Map<string, string[]>();
      for (const t of updatedTies) {
        if (t.stage === stage && t.nextTieId && t.winnerClubId) {
          const arr = incomingByNextTie.get(t.nextTieId) ?? [];
          arr.push(t.winnerClubId);
          incomingByNextTie.set(t.nextTieId, arr);
        }
      }

      const nextStageMatches: CupRoundMatch[] = [];
      const stageDates =
        nextStage === 'QF'
          ? calendar.qfDates
          : nextStage === 'SF'
            ? calendar.sfDates
            : ([calendar.finalDate, calendar.finalDate] as [string, string]);
      const stageLabel =
        nextStage === 'QF'
          ? 'Quarter-Finals'
          : nextStage === 'SF'
            ? 'Semi-Finals'
            : 'Final';

      updatedTies = updatedTies.map((t) => {
        if (t.stage !== nextStage) return t;
        const entrants = incomingByNextTie.get(t.tieId) ?? [];
        if (entrants.length < 2) return t;
        // Inherit higher League Phase seed for 2nd-leg home advantage
        const sortedEntrants = [...entrants].sort(
          (a, b) => (rankByClub.get(a) ?? 99) - (rankByClub.get(b) ?? 99)
        );
        const seededId = sortedEntrants[0];
        const unseededId = sortedEntrants[1];
        if (nextStage === 'FINAL') {
          const finalMatchId = `${t.tieId}-final`;
          nextStageMatches.push({
            id: finalMatchId,
            roundName: 'Final',
            roundIndex: nextRoundIdx,
            homeClubId: seededId,
            awayClubId: unseededId,
            played: false,
            stage: 'FINAL',
            tieId: t.tieId,
            dateISO: calendar.finalDate,
            kickoffCET: '21:00',
          });
          return {
            ...t,
            seededClubId: seededId,
            unseededClubId: unseededId,
            seededRank: rankByClub.get(seededId),
            unseededRank: rankByClub.get(unseededId),
            leg1MatchId: finalMatchId,
          };
        }

        const leg1Id = `${t.tieId}-l1`;
        const leg2Id = `${t.tieId}-l2`;
        nextStageMatches.push({
          id: leg1Id,
          roundName: `${stageLabel} Leg 1`,
          roundIndex: nextRoundIdx,
          homeClubId: unseededId,
          awayClubId: seededId,
          played: false,
          stage: nextStage,
          leg: 1,
          tieId: t.tieId,
          dateISO: stageDates[0],
          kickoffCET: '21:00',
        });
        nextStageMatches.push({
          id: leg2Id,
          roundName: `${stageLabel} Leg 2`,
          roundIndex: nextRoundIdx + 1,
          homeClubId: seededId,
          awayClubId: unseededId,
          played: false,
          stage: nextStage,
          leg: 2,
          tieId: t.tieId,
          dateISO: stageDates[1],
          kickoffCET: '21:00',
        });
        return {
          ...t,
          seededClubId: seededId,
          unseededClubId: unseededId,
          seededRank: rankByClub.get(seededId),
          unseededRank: rankByClub.get(unseededId),
          leg1MatchId: leg1Id,
          leg2MatchId: leg2Id,
        };
      });

      return {
        ...cup,
        stage: nextStage,
        currentRoundIndex: nextRoundIdx,
        matches: [...updatedMatches, ...nextStageMatches],
        knockoutTies: updatedTies,
        disciplineByPlayer: disciplineMap,
      };
    }

    const updatedMatches = cup.matches.map((m) => {
      if (m.roundIndex !== roundIdx || m.played) return m;
      // In daily calendar mode, let the user play their own Cup fixture directly on MatchdayScreen
      if (
        forceTrigger &&
        (m.homeClubId === state.userClubId || m.awayClubId === state.userClubId) &&
        userPlayableCupFixtureIds.has(m.id)
      ) {
        return m;
      }

      const homeClub = state.clubs[m.homeClubId];
      const awayClub = state.clubs[m.awayClubId];
      if (!homeClub || !awayClub) return m;
      const homePlayers = playersByClub.get(homeClub.id) ?? [];
      const awayPlayers = playersByClub.get(awayClub.id) ?? [];
      const ref = state.referees[refIds[Math.floor(rngFloat() * Math.max(1, refIds.length))]];

      const summary = simulateMatchQuick({
        fixtureId: m.id,
        seed: state.seed + state.season * 331 + roundIdx * 997 + m.homeClubId.length * 17,
        homeClub,
        awayClub,
        homePlayers,
        awayPlayers,
        referee: ref,
        weather: 'Clear',
        isKnockout: true,
      });

      let winner = summary.stats.homeGoals > summary.stats.awayGoals ? homeClub.id : awayClub.id;
      if (summary.stats.homeGoals === summary.stats.awayGoals) {
        winner = rngFloat() < 0.52 ? homeClub.id : awayClub.id;
      }

      if (homeClub.id === state.userClubId || awayClub.id === state.userClubId) {
        const userWon = winner === state.userClubId;
        newInbox.push({
          id: `cup-${cup.id}-s${state.season}-r${roundIdx}`,
          matchweek: state.matchweek,
          category: 'Match',
          title: `${cup.name}: ${m.roundName}`,
          body: `${homeClub.name} ${summary.stats.homeGoals}-${summary.stats.awayGoals} ${awayClub.name}. ${userWon ? 'You advance to the next round!' : 'Eliminated from the cup.'}`,
          read: false,
        });
      }

      return {
        ...m,
        played: true,
        homeGoals: summary.stats.homeGoals,
        awayGoals: summary.stats.awayGoals,
        winnerClubId: winner,
      };
    });

    const currentRoundAfter = updatedMatches.filter((m) => m.roundIndex === roundIdx);
    const allRoundPlayed = currentRoundAfter.every((m) => m.played);
    if (!allRoundPlayed) {
      return { ...cup, matches: updatedMatches };
    }

    const winners = currentRoundAfter.map((m) => m.winnerClubId!).filter(Boolean);
    const nextRoundIdx = roundIdx + 1;
    const byeEntrants = cup.byeClubIdsByRound?.[nextRoundIdx] ?? [];
    const nextEntrants = [...winners, ...byeEntrants];

    if (nextEntrants.length <= 1 || nextRoundIdx >= cup.rounds.length) {
      const champId = winners[0];
      if (champId) {
        newInbox.push({
          id: `cup-win-${cup.id}-s${state.season}`,
          matchweek: state.matchweek,
          category: 'Match',
          title: `${cup.name} Champion Crowned!`,
          body: `${state.clubs[champId]?.name ?? champId} lifted the ${cup.name}!`,
          read: false,
        });
      }
      return { ...cup, matches: updatedMatches, championClubId: champId };
    }

    const nextRoundName = cup.rounds[nextRoundIdx] ?? `Round ${nextRoundIdx + 1}`;
    const nextRoundMatches: CupCompetition['matches'] = [];
    for (let i = 0; i + 1 < nextEntrants.length; i += 2) {
      nextRoundMatches.push({
        id: `${cup.id}-s${state.season}-r${nextRoundIdx}-m${i / 2}`,
        roundName: nextRoundName,
        roundIndex: nextRoundIdx,
        homeClubId: nextEntrants[i],
        awayClubId: nextEntrants[i + 1],
        played: false,
      });
    }

    return {
      ...cup,
      currentRoundIndex: nextRoundIdx,
      matches: [...updatedMatches, ...nextRoundMatches],
    };
  });

  return { cups: nextCups, inbox: newInbox };
}

/**
 * Advances the entire career by 1 matchweek after the user's fixture has been simulated.
 */
export function advanceMatchweek(
  state: CareerState,
  userFixtureId: string | null,
  userMatchSummary: MatchSummary | null
): CareerState {
  const rng = createRng(state.seed + state.season * 10000 + state.matchweek * 313);
  let nextState = { ...state };

  // 1. Apply user match result
  if (userFixtureId && userMatchSummary) {
    const userFix = nextState.fixtures.find((f) => f.id === userFixtureId);
    if (userFix && !userFix.played) {
      nextState = applyMatchResultToState(nextState, userFix, userMatchSummary);
    }
  }

  // 2. Simulate all other unplayed fixtures in current matchweek in a single batch
  const mwFixtures = nextState.fixtures.filter(
    (f) => f.matchweek === nextState.matchweek && !f.played
  );
  nextState = simulateAiFixturesBatch(nextState, mwFixtures, false);

  // 3. Weekly recovery for injuries & suspensions across ALL players, plus fitness recovery
  const recoveredPlayers: Record<string, Player> = { ...nextState.players };
  for (const p of Object.values(recoveredPlayers)) {
    const nextInj = Math.max(0, p.injuredWeeks - 1);
    const nextSusp = Math.max(0, p.suspendedMatches - 1);
    const recoveryBoost = p.clubId === nextState.userClubId ? 16 : 18;
    recoveredPlayers[p.id] = {
      ...p,
      injuredWeeks: nextInj,
      injuryType: nextInj === 0 ? undefined : p.injuryType,
      suspendedMatches: nextSusp,
      fitness: clamp(p.fitness + recoveryBoost, 42, 100),
    };
  }
  nextState.players = recoveredPlayers;

  // 4. Cup rounds on scheduled cup weeks
  const cupStep = advanceCupRoundsIfReady(nextState, rng.nextFloat);
  nextState.cups = cupStep.cups;

  // 5. Weekly finances for user club (and AI clubs)
  const userClub = nextState.clubs[nextState.userClubId];
  const userLeague = nextState.leagues.find((l) => l.id === userClub.leagueId)!;
  const userPlayedHome = userFixtureId
    ? nextState.fixtures.find((f) => f.id === userFixtureId)?.homeClubId === userClub.id
    : false;
  const isRivalHome =
    userPlayedHome &&
    userFixtureId &&
    userClub.rivalClubIds.includes(
      nextState.fixtures.find((f) => f.id === userFixtureId)!.awayClubId
    );
  const gate = userPlayedHome
    ? calculateMatchdayRevenue(userClub, Boolean(isRivalHome), false).gateRevenue
    : 0;
  const userSquad = Object.values(nextState.players).filter((p) => p.clubId === userClub.id);
  nextState.clubs = {
    ...nextState.clubs,
    [userClub.id]: processWeeklyFinances(userClub, userSquad, userLeague, nextState.matchweek, gate, 0),
  };

  // 6. Monthly cadence (every 4 matchweeks): Dynamic OVR mod + Player Development + xTV refresh
  if (nextState.matchweek % 4 === 0) {
    const developed: Record<string, Player> = { ...nextState.players };
    const leagueByIdDev = new Map(nextState.leagues.map((l) => [l.id, l]));
    for (const p of Object.values(developed)) {
      const club = nextState.clubs[p.clubId];
      const league = club ? leagueByIdDev.get(club.leagueId) : undefined;
      const trainingLvl = club?.infrastructure.trainingLevel ?? 5;
      const updated = applyMonthlyDevelopment(p, trainingLvl, getPositionGroup(p.primaryPosition));
      updated.dynamicOvrMod = computeDynamicOvrMod(updated);
      updated.xtv = calculateXTV(updated, league?.prestige ?? 75);
      developed[p.id] = updated;
    }
    nextState.players = developed;
  }

  // 7. Auto-select optimal AI tactics for AI clubs so injuries/suspensions don't break AI lineups
  const playersByClubMw = new Map<string, Player[]>();
  for (const p of Object.values(nextState.players)) {
    const arr = playersByClubMw.get(p.clubId);
    if (arr) arr.push(p);
    else playersByClubMw.set(p.clubId, [p]);
  }
  for (const c of Object.values(nextState.clubs)) {
    if (c.id === nextState.userClubId) continue;
    const squad = playersByClubMw.get(c.id) ?? [];
    nextState.clubs[c.id] = {
      ...c,
      tactics: autoPickBestLineup(squad, c.tactics),
    };
  }

  // 8. Career Events (Player Talks, Incoming Bids, Job Offers)
  const newMessages: InboxMessage[] = [...cupStep.inbox];

  // Transparent Player Talks
  const talkMsgs = checkTransparentPlayerTalks(
    nextState.clubs[nextState.userClubId],
    Object.values(nextState.players).filter((p) => p.clubId === nextState.userClubId),
    nextState.matchweek
  );
  newMessages.push(...talkMsgs);

  // Incoming Transfer Bids during active transfer window
  let nextIncoming = [...nextState.incomingOffers];
  if (isTransferWindowOpen(nextState.matchweek) && rng.chance(0.45)) {
    const userPlayers = Object.values(nextState.players).filter(
      (p) => p.clubId === nextState.userClubId && !p.onLoanFromClubId && p.baselineOvr >= 68
    );
    const aiBuyers = Object.values(nextState.clubs).filter(
      (c) => c.id !== nextState.userClubId && c.finances.transferBudget >= 1_000_000
    );
    if (userPlayers.length > 0 && aiBuyers.length > 0) {
      const targetPlayer = rng.pick(userPlayers);
      const affordableBuyers = aiBuyers.filter(
        (b) => b.finances.transferBudget >= targetPlayer.xtv * 0.9
      );
      if (affordableBuyers.length > 0) {
        const buyer = rng.pick(affordableBuyers);
        const bid = generateIncomingAiOffer(
          targetPlayer,
          nextState.clubs[nextState.userClubId],
          buyer,
          nextState.matchweek,
          rng.nextFloat
        );
        nextIncoming = [bid, ...nextIncoming.slice(0, 7)];
        newMessages.push({
          id: `bid-msg-${bid.id}`,
          matchweek: nextState.matchweek,
          category: 'Transfer',
          title: `Incoming Bid: ${targetPlayer.firstName} ${targetPlayer.lastName}`,
          body: bid.responseMessage,
          read: false,
          actionRequired: true,
        });
      }
    }
  }

  // Reputation & Headhunting Job Offers
  if (userFixtureId && userMatchSummary) {
    const fix = nextState.fixtures.find((f) => f.id === userFixtureId)!;
    const wasHome = fix.homeClubId === userClub.id;
    const ug = wasHome ? userMatchSummary.stats.homeGoals : userMatchSummary.stats.awayGoals;
    const og = wasHome ? userMatchSummary.stats.awayGoals : userMatchSummary.stats.homeGoals;
    nextState.managerReputation = clamp(
      nextState.managerReputation + (ug > og ? 1.5 : ug < og ? -1 : 0.2),
      25,
      99
    );
  }

  const jobOffer = maybeGenerateJobOffer(nextState, rng.nextFloat);
  let nextJobOffers = [...nextState.jobOffers];
  if (jobOffer) {
    nextJobOffers = [jobOffer, ...nextJobOffers.slice(0, 4)];
    newMessages.push({
      id: `job-msg-${jobOffer.id}`,
      matchweek: nextState.matchweek,
      category: 'JobOffer',
      title: `Managerial Approach: ${nextState.clubs[jobOffer.clubId]?.name}`,
      body: jobOffer.message,
      read: false,
      actionRequired: true,
    });
  }

  return {
    ...nextState,
    matchweek: nextState.matchweek + 1,
    incomingOffers: nextIncoming,
    jobOffers: nextJobOffers,
    inbox: [...newMessages, ...nextState.inbox].slice(0, 60),
  };
}

export function simulateAiFixturesBatch(
  state: CareerState,
  fixturesToSim: Fixture[],
  decrementSuspensions: boolean,
  stepSeedBase?: number
): CareerState {
  if (fixturesToSim.length === 0) return state;

  const activeUserLeague = state.leagues.find(
    (l) => l.id === state.clubs[state.userClubId]?.leagueId
  );
  const userLeagueId = activeUserLeague?.id;
  const playersByClub = new Map<string, Player[]>();
  const playerIdsByClub = new Map<string, string[]>();
  for (const p of Object.values(state.players)) {
    let arr = playersByClub.get(p.clubId);
    let idArr = playerIdsByClub.get(p.clubId);
    if (!arr || !idArr) {
      arr = [];
      idArr = [];
      playersByClub.set(p.clubId, arr);
      playerIdsByClub.set(p.clubId, idArr);
    }
    arr.push(p);
    idArr.push(p.id);
  }
  const leagueById = new Map(state.leagues.map((l) => [l.id, l]));
  const involvedClubIds = new Set<string>();
  const results: { fixture: Fixture; summary: MatchSummary }[] = [];

  for (const fix of fixturesToSim) {
    const homeClub = state.clubs[fix.homeClubId];
    const awayClub = state.clubs[fix.awayClubId];
    if (!homeClub || !awayClub) continue;
    involvedClubIds.add(homeClub.id);
    involvedClubIds.add(awayClub.id);

    const homePlayers = playersByClub.get(homeClub.id) ?? [];
    const awayPlayers = playersByClub.get(awayClub.id) ?? [];
    const referee = state.referees[fix.refereeId];
    const fixLeague = leagueById.get(fix.competitionId);
    const simSeed =
      stepSeedBase !== undefined
        ? deriveCalendarStepSeed(stepSeedBase, fix.scheduledDate, 15, fix.matchweek, fix.id)
        : state.seed + state.season * 5000 + fix.matchweek * 97 + fix.id.length * 13;

    if (fixLeague?.simulationTier === 'CPU_BACKGROUND') {
      results.push({
        fixture: fix,
        summary: simulateCpuBackgroundMatchSummary(
          fix.id,
          simSeed,
          homeClub,
          awayClub,
          homePlayers,
          awayPlayers
        ),
      });
      continue;
    }

    const isFullDetail =
      fixLeague?.id === userLeagueId || fix.competitionType === 'Cup';

    const simInput = {
      fixtureId: fix.id,
      seed: simSeed,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      referee,
      weather: fix.weather,
      isRivalMatch: homeClub.rivalClubIds.includes(awayClub.id),
    };
    const summary = isFullDetail ? simulateMatch(simInput) : simulateMatchQuick(simInput);
    results.push({ fixture: fix, summary });
  }

  let nextState = applyMatchResultsBatch(state, results, playerIdsByClub);

  if (decrementSuspensions && involvedClubIds.size > 0) {
    const updatedPlayers = { ...nextState.players };
    for (const cid of involvedClubIds) {
      for (const pid of playerIdsByClub.get(cid) ?? []) {
        const p = updatedPlayers[pid];
        if (p && p.suspendedMatches > 0) {
          updatedPlayers[pid] = {
            ...p,
            suspendedMatches: Math.max(0, p.suspendedMatches - 1),
          };
        }
      }
    }
    nextState = { ...nextState, players: updatedPlayers };
  }

  return nextState;
}

/**
 * Completes the user's match on the current calendar day without skipping ahead by a whole week.
 */
export function completeUserMatch(
  state: CareerState,
  userFixtureId: string,
  userMatchSummary: MatchSummary
): CareerState {
  let nextState = { ...state };
  const rng = createRng(state.seed + state.season * 991 + userFixtureId.length * 41);
  const userFix = nextState.fixtures.find((f) => f.id === userFixtureId);

  if (userFix && !userFix.played) {
    nextState = applyMatchResultToState(nextState, userFix, userMatchSummary);

    // Decrement suspensions for user club players who sat out this match (official matches only)
    const isFriendly =
      userFix.competitionType === 'Friendly' || userFix.competitionType === 'PreSeasonTournament';
    if (!isFriendly) {
      const playedIds = new Set(userMatchSummary.performances.map((p) => p.playerId));
      const updPlayers = { ...nextState.players };
      for (const p of Object.values(updPlayers)) {
        if (p.clubId === nextState.userClubId && p.suspendedMatches > 0 && !playedIds.has(p.id)) {
          updPlayers[p.id] = {
            ...p,
            suspendedMatches: Math.max(0, p.suspendedMatches - 1),
          };
        }
      }
      nextState.players = updPlayers;
    }

    const userClub = nextState.clubs[nextState.userClubId];
    const oppId = userFix.homeClubId === userClub.id ? userFix.awayClubId : userFix.homeClubId;
    const isHome = userFix.homeClubId === userClub.id;
    const ug = isHome ? userMatchSummary.stats.homeGoals : userMatchSummary.stats.awayGoals;
    const og = isHome ? userMatchSummary.stats.awayGoals : userMatchSummary.stats.homeGoals;

    if (userFix.competitionType === 'Friendly' || userFix.competitionType === 'PreSeasonTournament') {
      const fee = userFix.appearanceFee ?? 0;
      if (fee > 0) {
        nextState.clubs = {
          ...nextState.clubs,
          [userClub.id]: {
            ...nextState.clubs[userClub.id],
            finances: {
              ...nextState.clubs[userClub.id].finances,
              balance: nextState.clubs[userClub.id].finances.balance + fee,
              seasonGateTotal: nextState.clubs[userClub.id].finances.seasonGateTotal + fee,
            },
          },
        };
        if (nextState.preSeason) {
          nextState.preSeason = {
            ...nextState.preSeason,
            totalPreSeasonRevenue: nextState.preSeason.totalPreSeasonRevenue + fee,
          };
        }
      }
    } else {
      // Official matchday gate revenue if home
      if (isHome) {
        const isRival = userClub.rivalClubIds.includes(oppId);
        const { gateRevenue } = calculateMatchdayRevenue(userClub, isRival, false);
        nextState.clubs = {
          ...nextState.clubs,
          [userClub.id]: {
            ...nextState.clubs[userClub.id],
            finances: {
              ...nextState.clubs[userClub.id].finances,
              balance: nextState.clubs[userClub.id].finances.balance + gateRevenue,
              seasonGateTotal: nextState.clubs[userClub.id].finances.seasonGateTotal + gateRevenue,
            },
          },
        };
      }

      // If this was a Cup tie, record result directly on CupCompetition bracket
      if (userFix.competitionType === 'Cup') {
        nextState.cups = nextState.cups.map((cup) => {
          if (cup.id !== userFix.competitionId) return cup;
          if (cup.format === 'UEFA_SWISS_36') {
            const compId = (cup.tier === 'UCL' || cup.tier === 'UEL' || cup.tier === 'UECL'
              ? cup.tier
              : 'UCL') as EuropeanCompetitionId;
            const ruleSet = cup.ruleSet ?? DEFAULT_UEFA_RULESETS[compId];
            const targetMatch = cup.matches.find((m) => m.id === userFix.id);
            const isLeaguePhaseOrLeg1 =
              targetMatch?.stage === 'LEAGUE_PHASE' || targetMatch?.leg === 1;
            const disciplineMap: Record<string, PlayerDisciplinaryState> = {
              ...(cup.disciplineByPlayer ?? {}),
            };
            for (const perf of userMatchSummary.performances) {
              if (perf.yellowCards > 0 || perf.redCards > 0) {
                const cur = disciplineMap[perf.playerId] ?? {
                  playerId: perf.playerId,
                  competitionId: compId,
                  yellowCardsActive: 0,
                  pendingSuspensionMatches: 0,
                  yellowBanPendingMatches: 0,
                  redCardsSeason: 0,
                };
                disciplineMap[perf.playerId] = applyCardAndCheckReset(
                  cur,
                  perf.yellowCards,
                  perf.redCards,
                  null,
                  ruleSet
                ).nextState;
              }
            }

            let updatedMatches = cup.matches;
            if (isLeaguePhaseOrLeg1) {
              updatedMatches = cup.matches.map((m) =>
                m.id === userFix.id
                  ? {
                      ...m,
                      played: true,
                      homeGoals: userMatchSummary.stats.homeGoals,
                      awayGoals: userMatchSummary.stats.awayGoals,
                    }
                  : m
              );
            } else {
              const leg1 =
                targetMatch?.leg === 2 && targetMatch.tieId
                  ? cup.matches.find((x) => x.tieId === targetMatch.tieId && x.leg === 1)
                  : undefined;
              const tieRes = resolveTwoLeggedTie({
                leg1HomeGoals: leg1?.homeGoals ?? 0,
                leg1AwayGoals: leg1?.awayGoals ?? 0,
                leg2HomeGoals: userMatchSummary.stats.homeGoals,
                leg2AwayGoals: userMatchSummary.stats.awayGoals,
                leg2HomeClubId: userFix.homeClubId,
                leg2AwayClubId: userFix.awayClubId,
                rng,
              });
              updatedMatches = cup.matches.map((m) =>
                m.id === userFix.id
                  ? {
                      ...m,
                      played: true,
                      homeGoals: tieRes.finalLeg2HomeGoals,
                      awayGoals: tieRes.finalLeg2AwayGoals,
                      winnerClubId: tieRes.winnerClubId,
                      wentToExtraTime: tieRes.wentToExtraTime,
                      penalties: tieRes.penalties,
                    }
                  : m
              );
            }

            const nextTable =
              targetMatch?.stage === 'LEAGUE_PHASE'
                ? recomputeLeaguePhaseTable(cup.leaguePhaseTable ?? [], updatedMatches, ruleSet)
                : cup.leaguePhaseTable;

            // Credit UEFA matchday win/draw bonus
            const bonus =
              ug > og
                ? ruleSet.financialModel.winBonusEur
                : ug === og
                  ? ruleSet.financialModel.drawBonusEur
                  : 0;
            if (bonus > 0) {
              nextState.clubs = {
                ...nextState.clubs,
                [userClub.id]: {
                  ...nextState.clubs[userClub.id],
                  finances: {
                    ...nextState.clubs[userClub.id].finances,
                    balance: nextState.clubs[userClub.id].finances.balance + bonus,
                  },
                },
              };
            }

            return {
              ...cup,
              matches: updatedMatches,
              leaguePhaseTable: nextTable,
              disciplineByPlayer: disciplineMap,
            };
          }

          const tieWinner =
            userMatchSummary.stats.homeGoals > userMatchSummary.stats.awayGoals
              ? userFix.homeClubId
              : userMatchSummary.stats.awayGoals > userMatchSummary.stats.homeGoals
                ? userFix.awayClubId
                : rng.nextFloat() < 0.52
                  ? userFix.homeClubId
                  : userFix.awayClubId;

          return {
            ...cup,
            matches: cup.matches.map((m) =>
              m.id === userFix.id
                ? {
                    ...m,
                    played: true,
                    homeGoals: userMatchSummary.stats.homeGoals,
                    awayGoals: userMatchSummary.stats.awayGoals,
                    winnerClubId: tieWinner,
                  }
                : m
            ),
          };
        });
      }

      nextState.managerReputation = clamp(
        nextState.managerReputation + (ug > og ? 1.5 : ug < og ? -1 : 0.2),
        25,
        99
      );
    }

    // Coach Tactical XP (Zero Custom Penalty: uses derivedCoachMatchVision) + Match Role Mastery
    const latestClub = nextState.clubs[nextState.userClubId];
    const latestSquad = Object.values(nextState.players).filter((p) => p.clubId === latestClub.id);
    const coachEffects = computeCoachTacticalEffects(latestClub, latestSquad);
    if (ug > og && latestClub.coachingStaff) {
      const nextStaff = awardCoachMatchWinXp(
        latestClub.coachingStaff,
        deriveCoachMatchVision(latestClub.tactics)
      );
      nextState.clubs = {
        ...nextState.clubs,
        [latestClub.id]: { ...latestClub, coachingStaff: nextStaff },
      };
    }

    const slotByPlayer = new Map(
      latestClub.tactics.slots
        .filter((s) => s.playerId)
        .map((s) => [s.playerId as string, s.role])
    );
    const masteredPlayers = { ...nextState.players };
    for (const perf of userMatchSummary.performances) {
      if (perf.clubId !== latestClub.id || perf.minutesPlayed <= 0) continue;
      const p = masteredPlayers[perf.playerId];
      if (!p) continue;
      const assignedRole =
        slotByPlayer.get(p.id) ?? p.trainingFocus?.inPossessionRole ?? p.preferredRoles[0]?.role;
      if (assignedRole) {
        masteredPlayers[p.id] = advancePlayerRoleMastery(
          p,
          assignedRole,
          perf.minutesPlayed * 0.45 * coachEffects.roleMasterySpeedMult
        );
      }
    }
    nextState.players = masteredPlayers;
  }

  // Simulate any AI fixtures due on or before today
  const dueAi = nextState.fixtures.filter(
    (f) =>
      !f.played &&
      f.homeClubId !== nextState.userClubId &&
      f.awayClubId !== nextState.userClubId &&
      f.scheduledDate <= nextState.currentDate
  );
  nextState = simulateAiFixturesBatch(nextState, dueAi, true);

  // Advance Cup rounds if all matches on this date completed, and sync next round user cup ties
  const cupStep = advanceCupRoundsIfReady(nextState, rng.nextFloat, true);
  nextState.cups = cupStep.cups;
  if (cupStep.inbox.length > 0) {
    nextState.inbox = [
      ...cupStep.inbox.map((m) => ({ ...m, date: m.date ?? nextState.currentDate })),
      ...nextState.inbox,
    ].slice(0, 60);
  }
  nextState.fixtures = syncUserCupFixtures(
    nextState.cups,
    nextState.fixtures,
    nextState.userClubId,
    Object.keys(nextState.referees),
    nextState.season,
    nextState.seed,
    getSeasonStartYear(nextState.databaseSeason)
  );

  // Handle Pre-Season Tournament Round 1 -> Round 2 (Final / 3rd Place) & Prize Money payout
  if (
    userFix &&
    userFix.competitionType === 'PreSeasonTournament' &&
    userFix.preSeasonTournamentId &&
    nextState.preSeason
  ) {
    const tId = userFix.preSeasonTournamentId;
    const tourn = nextState.preSeason.tournaments.find((t) => t.id === tId);
    if (tourn && tourn.semiFinalPairings) {
      const userIsHome = userFix.homeClubId === nextState.userClubId;
      const ug = userIsHome ? userMatchSummary.stats.homeGoals : userMatchSummary.stats.awayGoals;
      const og = userIsHome ? userMatchSummary.stats.awayGoals : userMatchSummary.stats.homeGoals;
      const userWonMatch = ug > og || (ug === og && rng.nextFloat() < 0.55);

      if (userFix.matchweek === 1) {
        const otherSemi = nextState.fixtures.find(
          (f) =>
            f.preSeasonTournamentId === tId &&
            f.matchweek === 1 &&
            f.id !== userFix.id
        );
        let otherWinner = tourn.semiFinalPairings.otherHomeClubId;
        let otherLoser = tourn.semiFinalPairings.otherAwayClubId;
        if (otherSemi?.result) {
          const hw = otherSemi.result.stats.homeGoals >= otherSemi.result.stats.awayGoals;
          otherWinner = hw ? otherSemi.homeClubId : otherSemi.awayClubId;
          otherLoser = hw ? otherSemi.awayClubId : otherSemi.homeClubId;
        }
        const finalOppId = userWonMatch ? otherWinner : otherLoser;
        const round2Name = userWonMatch ? `${tourn.name} — Final` : `${tourn.name} — 3rd Place`;
        const refIds = Object.keys(nextState.referees);
        nextState.fixtures = [
          ...nextState.fixtures,
          {
            id: `${tourn.id}-r2-user`,
            competitionType: 'PreSeasonTournament',
            competitionId: tourn.id,
            preSeasonTournamentId: tourn.id,
            matchweek: 2,
            scheduledDate: tourn.matchDates[1],
            roundName: round2Name,
            homeClubId: nextState.userClubId,
            awayClubId: finalOppId,
            weather: 'Clear',
            refereeId: refIds[0] ?? 'ref-1',
            played: false,
          },
        ];
        nextState.preSeason = {
          ...nextState.preSeason,
          tournaments: nextState.preSeason.tournaments.map((t) =>
            t.id === tId
              ? {
                  ...t,
                  semiFinalPairings: {
                    ...t.semiFinalPairings!,
                    otherWinnerClubId: otherWinner,
                    otherLoserClubId: otherLoser,
                    userWonSemi: userWonMatch,
                  },
                }
              : t
          ),
        };
      } else if (userFix.matchweek === 2 && !tourn.completed) {
        const playedFinal = Boolean(tourn.semiFinalPairings.userWonSemi);
        const prize =
          playedFinal && userWonMatch
            ? tourn.winnerBonus
            : playedFinal
              ? tourn.runnerUpBonus
              : userWonMatch
                ? Math.round(tourn.runnerUpBonus * 0.45)
                : 0;
        const resultLabel =
          playedFinal && userWonMatch
            ? `Champions! Earned €${(prize / 1_000_000).toFixed(2)}M prize`
            : playedFinal
              ? `Runners-Up! Earned €${(prize / 1_000_000).toFixed(2)}M prize`
              : userWonMatch
                ? `3rd Place (€${(prize / 1_000_000).toFixed(2)}M bonus)`
                : '4th Place';

        const uc = nextState.clubs[nextState.userClubId];
        if (prize > 0) {
          nextState.clubs = {
            ...nextState.clubs,
            [uc.id]: {
              ...uc,
              finances: {
                ...uc.finances,
                balance: uc.finances.balance + prize,
                seasonSponsorTotal: uc.finances.seasonSponsorTotal + prize,
              },
            },
          };
        }
        nextState.preSeason = {
          ...nextState.preSeason,
          totalPreSeasonRevenue: nextState.preSeason.totalPreSeasonRevenue + prize,
          tournaments: nextState.preSeason.tournaments.map((t) =>
            t.id === tId ? { ...t, completed: true, resultSummary: resultLabel } : t
          ),
        };
        nextState.inbox = [
          {
            id: `pst-res-${tId}`,
            matchweek: 1,
            date: nextState.currentDate,
            category: 'Board' as const,
            title: `${tourn.name}: ${resultLabel}`,
            body: `Pre-season tournament completed in ${tourn.location}. Total tournament prize credited: €${(prize / 1_000_000).toFixed(2)}M.`,
            read: false,
          },
          ...nextState.inbox,
        ].slice(0, 60);
      }
    }
  }

  const nextUserFix = nextState.fixtures
    .filter(
      (f) =>
        !f.played &&
        (f.homeClubId === nextState.userClubId || f.awayClubId === nextState.userClubId)
    )
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];

  return {
    ...nextState,
    matchweek:
      nextUserFix && nextUserFix.competitionType === 'League'
        ? nextUserFix.matchweek
        : nextState.matchweek,
    lastCalendarAlert: null,
  };
}

/**
 * Advances career simulation by exactly 1 calendar day, stopping when an important event requires attention.
 */
export function advanceOneDay(state: CareerState): DayAdvanceResult {
  const isFirstTeamUserMatch = (f: Fixture) =>
    !f.played &&
    (!f.friendlySquad || f.friendlySquad === 'FIRST_TEAM') &&
    (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId);

  const existingDueMatch = state.fixtures
    .filter((f) => isFirstTeamUserMatch(f) && f.scheduledDate <= state.currentDate)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];

  if (existingDueMatch) {
    const opp =
      state.clubs[
        existingDueMatch.homeClubId === state.userClubId
          ? existingDueMatch.awayClubId
          : existingDueMatch.homeClubId
      ];
    const stopTitle = 'Matchday!';
    const stopDetail = `Fixture vs ${opp?.name ?? 'Opponent'} is ready to kick off.`;
    return {
      state: {
        ...state,
        matchweek: existingDueMatch.matchweek,
        lastCalendarAlert: {
          reason: 'matchday',
          title: stopTitle,
          detail: stopDetail,
          date: state.currentDate,
        },
      },
      stopReason: 'matchday',
      stopTitle,
      stopDetail,
    };
  }

  const seasonEndDate = getSeasonEndDate(state.season, getSeasonStartYear(state.databaseSeason));
  const userClubLeagueId = state.clubs[state.userClubId]?.leagueId;
  const remainingUserMatches = state.fixtures.filter(
    (f) =>
      !f.played &&
      (f.homeClubId === state.userClubId ||
        f.awayClubId === state.userClubId ||
        f.competitionId === userClubLeagueId)
  );
  if (state.currentDate >= seasonEndDate && remainingUserMatches.length === 0) {
    const stopTitle = 'Season Complete (30 June)';
    const stopDetail = `Sporting year ${state.season} has concluded on 30 June. Launch Season ${state.season + 1} starting 1 July!`;
    return {
      state: {
        ...state,
        lastCalendarAlert: {
          reason: 'season_complete',
          title: stopTitle,
          detail: stopDetail,
          date: state.currentDate,
        },
      },
      stopReason: 'season_complete',
      stopTitle,
      stopDetail,
    };
  }

  const nextDate = addDays(state.currentDate, 1);
  let dateHash = 0;
  for (let i = 0; i < nextDate.length; i++) {
    dateHash = (dateHash * 31 + nextDate.charCodeAt(i)) | 0;
  }
  const rng = createRng(state.seed + state.season * 10007 + Math.abs(dateHash));
  let nextState: CareerState = {
    ...state,
    currentDate: nextDate,
    lastCalendarAlert: null,
  };
  const newMessages: InboxMessage[] = [];

  // 1. Daily recovery, EWMA/ACWR workload, 28d position training & muscular risk update
  const userClubObj = nextState.clubs[nextState.userClubId];
  const userTrainingCfg = userClubObj?.trainingConfig ?? createDefaultClubTrainingConfig();
  const windowEnd = addDays(nextDate, 6);
  const matchesInNext7Days = nextState.fixtures.filter(
    (f) =>
      !f.played &&
      f.scheduledDate >= nextDate &&
      f.scheduledDate <= windowEnd &&
      (f.homeClubId === nextState.userClubId || f.awayClubId === nextState.userClubId)
  ).length;
  const userSchedule = resolveCollectiveSchedule(
    userTrainingCfg.scheduleMode,
    matchesInNext7Days
  );

  const userFixToday = nextState.fixtures
    .filter(
      (f) =>
        !f.played &&
        (!f.friendlySquad || f.friendlySquad === 'FIRST_TEAM') &&
        f.scheduledDate <= nextDate &&
        (f.homeClubId === nextState.userClubId || f.awayClubId === nextState.userClubId)
    )
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];

  const recoveredPlayers: Record<string, Player> = { ...nextState.players };
  let injuryStop: { title: string; detail: string } | null = null;

  for (const p of Object.values(recoveredPlayers)) {
    const isTrackedUser =
      p.clubId === nextState.userClubId || p.onLoanFromClubId === nextState.userClubId;

    if (isTrackedUser) {
      const stepRes = stepDailyPlayerWorkload(p, {
        schedule: userSchedule,
        matrix: userTrainingCfg.autoIntensityMatrix,
        doubleIntensityU21Auto: userTrainingCfg.doubleIntensityU21Auto,
        matchMinutesToday: 0,
        isMatchDay: Boolean(userFixToday && p.clubId === nextState.userClubId),
        rngFloat: rng.nextFloat,
      });
      recoveredPlayers[p.id] = stepRes.player;

      if (
        p.clubId === nextState.userClubId &&
        stepRes.triggeredMuscularInjury &&
        !injuryStop &&
        !userFixToday
      ) {
        const inj = stepRes.triggeredMuscularInjury;
        const title = `Training Injury: ${p.firstName} ${p.lastName}`;
        const detail = `${p.firstName} ${p.lastName} sustained a ${inj.injuryType} in training (~${inj.injuredDays} days out, ACWR ${inj.acwr.toFixed(2)}).`;
        newMessages.push({
          id: `inj-${nextDate}-${p.id}`,
          matchweek: nextState.matchweek,
          date: nextDate,
          category: 'System',
          title,
          body: detail,
          read: false,
          playerId: p.id,
          actionRequired: true,
        });
        injuryStop = { title, detail };
      }
      continue;
    }

    const isInjured = p.injuredWeeks > 0 || (p.injuredDays ?? 0) > 0;
    if (isInjured) {
      const remDays = Math.max(0, (p.injuredDays ?? p.injuredWeeks * 7) - 1);
      const nextWeeks = remDays === 0 ? 0 : Math.ceil(remDays / 7);
      recoveredPlayers[p.id] = {
        ...p,
        injuredDays: remDays,
        injuredWeeks: nextWeeks,
        injuryType: remDays === 0 ? undefined : p.injuryType,
        injuryCategory: remDays === 0 ? undefined : p.injuryCategory,
        fitness: clamp(p.fitness + 2, 40, 100),
        sharpness: clamp(Math.round(p.sharpness - 0.5), 45, 100),
      };
    } else {
      const nextFitness = clamp(p.fitness + 5, 42, 100);
      const nextSharpness =
        p.sharpness < 86
          ? clamp(p.sharpness + 1, 45, 100)
          : p.sharpness > 92
            ? clamp(p.sharpness - 1, 45, 100)
            : p.sharpness;
      if (nextFitness !== p.fitness || nextSharpness !== p.sharpness) {
        recoveredPlayers[p.id] = {
          ...p,
          fitness: nextFitness,
          sharpness: nextSharpness,
        };
      }
    }
  }
  nextState.players = recoveredPlayers;

  // 3b. Auto-simulate due Reserve (B/U23) & Youth Team friendlies scheduled by the user
  const dueSubSquadFriendlies = nextState.fixtures.filter(
    (f) =>
      !f.played &&
      f.competitionType === 'Friendly' &&
      (f.friendlySquad === 'RESERVE_TEAM' || f.friendlySquad === 'YOUTH_TEAM') &&
      f.scheduledDate <= nextDate &&
      (f.homeClubId === nextState.userClubId || f.awayClubId === nextState.userClubId)
  );
  if (dueSubSquadFriendlies.length > 0) {
    const updFixtures = [...nextState.fixtures];
    const updPlayers = { ...nextState.players };
    const updClubs = { ...nextState.clubs };
    let nextAcademy = nextState.youthAcademy;
    const uClub = updClubs[nextState.userClubId];

    for (const sFix of dueSubSquadFriendlies) {
      const oppId = sFix.homeClubId === nextState.userClubId ? sFix.awayClubId : sFix.homeClubId;
      const oppClub = updClubs[oppId];
      const fIdx = updFixtures.findIndex((x) => x.id === sFix.id);
      if (fIdx < 0 || !oppClub) continue;

      if (sFix.friendlySquad === 'RESERVE_TEAM') {
        const resClub = uClub.reserveClubId ? updClubs[uClub.reserveClubId] : undefined;
        const simHome = resClub ?? uClub;
        const resPlayers = Object.values(updPlayers).filter((p) => p.clubId === simHome.id);
        const oppPlayers = Object.values(updPlayers).filter((p) => p.clubId === oppClub.id);
        const summary = simulateMatchQuick({
          fixtureId: sFix.id,
          seed: nextState.seed + nextState.season * 401 + sFix.id.length * 29,
          homeClub: simHome,
          awayClub: oppClub,
          homePlayers: resPlayers,
          awayPlayers: oppPlayers,
          referee: nextState.referees[sFix.refereeId] ?? Object.values(nextState.referees)[0],
          weather: sFix.weather,
        });
        for (const p of resPlayers) {
          updPlayers[p.id] = {
            ...p,
            sharpness: clamp(p.sharpness + 5, 45, 100),
            morale: clamp(p.morale + 1, 25, 100),
          };
        }
        const fee = sFix.appearanceFee ?? 0;
        if (fee > 0) {
          updClubs[uClub.id] = {
            ...updClubs[uClub.id],
            finances: {
              ...updClubs[uClub.id].finances,
              balance: updClubs[uClub.id].finances.balance + fee,
              seasonGateTotal: updClubs[uClub.id].finances.seasonGateTotal + fee,
            },
          };
        }
        updFixtures[fIdx] = { ...sFix, played: true, result: summary };
        newMessages.push({
          id: `res-fr-${sFix.id}`,
          matchweek: nextState.matchweek,
          date: nextDate,
          category: 'Match',
          title: `B / U23 Friendly: ${simHome.name} ${summary.stats.homeGoals}-${summary.stats.awayGoals} ${oppClub.shortName}`,
          body: `Reserve friendly completed on ${formatShortCalendarDate(nextDate)}. Reserve players gained +5 Match Sharpness.${fee > 0 ? ` Gate revenue: €${(fee / 1000).toFixed(0)}k.` : ''}`,
          read: false,
        });
      } else {
        const yGoals = rng.nextInt(1, 4);
        const aGoals = rng.nextInt(0, 3);
        const fee = sFix.appearanceFee ?? 0;
        if (fee > 0) {
          updClubs[uClub.id] = {
            ...updClubs[uClub.id],
            finances: {
              ...updClubs[uClub.id].finances,
              balance: updClubs[uClub.id].finances.balance + fee,
              seasonGateTotal: updClubs[uClub.id].finances.seasonGateTotal + fee,
            },
          };
        }
        if (nextAcademy) {
          nextAcademy = {
            ...nextAcademy,
            prospects: nextAcademy.prospects.map((pr, idx) =>
              idx < 11
                ? {
                    ...pr,
                    player: {
                      ...pr.player,
                      growthProgress: (pr.player.growthProgress ?? 0) + 0.16,
                      sharpness: clamp(pr.player.sharpness + 4, 45, 100),
                      morale: clamp(pr.player.morale + 2, 25, 100),
                    },
                  }
                : pr
            ),
          };
        }
        updFixtures[fIdx] = {
          ...sFix,
          played: true,
          result: {
            fixtureId: sFix.id,
            seed: nextState.seed,
            stats: {
              homeGoals: yGoals,
              awayGoals: aGoals,
              homeXG: Math.round((yGoals * 0.88 + 0.3) * 100) / 100,
              awayXG: Math.round((aGoals * 0.88 + 0.25) * 100) / 100,
              homePossession: 52,
              awayPossession: 48,
              homeShots: 9 + yGoals * 2,
              awayShots: 7 + aGoals * 2,
              homeShotsOnTarget: 4 + yGoals,
              awayShotsOnTarget: 3 + aGoals,
              homeFouls: 7,
              awayFouls: 8,
              homeCorners: 4,
              awayCorners: 3,
              homeYellowCards: 1,
              awayYellowCards: 1,
              homeRedCards: 0,
              awayRedCards: 0,
            },
            events: [],
            performances: [],
          },
        };
        newMessages.push({
          id: `yth-fr-${sFix.id}`,
          matchweek: nextState.matchweek,
          date: nextDate,
          category: 'Match',
          title: `Youth Friendly: ${uClub.shortName} U18 ${yGoals}-${aGoals} ${oppClub.shortName} U18`,
          body: `Academy friendly completed on ${formatShortCalendarDate(nextDate)}. Prospects gained match sharpness & development XP.`,
          read: false,
        });
      }
    }
    nextState = {
      ...nextState,
      fixtures: updFixtures,
      players: updPlayers,
      clubs: updClubs,
      youthAcademy: nextAcademy,
    };
  }

  // 3. Simulate due AI fixtures up to nextDate
  const dueAiFixtures = nextState.fixtures.filter(
    (f) =>
      !f.played &&
      f.homeClubId !== nextState.userClubId &&
      f.awayClubId !== nextState.userClubId &&
      f.scheduledDate <= nextDate
  );
  nextState = simulateAiFixturesBatch(nextState, dueAiFixtures, true);

  // 4. Advance Cup rounds on seasonal cup dates & sync user's next cup round fixtures
  const cupStep = advanceCupRoundsIfReady(nextState, rng.nextFloat, true);
  nextState.cups = cupStep.cups;
  newMessages.push(...cupStep.inbox.map((m) => ({ ...m, date: m.date ?? nextDate })));
  nextState.fixtures = syncUserCupFixtures(
    nextState.cups,
    nextState.fixtures,
    nextState.userClubId,
    Object.keys(nextState.referees),
    nextState.season,
    nextState.seed,
    getSeasonStartYear(nextState.databaseSeason)
  );

  // 5. Weekly Monday Finances + Coach Staff Salaries + Weekly Coach Market + Technical Star Training
  const dow = getDayOfWeek(nextDate);
  if (dow === 1) {
    const userClub = nextState.clubs[nextState.userClubId];
    const userLeague = nextState.leagues.find((l) => l.id === userClub.leagueId)!;
    const userSquad = Object.values(nextState.players).filter((p) => p.clubId === userClub.id);
    const mwEstimate = nextState.matchweek;
    const updatedFinClub = processWeeklyFinances(userClub, userSquad, userLeague, mwEstimate, 0, 0);
    const weeklyStaffWage = (userClub.coachingStaff?.coaches ?? []).reduce(
      (sum, c) => sum + c.weeklySalary,
      0
    );
    updatedFinClub.finances = {
      ...updatedFinClub.finances,
      balance: updatedFinClub.finances.balance - weeklyStaffWage,
    };
    nextState.clubs = {
      ...nextState.clubs,
      [userClub.id]: updatedFinClub,
    };

    nextState.coachMarket = generateWeeklyCoachMarket(
      userClub.prestige,
      userLeague?.prestige ?? 75,
      nextDate,
      rng.nextFloat
    );
    nextState.coachMarketWeek = nextDate;

    const coachEffects = computeCoachTacticalEffects(updatedFinClub, userSquad);
    const nextPlayersWeekly = { ...nextState.players };
    for (const p of userSquad) {
      let np = nextPlayersWeekly[p.id];
      const dept = positionGroupToDepartment(getPositionGroup(np.primaryPosition));
      const deptEff = coachEffects.deptWorkload[dept].trainingEfficiencyMult;
      if (np.trainingFocus?.technicalStarTraining) {
        const gkScale = np.primaryPosition === 'GK' ? 0.6 : 1.0;
        const weeklyTechXp = Math.round(160 * deptEff * gkScale * (np.age <= 22 ? 1.15 : 1.0));
        np = advancePlayerTechnicalStarTraining(np, weeklyTechXp);
      }
      const focusRole = np.trainingFocus?.inPossessionRole;
      if (focusRole) {
        np = advancePlayerRoleMastery(np, focusRole, 12 * deptEff * coachEffects.roleMasterySpeedMult);
      }
      nextPlayersWeekly[p.id] = np;
    }
    nextState.players = nextPlayersWeekly;
  }

  // 6. Weekly Friday AI lineup optimization (only clubs with unavailable/missing starters)
  if (dow === 5) {
    const clubsNeedingFix = Object.values(nextState.clubs).filter((c) => {
      if (c.id === nextState.userClubId) return false;
      return c.tactics.slots.some((s) => {
        const pl = s.playerId ? nextState.players[s.playerId] : undefined;
        return !pl || pl.injuredWeeks > 0 || (pl.injuredDays ?? 0) > 0 || pl.suspendedMatches > 0;
      });
    });
    if (clubsNeedingFix.length > 0) {
      const needFixSet = new Set(clubsNeedingFix.map((c) => c.id));
      const byClub = new Map<string, Player[]>();
      for (const p of Object.values(nextState.players)) {
        if (!needFixSet.has(p.clubId)) continue;
        let arr = byClub.get(p.clubId);
        if (!arr) {
          arr = [];
          byClub.set(p.clubId, arr);
        }
        arr.push(p);
      }
      const nextClubs = { ...nextState.clubs };
      for (const c of clubsNeedingFix) {
        nextClubs[c.id] = {
          ...c,
          tactics: autoPickBestLineup(byClub.get(c.id) ?? [], c.tactics),
        };
      }
      nextState.clubs = nextClubs;
    }
  }

  // 6. Weekly Saturday U18/Primavera league & U21 Reserve minutes for user squad
  if (dow === 6) {
    if (nextState.youthAcademy) {
      nextState.youthAcademy = simulateWeeklyU18PrimaveraRound(
        nextState.youthAcademy,
        nextState.clubs[nextState.userClubId],
        rng.nextFloat
      );
    }
    const nextResPlayers = { ...nextState.players };
    for (const p of Object.values(nextResPlayers)) {
      if (
        p.clubId === nextState.userClubId &&
        p.age >= 18 &&
        p.age <= 21 &&
        p.injuredWeeks === 0 &&
        (p.injuredDays ?? 0) === 0 &&
        p.u21Reserve
      ) {
        nextResPlayers[p.id] = {
          ...p,
          u21SeasonMinutes: (p.u21SeasonMinutes ?? 0) + 90,
        };
      }
    }
    nextState.players = nextResPlayers;
  }

  // 7. Monthly Cadence (on month change: 1st of month -> player development + talks + job offers)
  let boardStop: { title: string; detail: string } | null = null;
  const nextMonthKey = nextDate.slice(0, 7);
  if (nextMonthKey !== nextState.lastDevelopmentMonth) {
    nextState.lastDevelopmentMonth = nextMonthKey;
    const developed: Record<string, Player> = { ...nextState.players };
    const grownUserSummary: string[] = [];
    const userClubForDev = nextState.clubs[nextState.userClubId];
    const userSquadForDev = Object.values(developed).filter((pl) => pl.clubId === nextState.userClubId);
    const userCoachEffects = userClubForDev
      ? computeCoachTacticalEffects(userClubForDev, userSquadForDev)
      : null;
    const leagueByIdDay = new Map(nextState.leagues.map((l) => [l.id, l]));

    for (const p of Object.values(developed)) {
      const club = nextState.clubs[p.clubId];
      const league = club ? leagueByIdDay.get(club.leagueId) : undefined;
      const trainingLvl = club?.infrastructure.trainingLevel ?? 5;
      const u21MinsMonth =
        p.u21Reserve && p.age >= 18 && p.age <= 21
          ? Math.min(360, p.u21SeasonMinutes ?? 0)
          : 0;
      const isUser = p.clubId === nextState.userClubId;
      const dept = positionGroupToDepartment(getPositionGroup(p.primaryPosition));
      const deptWorkloadMult = isUser && userCoachEffects
        ? userCoachEffects.deptWorkload[dept].trainingEfficiencyMult
        : 1.0;
      const updated = applyMonthlyDevelopment(p, trainingLvl, getPositionGroup(p.primaryPosition), {
        u21MonthlyMinutes: u21MinsMonth,
        plan: isUser ? getDevelopmentPlanForPlayer(p) : undefined,
        coachWorkloadMult: deptWorkloadMult,
        isRetrainingPosition: Boolean(p.trainingFocus?.secondaryPosTraining),
        isTrainingTechnicalStar: Boolean(p.trainingFocus?.technicalStarTraining),
      });
      updated.dynamicOvrMod = computeDynamicOvrMod(updated);
      updated.xtv = calculateXTV(updated, league?.prestige ?? 75);
      developed[p.id] = updated;

      if (p.clubId === nextState.userClubId && updated.baselineOvr > p.baselineOvr) {
        grownUserSummary.push(`${p.lastName} +${updated.baselineOvr - p.baselineOvr} (${updated.baselineOvr})`);
      }
    }
    nextState.players = developed;

    if (nextState.youthAcademy) {
      const userClub = nextState.clubs[nextState.userClubId];
      const userLeague = nextState.leagues.find((l) => l.id === userClub?.leagueId);
      const nextAcademy = runMonthlyYouthScouting(
        nextState.youthAcademy,
        userClub,
        nextDate,
        rng.nextFloat,
        userLeague?.country ?? 'Italy',
        nextState.season
      );
      const monthlyScoutOpCost = nextAcademy.scouts
        .filter((s) => s.active)
        .reduce(
          (sum, s) =>
            sum +
            (s.monthlyOperatingCost ??
              getScoutMonthlyOperatingCost(
                s.experience,
                s.assignedCountry,
                userLeague?.country ?? 'Italy'
              )),
          0
        );
      nextState.youthAcademy = nextAcademy;
      if (monthlyScoutOpCost > 0 && userClub) {
        nextState.clubs = {
          ...nextState.clubs,
          [userClub.id]: {
            ...userClub,
            finances: {
              ...userClub.finances,
              balance: userClub.finances.balance - monthlyScoutOpCost,
            },
          },
        };
      }
    }

    if (grownUserSummary.length > 0) {
      newMessages.push({
        id: `dev-${nextMonthKey}`,
        matchweek: nextState.matchweek,
        date: nextDate,
        category: 'System',
        title: `Monthly Training Report (${formatShortCalendarDate(nextDate)})`,
        body: `OVR upgrades: ${grownUserSummary.slice(0, 8).join(', ')}${
          grownUserSummary.length > 8 ? ` (+${grownUserSummary.length - 8} more)` : ''
        }.`,
        read: false,
      });
    }

    const talkMsgs = checkTransparentPlayerTalks(
      nextState.clubs[nextState.userClubId],
      Object.values(nextState.players).filter((p) => p.clubId === nextState.userClubId),
      nextState.matchweek
    ).map((m) => ({ ...m, date: nextDate }));
    newMessages.push(...talkMsgs);

    const urgentTalk = talkMsgs.find((m) => m.actionRequired);
    if (urgentTalk) {
      boardStop = { title: urgentTalk.title, detail: urgentTalk.body };
    }

    const jobOffer = maybeGenerateJobOffer(nextState, rng.nextFloat);
    if (jobOffer) {
      nextState.jobOffers = [jobOffer, ...nextState.jobOffers.slice(0, 4)];
      const title = `Managerial Approach: ${nextState.clubs[jobOffer.clubId]?.name}`;
      newMessages.push({
        id: `job-msg-${jobOffer.id}`,
        matchweek: nextState.matchweek,
        date: nextDate,
        category: 'JobOffer',
        title,
        body: jobOffer.message,
        read: false,
        actionRequired: true,
      });
      boardStop = { title, detail: jobOffer.message };
    }
  }

  // Activate post-season Championship/Relegation splits when regular-season rounds finish
  nextState = maybeActivateLeaguePostSeasonSplits(nextState, rng);

  // Daily AI-to-AI market window activity during open transfer windows
  if (isTransferWindowOpenOnDate(nextDate)) {
    nextState = executeAiToAiTransferWindowPass(nextState, 2, rng.nextFloat).state;
  }

  // 8. Incoming Transfer Bids during active transfer window dates
  let offerStop: { title: string; detail: string } | null = null;
  let nextIncoming = [...nextState.incomingOffers];
  const pendingBidsCount = nextIncoming.filter((o) => o.status === 'Pending').length;
  if (isTransferWindowOpenOnDate(nextDate) && pendingBidsCount < 3 && rng.chance(0.11)) {
    const userPlayers = Object.values(nextState.players).filter(
      (p) => p.clubId === nextState.userClubId && !p.onLoanFromClubId && p.baselineOvr >= 68
    );
    const aiBuyers = Object.values(nextState.clubs).filter(
      (c) => c.id !== nextState.userClubId && c.finances.transferBudget >= 1_000_000
    );
    if (userPlayers.length > 0 && aiBuyers.length > 0) {
      const targetPlayer = rng.pick(userPlayers);
      const affordableBuyers = aiBuyers.filter(
        (b) => b.finances.transferBudget >= targetPlayer.xtv * 0.9
      );
      if (affordableBuyers.length > 0) {
        const buyer = rng.pick(affordableBuyers);
        const bid = generateIncomingAiOffer(
          targetPlayer,
          nextState.clubs[nextState.userClubId],
          buyer,
          nextState.matchweek,
          rng.nextFloat
        );
        nextIncoming = [bid, ...nextIncoming.slice(0, 7)];
        const title = `Incoming Bid: ${targetPlayer.firstName} ${targetPlayer.lastName}`;
        newMessages.push({
          id: `bid-msg-${bid.id}`,
          matchweek: nextState.matchweek,
          date: nextDate,
          category: 'Transfer',
          title,
          body: bid.responseMessage,
          read: false,
          actionRequired: true,
        });
        offerStop = { title, detail: bid.responseMessage };
      }
    }
  }

  nextState = {
    ...nextState,
    matchweek: userFixToday ? userFixToday.matchweek : nextState.matchweek,
    incomingOffers: nextIncoming,
    inbox: [...newMessages, ...nextState.inbox].slice(0, 60),
  };

  // Check Priority Stop Reasons
  let stopReason: DayStopReason | null = null;
  let stopTitle: string | undefined;
  let stopDetail: string | undefined;

  if (userFixToday) {
    const opp =
      nextState.clubs[
        userFixToday.homeClubId === nextState.userClubId
          ? userFixToday.awayClubId
          : userFixToday.homeClubId
      ];
    stopReason = 'matchday';
    stopTitle = 'Matchday!';
    stopDetail = `Matchday vs ${opp?.name ?? 'Opponent'} (${formatShortCalendarDate(nextDate)}).`;
  } else if (offerStop) {
    stopReason = 'transfer_offer';
    stopTitle = offerStop.title;
    stopDetail = offerStop.detail;
  } else if (injuryStop) {
    stopReason = 'injury';
    stopTitle = injuryStop.title;
    stopDetail = injuryStop.detail;
  } else if (boardStop) {
    stopReason = 'board_mail';
    stopTitle = boardStop.title;
    stopDetail = boardStop.detail;
  } else {
    const remAfter = nextState.fixtures.filter(
      (f) =>
        !f.played &&
        (f.homeClubId === nextState.userClubId ||
          f.awayClubId === nextState.userClubId ||
          f.competitionId === userClubLeagueId)
    );
    if (nextDate >= seasonEndDate && remAfter.length === 0) {
      stopReason = 'season_complete';
      stopTitle = 'Season Complete (30 June)';
      stopDetail = `Sporting year ${nextState.season} ended on 30 June. Start Season ${nextState.season + 1} on 1 July!`;
    }
  }

  if (stopReason && stopTitle && stopDetail) {
    nextState = {
      ...nextState,
      lastCalendarAlert: {
        reason: stopReason,
        title: stopTitle,
        detail: stopDetail,
        date: nextDate,
      },
    };
  }

  return { state: nextState, stopReason, stopTitle, stopDetail };
}

export function advanceToNextSeason(state: CareerState): CareerState {
  const rng = createRng(state.seed + state.season * 7777);
  const nextSeason = state.season + 1;
  let completedState = { ...state };

  // Finish any remaining unplayed fixtures in longer foreign leagues (e.g. 46-MW Championship)
  const remaining = completedState.fixtures.filter((f) => !f.played);
  if (remaining.length > 0) {
    completedState = simulateAiFixturesBatch(completedState, remaining, false);
  }

  // Finish any unplayed cup finals before harvesting domestic cup winners for European qualification
  for (let pass = 0; pass < 5; pass++) {
    const hasPendingCup = completedState.cups.some((c) => !c.championClubId);
    if (!hasPendingCup) break;
    const step = advanceCupRoundsIfReady(
      { ...completedState, matchweek: 28 },
      rng.nextFloat,
      false
    );
    completedState = { ...completedState, cups: step.cups };
  }

  const nextClubs = { ...completedState.clubs };
  const nextPlayers = { ...completedState.players };
  const messages: InboxMessage[] = [];
  const completedCpuLeagues = stepCpuBackgroundLeagues(
    completedState.leagues,
    nextClubs,
    completedState.currentDate,
    completedState.seed + completedState.season * 1009,
    true
  );
  const nextLeagues = completedCpuLeagues.map((l) => ({
    ...l,
    standings: sortStandings(l.standings),
  }));

  // Snapshot final Tier-1 standings & domestic cup winners BEFORE promo/relegation resets rows to zero
  const preResetTier1Snapshot = nextLeagues
    .filter((l) => l.tier === 1)
    .map((l) => ({ ...l, standings: [...l.standings] }));
  const domesticCupWinnersByCountry: Record<string, string> = {};
  for (const cup of completedState.cups) {
    if (cup.scope === 'Domestic' && cup.country && cup.championClubId) {
      domesticCupWinnersByCountry[cup.country] = cup.championClubId;
    }
  }

  // Compute league-normalized rating baselines & team finish ratios for Dynamic Potential (O(P) single pass)
  const leagueAvgRatingMap = new Map<string, number>();
  const clubFinishRatioMap = new Map<string, number>();
  for (const league of nextLeagues) {
    const count = league.standings.length;
    league.standings.forEach((row, idx) => {
      const ratio = count > 1 ? (count - 1 - idx) / (count - 1) : 0.5;
      clubFinishRatioMap.set(row.clubId, ratio);
    });
  }
  const leagueRatingAccum = new Map<string, { sum: number; cnt: number }>();
  for (const p of Object.values(nextPlayers)) {
    if (p.seasonStats.appearances > 0 && p.seasonStats.avgRating > 0) {
      const lid = nextClubs[p.clubId]?.leagueId;
      if (!lid) continue;
      const acc = leagueRatingAccum.get(lid);
      if (acc) {
        acc.sum += p.seasonStats.avgRating;
        acc.cnt += 1;
      } else {
        leagueRatingAccum.set(lid, { sum: p.seasonStats.avgRating, cnt: 1 });
      }
    }
  }
  for (const league of nextLeagues) {
    const acc = leagueRatingAccum.get(league.id);
    leagueAvgRatingMap.set(league.id, acc && acc.cnt > 0 ? acc.sum / acc.cnt : 6.6);
  }

  // Apply end-of-season Dynamic Potential across ALL clubs (User + AI Deeper Simulation)
  for (const p of Object.values(nextPlayers)) {
    const club = nextClubs[p.clubId];
    const leagueAvg = club ? leagueAvgRatingMap.get(club.leagueId) ?? 6.6 : 6.6;
    const teamFinish = club ? clubFinishRatioMap.get(club.id) ?? 0.5 : 0.5;
    nextPlayers[p.id] = applySeasonalDynamicPotential(p, leagueAvg, teamFinish);
  }

  // 0. Resolve Loan Buy Obligations & AI Loan Buy Options BEFORE resetting standings & seasonStats
  const extraTransferHistory = [...completedState.transferHistory];
  for (const p of Object.values(nextPlayers)) {
    if (!p.onLoanFromClubId || !p.loanClause || p.loanClause.type === 'DRY_LOAN' || p.loanClause.exercised) {
      continue;
    }
    const borrower = nextClubs[p.clubId];
    const owner = nextClubs[p.onLoanFromClubId];
    if (!borrower || !owner) continue;

    const evalProg = evaluateLoanClauseProgress({
      player: p,
      clause: p.loanClause,
      borrowerClubId: borrower.id,
      leagues: nextLeagues,
      cups: completedState.cups,
      players: nextPlayers,
    });
    if (!evalProg.triggered) continue;

    const fee = p.loanClause.buyoutFee;
    const isObligation = p.loanClause.type === 'OBLIGATION_TO_BUY';
    const aiExercisesOption =
      p.loanClause.type === 'OPTION_TO_BUY' &&
      borrower.id !== completedState.userClubId &&
      p.xtv >= fee * 0.88 &&
      borrower.finances.transferBudget >= fee;

    if (isObligation || aiExercisesOption) {
      nextClubs[borrower.id] = {
        ...borrower,
        finances: {
          ...borrower.finances,
          transferBudget: Math.max(0, borrower.finances.transferBudget - fee),
          balance: borrower.finances.balance - fee,
          seasonTransferNet: borrower.finances.seasonTransferNet - fee,
        },
      };
      nextClubs[owner.id] = {
        ...owner,
        finances: {
          ...owner.finances,
          transferBudget: owner.finances.transferBudget + Math.round(fee * 0.85),
          balance: owner.finances.balance + fee,
          seasonTransferNet: owner.finances.seasonTransferNet + fee,
        },
      };
      nextPlayers[p.id] = {
        ...p,
        clubId: borrower.id,
        onLoanFromClubId: undefined,
        loanToClubId: undefined,
        loanMinMinutesPct: undefined,
        loanMatchesSinceJoined: undefined,
        loanMinutesPlayed: undefined,
        loanAvailableMinutes: undefined,
        loanClause: undefined,
        contractYearsLeft: 4,
        bookValue: fee,
        annualAmortization: calculateAnnualAmortization(fee, 4),
      };
      extraTransferHistory.unshift({
        season: completedState.season,
        matchweek: completedState.matchweek,
        playerId: p.id,
        playerName: `${p.firstName} ${p.lastName}`,
        fromClubId: owner.id,
        toClubId: borrower.id,
        fee,
        type: 'Transfer',
      });
      if (borrower.id === completedState.userClubId || owner.id === completedState.userClubId) {
        messages.push({
          id: `loan-buy-${nextSeason}-${p.id}`,
          matchweek: 1,
          category: 'Transfer',
          title: `Loan ${isObligation ? 'Obligation' : 'Option'} Triggered: ${p.firstName} ${p.lastName}`,
          body: `${borrower.name} completed the €${(fee / 1_000_000).toFixed(2)}M permanent buyout from ${owner.name} (${evalProg.summaryText}).`,
          read: false,
          playerId: p.id,
        });
      }
    }
  }
  completedState = { ...completedState, transferHistory: extraTransferHistory.slice(0, 200) };

  // 1. Generalized 5-Country 3-Tier Promotion & Relegation (Tier 1 <-> Tier 2 <-> Tier 3)
  const leagueBuckets = new Map<string, string[]>(
    nextLeagues.map((l) => [l.id, l.standings.map((r) => r.clubId)])
  );

  // Tier 2 <-> Tier 1 swaps, then Tier 3 <-> Tier 2 swaps
  for (const tier of [2, 3] as const) {
    const targetParents = new Set(
      nextLeagues.filter((l) => l.tier === tier && l.promotesToLeagueId).map((l) => l.promotesToLeagueId!)
    );

    for (const parentId of targetParents) {
      const parentLeague = nextLeagues.find((l) => l.id === parentId);
      const childLeagues = nextLeagues.filter((l) => l.tier === tier && l.promotesToLeagueId === parentId);
      if (!parentLeague || childLeagues.length === 0) continue;

      const parentClubIds = new Set(leagueBuckets.get(parentId) ?? []);
      const promotedIds: string[] = [];
      for (const ch of childLeagues) {
        const list = leagueBuckets.get(ch.id) ?? [];
        const eligible: string[] = [];
        const ineligible: string[] = [];
        for (const cid of list) {
          const parentClubId = nextClubs[cid]?.parentClubId;
          const parentInUpper = Boolean(parentClubId && parentClubIds.has(parentClubId));
          const isNonPromotable = Boolean(nextClubs[cid]?.nonPromotable);
          if (!parentInUpper && !isNonPromotable) {
            eligible.push(cid);
          } else {
            ineligible.push(cid);
          }
        }

        let up: string[] = [];
        let stayEligible: string[] = [];

        if (ch.id === 'league-poland-1-liga' && eligible.length >= 6) {
          // Poland I liga: Top 2 direct + 3rd–6th 4-team promotion play-off
          const direct = eligible.slice(0, 2);
          const playoffPool = eligible.slice(2, 6);
          const playoffWinner = resolvePromotionPlayoffWinner(
            ch.id,
            playoffPool,
            nextClubs,
            completedState.players,
            completedState.seed + nextSeason * 101
          );
          up = [...direct, playoffWinner];
          const upSet = new Set(up);
          stayEligible = eligible.filter((cid) => !upSet.has(cid));
        } else if (ch.id === 'league-ireland-first' && eligible.length >= 5) {
          // Ireland First Division: 1st direct + 2nd–5th play-off winner faces 9th in Premier Division
          const direct = eligible.slice(0, 1);
          const playoffPool = eligible.slice(1, 5);
          const challenger = resolvePromotionPlayoffWinner(
            ch.id,
            playoffPool,
            nextClubs,
            completedState.players,
            completedState.seed + nextSeason * 103
          );
          const parentListNow = leagueBuckets.get(parentId) ?? [];
          const ninthClubId = parentListNow.length >= 2 ? parentListNow[parentListNow.length - 2] : undefined;
          const challengerWins =
            ninthClubId !== undefined &&
            resolvePromotionRelegationPlayoff(
              ninthClubId,
              challenger,
              nextClubs,
              completedState.players,
              completedState.seed + nextSeason * 107
            ) === challenger;
          up = challengerWins ? [...direct, challenger] : direct;
          const upSet = new Set(up);
          stayEligible = eligible.filter((cid) => !upSet.has(cid));
        } else {
          const spots = Math.min(ch.promotionSpots || 1, Math.max(0, list.length - 4));
          up = eligible.slice(0, spots);
          stayEligible = eligible.slice(spots);
        }

        promotedIds.push(...up);
        leagueBuckets.set(ch.id, [...stayEligible, ...ineligible]);
      }

      const parentList = leagueBuckets.get(parentId) ?? [];
      const dropCount = Math.min(promotedIds.length, Math.max(0, parentList.length - 4));
      const relegatedIds = parentList.slice(-dropCount);
      const stayParent = parentList.slice(0, parentList.length - dropCount);

      leagueBuckets.set(parentId, [...stayParent, ...promotedIds.slice(0, dropCount)]);
      // Distribute relegated clubs evenly across child leagues
      relegatedIds.forEach((cid, idx) => {
        const targetChild = childLeagues[idx % childLeagues.length];
        leagueBuckets.get(targetChild.id)!.push(cid);
        nextClubs[cid] = {
          ...nextClubs[cid],
          leagueId: targetChild.id,
          prestige: Math.max(54, nextClubs[cid].prestige - 3),
          boardObjective: 'Promotion Push',
        };
      });

      for (const pid of promotedIds.slice(0, dropCount)) {
        nextClubs[pid] = {
          ...nextClubs[pid],
          leagueId: parentId,
          prestige: Math.min(86, nextClubs[pid].prestige + 4),
          boardObjective: parentLeague.tier === 1 ? 'Avoid Relegation' : 'Top Half',
        };
      }

      if (promotedIds.includes(completedState.userClubId)) {
        const bonus = parentLeague.tier === 1 ? 8_500_000 : 2_000_000;
        nextClubs[completedState.userClubId].finances.transferBudget += bonus;
        messages.push({
          id: `promo-${nextSeason}`,
          matchweek: 1,
          category: 'Board',
          title: `PROMOTED TO ${parentLeague.name.toUpperCase()}!`,
          body: `The Board awarded an extra €${(bonus / 1_000_000).toFixed(1)}M transfer budget for the new division.`,
          read: false,
        });
      } else if (relegatedIds.includes(completedState.userClubId)) {
        messages.push({
          id: `rele-${nextSeason}`,
          matchweek: 1,
          category: 'Board',
          title: `Relegated from ${parentLeague.name}`,
          body: 'The Board expects an immediate Promotion Push this season.',
          read: false,
        });
      }
    }
  }

  for (const league of nextLeagues) {
    const finalIds = leagueBuckets.get(league.id) ?? [];
    league.standings = finalIds.map((clubId) => ({
      clubId,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      points: 0,
      form: [],
    }));
  }

  // 2. Age players, return loans, handle realistic retirements + 1:1 Regen conservation + Pregens
  type PosCount = { GK: number; DEF: number; MID: number; FWD: number; total: number };
  const clubPosCounts = new Map<string, PosCount>();
  for (const cid of Object.keys(nextClubs)) {
    clubPosCounts.set(cid, { GK: 0, DEF: 0, MID: 0, FWD: 0, total: 0 });
  }
  let currentFreeAgentCount = 0;
  for (const p of Object.values(nextPlayers)) {
    const homeCid = p.onLoanFromClubId ?? p.clubId;
    if (homeCid === FREE_AGENT_CLUB_ID) {
      currentFreeAgentCount += 1;
      continue;
    }
    const counts = clubPosCounts.get(homeCid);
    if (counts) {
      counts[getPositionGroup(p.primaryPosition)] += 1;
      counts.total += 1;
    }
  }

  const retiredRetirees: { retiree: Player; originClubId: string; contractExpired: boolean }[] = [];
  const activeEliteCandidates: Player[] = [];

  for (const p of Object.values(nextPlayers)) {
    const contractExpired = p.contractYearsLeft <= 1;
    const aged: Player = {
      ...p,
      age: p.age + 1,
      contractYearsLeft: Math.max(1, p.contractYearsLeft - 1),
      clubId: p.onLoanFromClubId ?? p.clubId,
      onLoanFromClubId: undefined,
      loanToClubId: undefined,
      loanMinMinutesPct: undefined,
      loanMatchesSinceJoined: undefined,
      loanMinutesPlayed: undefined,
      loanAvailableMinutes: undefined,
      loanClause: undefined,
      fitness: 100,
      injuredWeeks: 0,
      injuredDays: 0,
      injuryType: undefined,
      injuryCategory: undefined,
      u21SeasonMinutes: 0,
      suspendedMatches: 0,
      yellowCardsSeason: 0,
      seasonStats: {
        appearances: 0,
        starts: 0,
        minutes: 0,
        goals: 0,
        assists: 0,
        cleanSheets: 0,
        yellowCards: 0,
        redCards: 0,
        ratingSum: 0,
        avgRating: 0,
      },
    };

    if (shouldPlayerRetire(aged, rng.nextFloat())) {
      const originClubId = aged.clubId;
      delete nextPlayers[p.id];

      if (originClubId !== FREE_AGENT_CLUB_ID) {
        const cnt = clubPosCounts.get(originClubId);
        if (cnt) {
          cnt[getPositionGroup(aged.primaryPosition)] = Math.max(0, cnt[getPositionGroup(aged.primaryPosition)] - 1);
          cnt.total = Math.max(0, cnt.total - 1);
        }
        const clubObj = nextClubs[originClubId];
        if (clubObj) {
          nextClubs[originClubId] = {
            ...clubObj,
            tactics: {
              ...clubObj.tactics,
              slots: clubObj.tactics.slots.map((s) => (s.playerId === p.id ? { ...s, playerId: null } : s)),
              benchPlayerIds: clubObj.tactics.benchPlayerIds.filter((id) => id !== p.id),
            },
          };
        }
        if (originClubId === state.userClubId) {
          messages.push({
            id: `ret-${nextSeason}-${p.id}`,
            matchweek: 1,
            category: 'System',
            title: `Retirement: ${p.firstName} ${p.lastName}`,
            body: `Club veteran ${p.firstName} ${p.lastName} (${p.age} yrs, OVR ${p.baselineOvr}) announced his retirement.`,
            read: false,
          });
        }
        retiredRetirees.push({ retiree: aged, originClubId, contractExpired });
      } else {
        currentFreeAgentCount = Math.max(0, currentFreeAgentCount - 1);
      }
    } else {
      const league = aged.clubId !== FREE_AGENT_CLUB_ID
        ? nextLeagues.find((l) => l.id === nextClubs[aged.clubId]?.leagueId)
        : undefined;
      aged.xtv = calculateXTV(aged, league?.prestige ?? 75);
      nextPlayers[p.id] = aged;
      if (aged.baselineOvr >= 84 && aged.age >= 27 && aged.clubId !== FREE_AGENT_CLUB_ID) {
        activeEliteCandidates.push(aged);
      }
    }
  }

  // 1:1 Demographic Conservation & Contractual Routing for Regens (Title Update 1.0.4 cap [58..78])
  const MIN_POS_TARGET = { GK: 2, DEF: 6, MID: 5, FWD: 4 } as const;
  let regenSeq = 1;
  for (const { retiree, originClubId, contractExpired } of retiredRetirees) {
    const originClub = nextClubs[originClubId];
    const originLeague = nextLeagues.find((l) => l.id === originClub?.leagueId);
    const leagueClubIds = originLeague ? originLeague.standings.map((r) => r.clubId) : [originClubId];
    const posGroup = getPositionGroup(retiree.primaryPosition);

    const allLeagueClubsCovered = leagueClubIds.every((cid) => {
      const cnt = clubPosCounts.get(cid);
      return cnt && cnt.total >= 18 && cnt[posGroup] >= MIN_POS_TARGET[posGroup];
    });

    let targetClubId: string;
    if (contractExpired && allLeagueClubsCovered && currentFreeAgentCount < 140) {
      targetClubId = FREE_AGENT_CLUB_ID;
      currentFreeAgentCount += 1;
    } else {
      targetClubId =
        [...leagueClubIds].sort((a, b) => {
          const ca = clubPosCounts.get(a) ?? { GK: 9, DEF: 9, MID: 9, FWD: 9, total: 99 };
          const cb = clubPosCounts.get(b) ?? { GK: 9, DEF: 9, MID: 9, FWD: 9, total: 99 };
          if (ca.total < 18 && cb.total >= 18) return -1;
          if (cb.total < 18 && ca.total >= 18) return 1;
          if (ca[posGroup] !== cb[posGroup]) return ca[posGroup] - cb[posGroup];
          return ca.total - cb.total;
        })[0] ?? originClubId;
    }

    const regen = generateRegen(
      retiree,
      targetClubId,
      nextSeason,
      regenSeq++,
      rng.nextFloat,
      originLeague?.prestige ?? originClub?.prestige ?? 75
    );
    nextPlayers[regen.id] = regen;

    if (targetClubId !== FREE_AGENT_CLUB_ID && nextClubs[targetClubId]) {
      const cnt = clubPosCounts.get(targetClubId);
      if (cnt) {
        cnt[posGroup] += 1;
        cnt.total += 1;
      }
      nextClubs[targetClubId] = {
        ...nextClubs[targetClubId],
        tactics: {
          ...nextClubs[targetClubId].tactics,
          benchPlayerIds: [...nextClubs[targetClubId].tactics.benchPlayerIds, regen.id],
        },
      };
    }
  }

  // Guarantee every club maintains minimum 18-man squad floor after retirements
  const samplePlayerTemplate = Object.values(nextPlayers)[0];
  for (const league of nextLeagues) {
    for (const cid of league.standings.map((r) => r.clubId)) {
      const cnt = clubPosCounts.get(cid);
      if (!cnt) continue;
      while (cnt.total < 18) {
        const neededGroup =
          cnt.GK < 2 ? 'GK' : cnt.DEF < 6 ? 'DEF' : cnt.MID < 5 ? 'MID' : 'FWD';
        const templatePos =
          neededGroup === 'GK' ? 'GK' : neededGroup === 'DEF' ? 'CB' : neededGroup === 'MID' ? 'CM' : 'ST';
        const syntheticVeteran: Player = {
          ...samplePlayerTemplate,
          id: `floor-${cid}-${cnt.total}`,
          nationality: league.country,
          primaryPosition: templatePos,
          secondaryPositions: [],
          baselineOvr: clamp(Math.round(nextClubs[cid].prestige * 0.86), 60, 82),
          potential: clamp(Math.round(nextClubs[cid].prestige * 0.9), 64, 85),
        };
        const fillRegen = generateRegen(
          syntheticVeteran,
          cid,
          nextSeason,
          regenSeq++,
          rng.nextFloat,
          league.prestige
        );
        nextPlayers[fillRegen.id] = fillRegen;
        cnt[neededGroup] += 1;
        cnt.total += 1;
        nextClubs[cid] = {
          ...nextClubs[cid],
          tactics: {
            ...nextClubs[cid].tactics,
            benchPlayerIds: [...nextClubs[cid].tactics.benchPlayerIds, fillRegen.id],
          },
        };
      }
    }
  }

  // Rare Pregen event (< 2% annual chance) on active elite players (baselineOvr >= 84, age >= 27, cap [60..74])
  let pregenSeq = 1;
  for (const activeElite of activeEliteCandidates) {
    const club = nextClubs[activeElite.clubId];
    if (!club) continue;
    const league = nextLeagues.find((l) => l.id === club.leagueId);
    const pregen = maybeGeneratePregen(
      activeElite,
      club.id,
      nextSeason,
      pregenSeq,
      rng.nextFloat,
      league?.prestige ?? club.prestige
    );
    if (pregen) {
      pregenSeq += 1;
      nextPlayers[pregen.id] = pregen;
      nextClubs[club.id] = {
        ...nextClubs[club.id],
        tactics: {
          ...nextClubs[club.id].tactics,
          benchPlayerIds: [...nextClubs[club.id].tactics.benchPlayerIds, pregen.id],
        },
      };
      if (club.id === state.userClubId) {
        messages.push({
          id: `pregen-${nextSeason}-${pregen.id}`,
          matchweek: 1,
          category: 'System',
          title: `Prodigy Emerges: ${pregen.firstName} ${pregen.lastName}`,
          body: `A ${pregen.age}-year-old Pregen (${pregen.primaryPosition}, OVR ${pregen.baselineOvr}) sharing roots with ${activeElite.lastName} has emerged at the club!`,
          read: false,
          playerId: pregen.id,
        });
      }
    }
  }

  // 3. Prize Money, Installments Settlement, SCR Audit & Book Amortization
  for (const p of Object.values(nextPlayers)) {
    const amort = p.annualAmortization ?? 0;
    if (amort > 0 || (p.bookValue ?? 0) > 0) {
      nextPlayers[p.id] = {
        ...p,
        bookValue: Math.max(0, (p.bookValue ?? 0) - amort),
      };
    }
  }

  const playersByClubNext = new Map<string, Player[]>();
  for (const p of Object.values(nextPlayers)) {
    if (!playersByClubNext.has(p.clubId)) playersByClubNext.set(p.clubId, []);
    playersByClubNext.get(p.clubId)!.push(p);
  }
  const leagueById = new Map(nextLeagues.map((l) => [l.id, l]));

  for (const club of Object.values(nextClubs)) {
    const squad = playersByClubNext.get(club.id) ?? [];
    const league = leagueById.get(club.leagueId);
    const scrReport = computeClubScrReport(club, squad, league);

    const prizeMoney = club.prestige * 90_000;
    const dueNow = (club.finances.installmentsDue ?? []).filter((i) => i.season <= nextSeason);
    const remainingInst = (club.finances.installmentsDue ?? []).filter((i) => i.season > nextSeason);
    const installmentsPaid = dueNow.reduce((s, i) => s + i.amount, 0);

    let fine = 0;
    let nextEmbargo = club.transferEmbargoUntilSeason;
    let nextDeduction = 0;
    if (scrReport.status === 'RedZone') {
      fine = scrReport.projectedFine;
      nextEmbargo = Math.max(nextEmbargo ?? 0, nextSeason);
      nextDeduction = scrReport.projectedPointsDeduction;
    } else if (scrReport.status === 'LuxuryTax') {
      fine = scrReport.projectedFine;
    }

    // 30 June CLFSR & Settlement Agreement Verdict (exclusion latency resolved after qualification)
    const prevExclusion = club.uefaExclusionPendingSeasons ?? 0;
    let nextLedger = club.financialLedger;
    let nextSettlement = club.settlementAgreement;
    let nextExclusion = prevExclusion;
    let nextExclusionWindow =
      club.uefaExclusionWindowSeasonsRemaining ?? (prevExclusion > 0 ? 3 : 0);
    if (nextLedger) {
      const verdict = evaluateJune30CfcbVerdict(club, nextLedger, nextSettlement);
      nextLedger = verdict.updatedLedger;
      nextSettlement = verdict.updatedSettlement ?? nextSettlement;
      fine += verdict.conditionalFineTriggeredEur;
      nextExclusion += verdict.exclusionSeasonsImposed;
      if (verdict.exclusionSeasonsImposed > 0) {
        nextExclusionWindow = 3;
      }
      if (
        club.id === state.userClubId &&
        (nextSettlement || verdict.status !== 'COMPLIANT')
      ) {
        messages.push({
          id: `cfcb-verdict-${nextSeason}-${club.id}`,
          matchweek: 1,
          category: 'Board',
          title: `CFCB 30 June Verdict: ${verdict.status.replace(/_/g, ' ')}`,
          body: verdict.summary,
          read: false,
        });
      }
    }

    const updatedBalance = club.finances.balance + prizeMoney - installmentsPaid - fine;
    const nextBudget = Math.max(
      250_000,
      Math.max(club.finances.transferBudget - installmentsPaid, Math.round(updatedBalance * 0.42))
    );

    if (club.id === state.userClubId && (scrReport.status !== 'Compliant' || installmentsPaid > 0)) {
      messages.push({
        id: `scr-audit-${nextSeason}-${club.id}`,
        matchweek: 1,
        category: 'Board',
        title: `End-of-Season SCR Audit: ${scrReport.status}`,
        body: `Squad Cost Ratio: ${scrReport.scrPct}% (cap ${scrReport.thresholdPct}%). Installments settled: €${(installmentsPaid / 1_000_000).toFixed(2)}M.${
          fine > 0 ? ` SCR Fine: €${(fine / 1_000_000).toFixed(2)}M.` : ''
        }${nextEmbargo === nextSeason ? ` Transfer embargo imposed for Season ${nextSeason}.` : ''}`,
        read: false,
      });
    }

    // Sponsor contract countdown & automatic renewal fallback
    const currentSponsors =
      club.sponsors ?? generateInitialSponsors(club, league?.prestige ?? 75, rng.nextFloat);
    const updatedSponsors: SponsorContract[] = currentSponsors.map((sp) => {
      const nextRem = sp.seasonsRemaining - 1;
      if (nextRem <= 0) {
        if (club.id === state.userClubId) {
          messages.push({
            id: `sp-exp-${nextSeason}-${sp.slot}`,
            matchweek: 1,
            category: 'Board',
            title: `Sponsor Renewal Due: ${sp.brandName}`,
            body: `Your ${sp.slot.replace('_', ' ')} agreement with ${sp.brandName} has rolled over on interim terms. Visit Finances -> Sponsors to negotiate a stronger deal.`,
            read: false,
          });
        }
        return {
          ...sp,
          seasonsRemaining: 1,
          status: 'Expiring' as const,
        };
      }
      return {
        ...sp,
        seasonsRemaining: nextRem,
        status: nextRem <= 1 ? ('Expiring' as const) : ('Active' as const),
      };
    });
    const nextSponsorWeekly = computeWeeklySponsorIncomeFromContracts(
      updatedSponsors,
      league?.country
    );

    nextClubs[club.id] = {
      ...club,
      isInEuropeanCompetition: false,
      marqueeSoldThisWindow: 0,
      transferEmbargoUntilSeason: nextEmbargo && nextEmbargo >= nextSeason ? nextEmbargo : undefined,
      scrPointsDeduction: nextDeduction,
      financialLedger: nextLedger
        ? { ...nextLedger, bankBalanceEur: updatedBalance }
        : undefined,
      settlementAgreement: nextSettlement,
      uefaExclusionPendingSeasons: nextExclusion,
      uefaExclusionWindowSeasonsRemaining: nextExclusionWindow,
      listATransferBalanceEur: 0,
      uefaSquadRegistration: undefined,
      sponsors: updatedSponsors,
      tactics: autoPickBestLineup(squad, club.tactics),
      finances: {
        ...club.finances,
        weeklySponsorIncome: nextSponsorWeekly,
        balance: updatedBalance,
        transferBudget: nextBudget,
        seasonGateTotal: 0,
        seasonSponsorTotal: 0,
        seasonTvTotal: 0,
        seasonWagesTotal: 0,
        seasonTransferNet: 0,
        installmentsDue: remainingInst,
        seasonAmortizationTotal: 0,
        seasonAgentFeesTotal: 0,
        seasonNetDisposalProfit: 0,
        seasonLuxuryTaxPaid: fine,
      },
    };
  }

  // 4. Generate fresh Fixtures, Official UEFA Competitions & Domestic Cups
  const refIds = Object.keys(state.referees);
  const rawNewFixtures: Fixture[] = [];
  for (const league of nextLeagues) {
    league.postSeasonPhase = 'REGULAR';
    const clubIds = league.standings.map((r) => r.clubId);
    rawNewFixtures.push(...generateAuthenticLeagueFixtures(league.id, clubIds, refIds, rng));
  }
  const baseStartYear = getSeasonStartYear(completedState.databaseSeason);
  const datedLeagueFixtures = assignFixtureDates(rawNewFixtures, nextSeason, baseStartYear);

  const nextUefaCoefficients = rolloverEuropeanSeason(
    completedState.uefaCoefficients ?? createInitialUefaCoefficients(),
    completedState.cups,
    preResetTier1Snapshot,
    nextClubs
  );

  const nonTier1Leagues = nextLeagues.filter((l) => l.tier !== 1);
  const { cups: nextCups, qualification } = buildSeasonalCups(
    [...preResetTier1Snapshot, ...nonTier1Leagues],
    nextClubs,
    nextSeason,
    domesticCupWinnersByCountry,
    rng,
    completedState.userClubId,
    nextUefaCoefficients,
    baseStartYear,
    completedState.databaseSeason
  );
  for (const cid of qualification.allEuropeanClubIds) {
    if (nextClubs[cid]) {
      nextClubs[cid] = { ...nextClubs[cid], isInEuropeanCompetition: true };
    }
  }

  // Reconcile UEFA exclusion latency: only decrement when club genuinely qualified & was skipped
  const servedSet = new Set(qualification.excludedClubIdsServed);
  for (const club of Object.values(nextClubs)) {
    const pending = club.uefaExclusionPendingSeasons ?? 0;
    if (pending <= 0) continue;
    if (servedSet.has(club.id)) {
      const rem = Math.max(0, pending - 1);
      nextClubs[club.id] = {
        ...club,
        uefaExclusionPendingSeasons: rem,
        uefaExclusionWindowSeasonsRemaining:
          rem === 0 ? 0 : Math.max(0, (club.uefaExclusionWindowSeasonsRemaining ?? 3) - 1),
      };
      if (club.id === completedState.userClubId) {
        messages.push({
          id: `uefa-excl-served-${nextSeason}-${club.id}`,
          matchweek: 1,
          category: 'Board',
          title: 'UEFA Exclusion Served',
          body: `${club.name} qualified on sporting merit for Season ${nextSeason} European competition and has now served its 1-season CFCB exclusion.`,
          read: false,
        });
      }
    } else {
      const nextWin = Math.max(0, (club.uefaExclusionWindowSeasonsRemaining ?? 3) - 1);
      nextClubs[club.id] = {
        ...club,
        uefaExclusionPendingSeasons: nextWin <= 0 ? 0 : pending,
        uefaExclusionWindowSeasonsRemaining: nextWin,
      };
    }
  }

  // Reconcile opening-season SCR compliance after finance resets & European qualification updates
  for (const club of Object.values(nextClubs)) {
    const openingScr = computeClubScrReport(
      club,
      playersByClubNext.get(club.id) ?? [],
      leagueById.get(club.leagueId)
    );
    if (openingScr.status === 'RedZone' && club.transferEmbargoUntilSeason !== nextSeason) {
      nextClubs[club.id] = {
        ...club,
        transferEmbargoUntilSeason: Math.max(club.transferEmbargoUntilSeason ?? 0, nextSeason),
        scrPointsDeduction: Math.max(club.scrPointsDeduction ?? 0, openingScr.projectedPointsDeduction),
      };
    }
  }

  const newFixtures = syncUserCupFixtures(
    nextCups,
    datedLeagueFixtures,
    completedState.userClubId,
    refIds,
    nextSeason,
    state.seed,
    baseStartYear
  );

  const seasonStartDate = getSeasonStartDate(nextSeason, baseStartYear);
  const userClubAfter = nextClubs[completedState.userClubId];
  const rolledOverAcademy = completedState.youthAcademy
    ? {
        ...ensureYouthAcademyUpgraded(
          completedState.youthAcademy,
          userClubAfter,
          seasonStartDate,
          rng.nextFloat,
          leagueById.get(userClubAfter.leagueId)?.country ?? 'Italy'
        ),
        youthLeagueMatchweek: 0,
        prospects: completedState.youthAcademy.prospects
          .map((pr) => {
            const nextAge = pr.player.age + 1;
            const nextWaiting =
              nextAge >= 17 && pr.player.baselineOvr >= 62 ? (pr.windowsWaiting ?? 0) + 1 : pr.windowsWaiting ?? 0;
            return {
              ...pr,
              contractType: (nextAge >= 18 ? 'PRO_CONTRACT' : pr.contractType ?? 'YOUTH_SCHOLAR') as
                | 'YOUTH_SCHOLAR'
                | 'PRO_CONTRACT',
              windowsWaiting: nextWaiting,
              poachRisk: nextAge >= 17 && nextWaiting >= 2,
              youthLeagueStats: {
                competition: 'U18_PRIMAVERA' as const,
                appearances: 0,
                starts: 0,
                minutes: 0,
                goals: 0,
                assists: 0,
                ratingSum: 0,
                avgRating: 0,
              },
              player: { ...pr.player, age: nextAge },
            };
          })
          .filter((pr) => pr.player.age <= 20),
      }
    : undefined;
  const euroBadge = qualification.clubCupTier[completedState.userClubId];
  const euroNotice = euroBadge
    ? ` European qualification: ${euroBadge === 'UCL_Q' ? 'UEFA Champions League Qualifying Play-Off' : euroBadge === 'UECL_Q' ? 'UEFA Conference League Qualifying Play-Off' : euroBadge}.`
    : ' Full focus on domestic league & cup campaigns.';

  const nextPreSeason = generatePreSeasonState(
    nextSeason,
    seasonStartDate,
    userClubAfter,
    nextClubs,
    nextLeagues,
    newFixtures,
    nextCups,
    state.seed,
    baseStartYear
  );

  messages.push({
    id: `new-season-${nextSeason}`,
    matchweek: 1,
    date: seasonStartDate,
    category: 'Board',
    title: `Season ${nextSeason} Underway (1 July)`,
    body: `New sporting year opens on 1 July.${euroNotice} Summer transfer window runs 1 Jul – 1 Sep; pre-season friendlies & tournaments available until ${nextPreSeason.cutoffDate}.`,
    read: false,
  });

  const userLeagueMaxMw = newFixtures
    .filter((f) => f.competitionType === 'League' && f.competitionId === userClubAfter.leagueId)
    .reduce((m, f) => Math.max(m, f.matchweek), 34);

  return {
    ...completedState,
    season: nextSeason,
    matchweek: 1,
    totalMatchweeks: userLeagueMaxMw,
    currentDate: seasonStartDate,
    lastDevelopmentMonth: seasonStartDate.slice(0, 7),
    lastCalendarAlert: null,
    leagues: nextLeagues,
    cups: nextCups,
    clubs: nextClubs,
    players: nextPlayers,
    fixtures: newFixtures,
    uefaCoefficients: nextUefaCoefficients,
    shortlistPlayerIds: completedState.shortlistPlayerIds,
    incomingOffers: [],
    sentOffers: (completedState.sentOffers ?? []).slice(0, 20),
    youthAcademy: rolledOverAcademy,
    preSeason: nextPreSeason,
    inbox: [...messages, ...state.inbox].slice(0, 60),
  };
}

// --- User Club Management & Transfer Actions ---

export function updateUserTactics(state: CareerState, tactics: TeamTactics): CareerState {
  const club = state.clubs[state.userClubId];
  const squad = Object.values(state.players).filter((p) => p.clubId === club.id);
  const syncedTactics = syncDerivedCoachVision(tactics);
  const ensured = ensureClubSchemes(club, squad);
  const updatedSchemes = ensured.schemes.map((sc) =>
    sc.id === ensured.activeSchemeId ? { ...sc, tactics: syncedTactics } : sc
  );
  return {
    ...state,
    clubs: {
      ...state.clubs,
      [club.id]: {
        ...club,
        tactics: syncedTactics,
        savedSchemes: updatedSchemes,
        activeSchemeId: ensured.activeSchemeId,
      },
    },
  };
}

export function selectUserTacticalScheme(state: CareerState, schemeId: string): CareerState {
  const club = state.clubs[state.userClubId];
  const squad = Object.values(state.players).filter((p) => p.clubId === club.id);
  const ensured = ensureClubSchemes(club, squad);
  const chosen = ensured.schemes.find((s) => s.id === schemeId);
  if (!chosen) return state;
  const cleanTactics = sanitizeTacticsForSquad(chosen.tactics, squad);
  return {
    ...state,
    clubs: {
      ...state.clubs,
      [club.id]: {
        ...club,
        tactics: cleanTactics,
        savedSchemes: ensured.schemes,
        activeSchemeId: chosen.id,
      },
    },
  };
}

export function saveUserTacticalScheme(
  state: CareerState,
  schemeId: string,
  tactics?: TeamTactics,
  newName?: string
): CareerState {
  const club = state.clubs[state.userClubId];
  const squad = Object.values(state.players).filter((p) => p.clubId === club.id);
  const ensured = ensureClubSchemes(club, squad);
  const sourceTactics = sanitizeTacticsForSquad(tactics ?? club.tactics, squad);
  const updatedSchemes = ensured.schemes.map((sc) =>
    sc.id === schemeId
      ? {
          ...sc,
          name: !sc.isFixed && newName?.trim() ? newName.trim().slice(0, 22) : sc.name,
          tactics: sourceTactics,
        }
      : sc
  );
  return {
    ...state,
    clubs: {
      ...state.clubs,
      [club.id]: {
        ...club,
        tactics: schemeId === ensured.activeSchemeId ? sourceTactics : club.tactics,
        savedSchemes: updatedSchemes,
        activeSchemeId: ensured.activeSchemeId,
      },
    },
  };
}

export function renameUserTacticalScheme(
  state: CareerState,
  schemeId: string,
  newName: string
): CareerState {
  const trimmed = newName.trim().slice(0, 22);
  if (!trimmed) return state;
  const club = state.clubs[state.userClubId];
  const squad = Object.values(state.players).filter((p) => p.clubId === club.id);
  const ensured = ensureClubSchemes(club, squad);
  const updatedSchemes = ensured.schemes.map((sc) =>
    sc.id === schemeId && !sc.isFixed ? { ...sc, name: trimmed } : sc
  );
  return {
    ...state,
    clubs: {
      ...state.clubs,
      [club.id]: {
        ...club,
        savedSchemes: updatedSchemes,
        activeSchemeId: ensured.activeSchemeId,
      },
    },
  };
}

export function setUserTicketPrice(state: CareerState, ticketPrice: number): CareerState {
  const club = state.clubs[state.userClubId];
  return {
    ...state,
    clubs: {
      ...state.clubs,
      [club.id]: {
        ...club,
        finances: { ...club.finances, ticketPrice: clamp(ticketPrice, 10, 95) },
      },
    },
  };
}

export function upgradeUserFacility(
  state: CareerState,
  key: FacilityKey
): { ok: boolean; state: CareerState; message: string } {
  const club = state.clubs[state.userClubId];
  const res = upgradeFacility(club, key);
  if (!res.ok) return { ok: false, state, message: res.message };
  return {
    ok: true,
    state: {
      ...state,
      clubs: { ...state.clubs, [club.id]: res.club },
    },
    message: res.message,
  };
}

function executeTransferDeal(params: {
  state: CareerState;
  player: Player;
  seller: Club;
  buyer: Club;
  totalFee: number;
  upfrontCash: number;
  installmentTotal: number;
  installmentYears: 1 | 2 | 3;
  sellOnPct: number;
  isMarquee: boolean;
  loanBack?: boolean;
}): CareerState {
  const {
    state,
    player,
    seller,
    buyer,
    totalFee,
    upfrontCash,
    installmentTotal,
    installmentYears,
    sellOnPct,
    isMarquee,
    loanBack,
  } = params;

  const sameMultiClubGroup =
    Boolean(seller.multiClubGroupId) && seller.multiClubGroupId === buyer.multiClubGroupId;
  const buyerAgentFee = calculateAgentFee(totalFee, player.wageWeekly * 52);
  const sellerAgentFee = Math.round(totalFee * 0.03);
  const netDisposalProfit = calculateNetDisposalProfit(
    totalFee,
    sellOnPct,
    sellerAgentFee,
    player.bookValue ?? 0,
    sameMultiClubGroup
  );

  const newInstallments: TransferInstallment[] = [];
  if (installmentTotal > 0) {
    const perYear = Math.round(installmentTotal / installmentYears);
    for (let y = 1; y <= installmentYears; y++) {
      newInstallments.push({
        season: state.season + y,
        amount: y === installmentYears ? Math.max(0, installmentTotal - perYear * (installmentYears - 1)) : perYear,
        toClubId: seller.id,
        playerName: `${player.firstName} ${player.lastName}`,
      });
    }
  }

  const contractYears = 4;
  const annualAmort = calculateAnnualAmortization(totalFee, contractYears);

  const nextBuyer: Club = {
    ...buyer,
    listATransferBalanceEur:
      (buyer.listATransferBalanceEur ?? 0) -
      (sameMultiClubGroup ? 0 : annualAmort + Math.round(player.wageWeekly * 52) + buyerAgentFee),
    financialLedger: buyer.financialLedger
      ? {
          ...buyer.financialLedger,
          bankBalanceEur: buyer.financialLedger.bankBalanceEur - upfrontCash - buyerAgentFee,
          footballEarnings3yEur:
            buyer.financialLedger.footballEarnings3yEur - annualAmort - buyerAgentFee,
        }
      : undefined,
    finances: {
      ...buyer.finances,
      transferBudget: Math.max(0, buyer.finances.transferBudget - upfrontCash),
      balance: buyer.finances.balance - upfrontCash - buyerAgentFee,
      seasonTransferNet: buyer.finances.seasonTransferNet - upfrontCash,
      seasonAmortizationTotal: (buyer.finances.seasonAmortizationTotal ?? 0) + annualAmort,
      seasonAgentFeesTotal: (buyer.finances.seasonAgentFeesTotal ?? 0) + buyerAgentFee,
      installmentsDue: [...(buyer.finances.installmentsDue ?? []), ...newInstallments],
    },
    tactics: {
      ...buyer.tactics,
      benchPlayerIds: loanBack ? buyer.tactics.benchPlayerIds : [...buyer.tactics.benchPlayerIds, player.id],
    },
  };

  const sellerSavingsMult = seller.settlementAgreement?.listACostSavingsMultiplier ?? 1.0;
  const sellerListACredit = sameMultiClubGroup
    ? 0
    : Math.round(
        ((player.annualAmortization ?? 0) +
          player.wageWeekly * 52 +
          netDisposalProfit * (seller.settlementAgreement?.listACostSavingsFactorOnProfit ?? 0.33)) *
          sellerSavingsMult
      );

  const nextSeller: Club = {
    ...seller,
    marqueeSoldThisWindow: (seller.marqueeSoldThisWindow ?? 0) + (isMarquee ? 1 : 0),
    listATransferBalanceEur: (seller.listATransferBalanceEur ?? 0) + sellerListACredit,
    financialLedger: seller.financialLedger
      ? {
          ...seller.financialLedger,
          bankBalanceEur: seller.financialLedger.bankBalanceEur + upfrontCash - sellerAgentFee,
          rolling36mTransferProfitLossEur:
            seller.financialLedger.rolling36mTransferProfitLossEur + netDisposalProfit,
          relatedPartyExcludedProfitEur:
            seller.financialLedger.relatedPartyExcludedProfitEur +
            (sameMultiClubGroup ? Math.max(0, totalFee - (player.bookValue ?? 0)) : 0),
          footballEarnings3yEur:
            seller.financialLedger.footballEarnings3yEur + netDisposalProfit,
        }
      : undefined,
    finances: {
      ...seller.finances,
      transferBudget: seller.finances.transferBudget + Math.round(upfrontCash * 0.85),
      balance: seller.finances.balance + upfrontCash - sellerAgentFee,
      seasonTransferNet: seller.finances.seasonTransferNet + upfrontCash,
      seasonNetDisposalProfit: (seller.finances.seasonNetDisposalProfit ?? 0) + netDisposalProfit,
    },
    tactics: loanBack
      ? seller.tactics
      : {
          ...seller.tactics,
          slots: seller.tactics.slots.map((s) => (s.playerId === player.id ? { ...s, playerId: null } : s)),
          benchPlayerIds: seller.tactics.benchPlayerIds.filter((id) => id !== player.id),
        },
  };

  // Transition matching Gentleman's Agreements (Fulfilled exit promises / broken non-aggression pact)
  const nextAgreements = (state.gentlemanAgreements ?? []).map((ag) => {
    if (ag.status !== 'ACTIVE') return ag;
    if (
      (ag.type === 'VERBAL_EXIT_PRICE' || ag.type === 'EXIT_ON_UCL_CLUB_BID') &&
      ag.targetPlayerId === player.id
    ) {
      return evaluateGentlemanAgreementEvent(ag, { type: 'TRANSFER_COMPLETED' }).agreement;
    }
    if (
      ag.type === 'CLUB_NON_AGGRESSION_PACT' &&
      ((ag.clubId === seller.id && ag.counterpartyClubId === buyer.id) ||
        (ag.clubId === buyer.id && ag.counterpartyClubId === seller.id))
    ) {
      return evaluateGentlemanAgreementEvent(ag, { type: 'NON_AGGRESSION_VIOLATED' }).agreement;
    }
    return ag;
  });

  const nextPlayer: Player = {
    ...player,
    clubId: loanBack ? seller.id : buyer.id,
    onLoanFromClubId: loanBack ? buyer.id : undefined,
    loanMinMinutesPct: loanBack ? 60 : undefined,
    contractYearsLeft: contractYears,
    releaseClause: Math.round((Math.max(player.xtv, totalFee) * 1.45) / 100_000) * 100_000,
    bookValue: totalFee,
    annualAmortization: annualAmort,
    joinedDate: state.currentDate,
    isHomegrown: false,
    loyaltyToClub: 50,
    recentMinutes: [],
  };

  return {
    ...state,
    clubs: { ...state.clubs, [buyer.id]: nextBuyer, [seller.id]: nextSeller },
    players: { ...state.players, [player.id]: nextPlayer },
    gentlemanAgreements: nextAgreements,
    transferHistory: [
      {
        season: state.season,
        matchweek: state.matchweek,
        playerId: player.id,
        playerName: `${player.firstName} ${player.lastName}`,
        fromClubId: seller.id,
        toClubId: buyer.id,
        fee: totalFee,
        type: 'Transfer',
      },
      ...state.transferHistory.slice(0, 199),
    ],
  };
}

/**
 * Executes a batch of realistic AI-to-AI transfer negotiations strictly through
 * all 4 Transfer Gates + SCR Compliance, tracking hijack & transfer telemetry.
 */
export function executeAiToAiTransferWindowPass(
  state: CareerState,
  maxAttempts: number,
  rngFloat: () => number
): { state: CareerState; dealsCompleted: number; hijackCount: number; attemptCount: number } {
  let nextState = state;
  let dealsCompleted = 0;
  let hijackCount = 0;
  let attemptCount = 0;

  const clubs = Object.values(nextState.clubs).filter(
    (c) =>
      c.id !== nextState.userClubId &&
      !(c.transferEmbargoUntilSeason && c.transferEmbargoUntilSeason >= nextState.season) &&
      c.finances.transferBudget >= 1_200_000
  );
  if (clubs.length < 4) return { state: nextState, dealsCompleted, hijackCount, attemptCount };

  const targetPool = Object.values(nextState.players).filter(
    (p) =>
      p.clubId !== nextState.userClubId &&
      p.clubId !== FREE_AGENT_CLUB_ID &&
      !p.onLoanFromClubId &&
      p.baselineOvr >= 67
  );
  if (targetPool.length === 0) return { state: nextState, dealsCompleted, hijackCount, attemptCount };

  const isJuneFiscalPush = nextState.currentDate.slice(5, 7) === '06';
  const activeAgreements = nextState.gentlemanAgreements ?? [];
  const hasActivePact = (c1: string, c2: string) =>
    activeAgreements.some(
      (ag) =>
        ag.type === 'CLUB_NON_AGGRESSION_PACT' &&
        ag.status === 'ACTIVE' &&
        ((ag.clubId === c1 && ag.counterpartyClubId === c2) ||
          (ag.clubId === c2 && ag.counterpartyClubId === c1))
    );

  // During June 1–30 fiscal close, prioritize selling high-capital-gain / academy players from SA clubs
  const orderedPool = isJuneFiscalPush
    ? [...targetPool].sort((a, b) => {
        const saA = nextState.clubs[a.clubId]?.settlementAgreement?.active ? 1 : 0;
        const saB = nextState.clubs[b.clubId]?.settlementAgreement?.active ? 1 : 0;
        if (saB !== saA) return saB - saA;
        const gainA = a.xtv - (a.bookValue ?? 0);
        const gainB = b.xtv - (b.bookValue ?? 0);
        return gainB - gainA;
      })
    : targetPool;

  const squadByClub = new Map<string, Player[]>();
  for (const p of Object.values(nextState.players)) {
    const arr = squadByClub.get(p.clubId);
    if (arr) arr.push(p);
    else squadByClub.set(p.clubId, [p]);
  }
  const leagueByIdAi = new Map(nextState.leagues.map((l) => [l.id, l]));

  for (let i = 0; i < maxAttempts; i++) {
    const buyer = clubs[Math.floor(rngFloat() * clubs.length)];
    const candidate =
      isJuneFiscalPush && i === 0
        ? orderedPool[0]
        : orderedPool[Math.floor(rngFloat() * orderedPool.length)];
    const freshBuyer = nextState.clubs[buyer.id];
    const freshPlayer = nextState.players[candidate.id];
    if (!freshPlayer || !freshBuyer || freshPlayer.clubId === freshBuyer.id) continue;

    const seller = nextState.clubs[freshPlayer.clubId];
    if (!seller || seller.id === nextState.userClubId) continue;
    if (hasActivePact(freshBuyer.id, seller.id)) continue;

    const sellerLeague = leagueByIdAi.get(seller.leagueId);
    const buyerLeague = leagueByIdAi.get(freshBuyer.leagueId);
    const bidFee = Math.round((freshPlayer.xtv * (1.02 + rngFloat() * 0.25)) / 50_000) * 50_000;
    const upfrontCash = Math.round(bidFee * 0.7);
    const installmentTotal = Math.max(0, bidFee - upfrontCash);

    const buyerSquad = squadByClub.get(freshBuyer.id) ?? [];
    const preCheck = simulatePreDealCompliance(
      freshBuyer,
      buyerSquad,
      buyerLeague,
      {
        totalFeeEur: bidFee,
        annualWageEur: freshPlayer.wageWeekly * 52,
        contractYears: 4,
      },
      nextState.currentDate
    );
    if (!preCheck.allowed) continue;

    attemptCount += 1;
    const res = evaluateTransferOffer(
      freshPlayer,
      seller,
      freshBuyer,
      bidFee,
      0,
      Object.values(nextState.clubs),
      nextState.players,
      rngFloat,
      {
        currentDate: nextState.currentDate,
        currentSeason: nextState.season,
        sellerLeague,
        buyerLeague,
        upfrontCash,
        deferredAmount: installmentTotal,
        isAiBuyer: true,
      }
    );

    if (res.decision === 'Hijacked') {
      hijackCount += 1;
    } else if (res.decision === 'Accepted') {
      nextState = executeTransferDeal({
        state: nextState,
        player: freshPlayer,
        seller,
        buyer: freshBuyer,
        totalFee: bidFee,
        upfrontCash,
        installmentTotal,
        installmentYears: 2,
        sellOnPct: 0,
        isMarquee: Boolean(res.isMarquee),
      });
      dealsCompleted += 1;
    }
  }

  return { state: nextState, dealsCompleted, hijackCount, attemptCount };
}

export function submitUserTransferBid(
  state: CareerState,
  playerId: string,
  fee: number,
  sellOnPct: number,
  terms?: Partial<TransferTerms>,
  targetSquad: 'FIRST_TEAM' | 'RESERVE_TEAM' = 'FIRST_TEAM'
): {
  status: 'Accepted' | 'Counter' | 'Rejected' | 'Hijacked';
  counterFee?: number;
  hijackFee?: number;
  hijackedByClubName?: string;
  interestScore?: number;
  askingPrice?: number;
  message: string;
  state: CareerState;
} {
  const buyer = state.clubs[state.userClubId];
  const destinationClub =
    targetSquad === 'RESERVE_TEAM' && buyer.reserveClubId && state.clubs[buyer.reserveClubId]
      ? state.clubs[buyer.reserveClubId]
      : buyer;
  const effectiveTargetSquad: 'FIRST_TEAM' | 'RESERVE_TEAM' =
    destinationClub.id === buyer.id ? 'FIRST_TEAM' : 'RESERVE_TEAM';
  const player = state.players[playerId];
  if (!player) return { status: 'Rejected', message: 'Player not found.', state };
  if (player.clubId === buyer.id || player.clubId === destinationClub.id) {
    return { status: 'Rejected', message: 'Player is already in your club structure.', state };
  }

  // Free Agent signing (€0 fee, allowed year-round outside transfer window, still respects policy/embargo)
  if (player.clubId === FREE_AGENT_CLUB_ID) {
    if (buyer.transferEmbargoUntilSeason && buyer.transferEmbargoUntilSeason >= state.season) {
      return {
        status: 'Rejected',
        message: `Transfer embargo active until Season ${buyer.transferEmbargoUntilSeason + 1}.`,
        state,
      };
    }
    if (buyer.recruitmentPolicy === 'BASQUE_CANTERA' && player.nationality !== 'Spain') {
      return {
        status: 'Rejected',
        message: `${buyer.name}'s Basque Cantera policy restricts signings to domestic Basque/Spanish players.`,
        state,
      };
    }
    const nextDest: Club = {
      ...destinationClub,
      tactics: {
        ...destinationClub.tactics,
        benchPlayerIds: [...destinationClub.tactics.benchPlayerIds, player.id],
      },
    };
    const nextPlayer: Player = {
      ...player,
      clubId: destinationClub.id,
      contractYearsLeft: 4,
      releaseClause: Math.round((player.xtv * 1.45) / 100_000) * 100_000,
      bookValue: 0,
      annualAmortization: 0,
      joinedDate: state.currentDate,
      recentMinutes: [],
    };
    const sentRecord: TransferOffer = {
      id: `sent-fa-${state.currentDate}-${player.id}`,
      type: 'Transfer',
      direction: 'OUTGOING',
      playerId: player.id,
      fromClubId: buyer.id,
      toClubId: FREE_AGENT_CLUB_ID,
      fee: 0,
      sellOnPct: 0,
      wageSplitPct: 100,
      targetSquad: effectiveTargetSquad,
      status: 'Accepted',
      createdMatchweek: state.matchweek,
      createdDate: state.currentDate,
      responseMessage: `Signed Free Agent for ${destinationClub.name}`,
    };
    return {
      status: 'Accepted',
      interestScore: 85,
      message: `Signed Free Agent ${player.firstName} ${player.lastName} to ${destinationClub.name} on a free transfer.`,
      state: {
        ...state,
        clubs: { ...state.clubs, [destinationClub.id]: nextDest },
        players: { ...state.players, [player.id]: nextPlayer },
        sentOffers: [sentRecord, ...(state.sentOffers ?? [])].slice(0, 40),
        transferHistory: [
          {
            season: state.season,
            matchweek: state.matchweek,
            playerId: player.id,
            playerName: `${player.firstName} ${player.lastName}`,
            fromClubId: FREE_AGENT_CLUB_ID,
            toClubId: destinationClub.id,
            fee: 0,
            type: 'Transfer',
          },
          ...state.transferHistory,
        ],
        inbox: [
          {
            id: `fa-${state.season}-${state.matchweek}-${player.id}`,
            matchweek: state.matchweek,
            date: state.currentDate,
            category: 'Transfer',
            title: `Signed Free Agent ${player.firstName} ${player.lastName}`,
            body: `${player.firstName} ${player.lastName} joined ${destinationClub.name} on a free transfer.`,
            read: false,
            playerId: player.id,
          },
          ...state.inbox,
        ],
      },
    };
  }

  const windowOpen = state.currentDate
    ? isTransferWindowOpenOnDate(state.currentDate)
    : isTransferWindowOpen(state.matchweek);
  if (!windowOpen) {
    return {
      status: 'Rejected',
      message: 'Transfer window is closed (open Aug 1 – Sep 1 and Jan 1 – Feb 1).',
      state,
    };
  }

  const upfrontCash = clamp(terms?.upfrontFee ?? fee, 0, fee);
  const installmentTotal = Math.max(0, fee - upfrontCash);
  const installmentYears = terms?.installmentYears ?? 2;

  const seller = state.clubs[player.clubId];
  if (!seller) return { status: 'Rejected', message: 'Seller club unavailable.', state };

  const sellerLeague = state.leagues.find((l) => l.id === seller.leagueId);
  const buyerLeague = state.leagues.find((l) => l.id === buyer.leagueId);
  const rng = createRng(state.seed + state.matchweek * 71 + fee);
  const evalRes = evaluateTransferOffer(
    player,
    seller,
    buyer,
    fee,
    sellOnPct,
    Object.values(state.clubs),
    state.players,
    rng.nextFloat,
    {
      currentDate: state.currentDate,
      currentSeason: state.season,
      sellerLeague,
      buyerLeague,
      upfrontCash,
      deferredAmount: installmentTotal,
      isAiBuyer: false,
    }
  );

  if (evalRes.decision === 'Hijacked' && evalRes.hijackedByClubId && evalRes.hijackFee) {
    const hijacker = state.clubs[evalRes.hijackedByClubId];
    const sentRecord: TransferOffer = {
      id: `sent-hijack-${state.currentDate}-${player.id}-${fee}`,
      type: 'Transfer',
      direction: 'OUTGOING',
      playerId: player.id,
      fromClubId: buyer.id,
      toClubId: seller.id,
      fee,
      sellOnPct,
      wageSplitPct: 100,
      targetSquad: effectiveTargetSquad,
      status: 'Hijacked',
      hijackedByClubId: evalRes.hijackedByClubId,
      hijackFee: evalRes.hijackFee,
      createdMatchweek: state.matchweek,
      createdDate: state.currentDate,
      responseMessage: evalRes.message,
    };
    return {
      status: 'Hijacked',
      hijackFee: evalRes.hijackFee,
      hijackedByClubName: hijacker?.name,
      interestScore: evalRes.interestScore,
      askingPrice: evalRes.askingPrice,
      message: evalRes.message,
      state: {
        ...state,
        sentOffers: [sentRecord, ...(state.sentOffers ?? [])].slice(0, 40),
      },
    };
  }

  if (evalRes.decision !== 'Accepted') {
    const sentRecord: TransferOffer = {
      id: `sent-${evalRes.decision.toLowerCase()}-${state.currentDate}-${player.id}-${fee}`,
      type: 'Transfer',
      direction: 'OUTGOING',
      playerId: player.id,
      fromClubId: buyer.id,
      toClubId: seller.id,
      fee,
      sellOnPct,
      wageSplitPct: 100,
      targetSquad: effectiveTargetSquad,
      status: evalRes.decision === 'Counter' ? 'Countered' : 'Rejected',
      counterFee: evalRes.counterFee,
      createdMatchweek: state.matchweek,
      createdDate: state.currentDate,
      responseMessage: evalRes.message,
    };
    return {
      status: evalRes.decision,
      counterFee: evalRes.counterFee,
      interestScore: evalRes.interestScore,
      askingPrice: evalRes.askingPrice,
      message: evalRes.message,
      state: {
        ...state,
        sentOffers: [sentRecord, ...(state.sentOffers ?? [])].slice(0, 40),
      },
    };
  }

  // Execute financial deal with parent club, then route player to reserve club if requested
  const dealtState = executeTransferDeal({
    state,
    player,
    seller,
    buyer,
    totalFee: fee,
    upfrontCash,
    installmentTotal,
    installmentYears,
    sellOnPct,
    isMarquee: Boolean(evalRes.isMarquee),
    loanBack: effectiveTargetSquad === 'FIRST_TEAM' ? terms?.loanBack : false,
  });

  let finalClubs = dealtState.clubs;
  let finalPlayers = dealtState.players;
  if (effectiveTargetSquad === 'RESERVE_TEAM' && destinationClub.id !== buyer.id) {
    const updatedBuyer = finalClubs[buyer.id];
    const updatedReserve = finalClubs[destinationClub.id];
    const dealtPlayer = finalPlayers[player.id];
    finalClubs = {
      ...finalClubs,
      [buyer.id]: {
        ...updatedBuyer,
        tactics: {
          ...updatedBuyer.tactics,
          benchPlayerIds: updatedBuyer.tactics.benchPlayerIds.filter((id) => id !== player.id),
        },
      },
      [destinationClub.id]: {
        ...updatedReserve,
        tactics: {
          ...updatedReserve.tactics,
          benchPlayerIds: [...updatedReserve.tactics.benchPlayerIds, player.id],
        },
      },
    };
    finalPlayers = {
      ...finalPlayers,
      [player.id]: { ...dealtPlayer, clubId: destinationClub.id, u21Reserve: true },
    };
  }

  const acceptedSent: TransferOffer = {
    id: `sent-acc-${state.currentDate}-${player.id}-${fee}`,
    type: 'Transfer',
    direction: 'OUTGOING',
    playerId: player.id,
    fromClubId: buyer.id,
    toClubId: seller.id,
    fee,
    sellOnPct,
    wageSplitPct: 100,
    targetSquad: effectiveTargetSquad,
    status: 'Accepted',
    createdMatchweek: state.matchweek,
    createdDate: state.currentDate,
    responseMessage: evalRes.message,
  };

  return {
    status: 'Accepted',
    interestScore: evalRes.interestScore,
    askingPrice: evalRes.askingPrice,
    message: evalRes.message,
    state: {
      ...dealtState,
      clubs: finalClubs,
      players: finalPlayers,
      sentOffers: [acceptedSent, ...(dealtState.sentOffers ?? [])].slice(0, 40),
      inbox: [
        {
          id: `tr-${state.matchweek}-${player.id}`,
          matchweek: state.matchweek,
          date: state.currentDate,
          category: 'Transfer',
          title: `Signed ${player.firstName} ${player.lastName}`,
          body: `Completed €${(fee / 1_000_000).toFixed(2)}M deal for ${destinationClub.name} from ${seller.name} (€${(upfrontCash / 1_000_000).toFixed(2)}M upfront${installmentTotal > 0 ? `, €${(installmentTotal / 1_000_000).toFixed(2)}M over ${installmentYears}y` : ''}).`,
          read: false,
          playerId: player.id,
        },
        ...dealtState.inbox,
      ],
    },
  };
}

/**
 * Allows recalling a loaned-out youngster for free with breach compensation
 * if playing time falls below negotiated `loanMinMinutesPct` after >= 7 matches.
 */
export function recallLoanedPlayer(
  state: CareerState,
  playerId: string
): { ok: boolean; state: CareerState; message: string } {
  const player = state.players[playerId];
  if (!player || player.onLoanFromClubId !== state.userClubId) {
    return { ok: false, state, message: 'Player is not loaned out from your club.' };
  }
  const playedPct =
    player.loanAvailableMinutes && player.loanAvailableMinutes > 0
      ? Math.round(((player.loanMinutesPlayed ?? 0) / player.loanAvailableMinutes) * 100)
      : 100;
  const reqPct = player.loanMinMinutesPct ?? 50;
  const matches = player.loanMatchesSinceJoined ?? 0;
  const currentMonth = Number((state.currentDate ?? '2026-09-01').slice(5, 7));
  const janReviewDue = currentMonth === 1 && matches >= 6;
  const matchThresholdMet = matches >= 10 || matches >= 7;

  if ((!matchThresholdMet && !janReviewDue) || playedPct >= reqPct) {
    return {
      ok: false,
      state,
      message: `Minimum minutes clause breach not yet triggered (${matches}/7–10 matches, ${playedPct}% vs ${reqPct}% req).`,
    };
  }

  const borrower = state.clubs[player.clubId];
  const owner = state.clubs[state.userClubId];
  const penaltyFee = 350_000;

  const nextClubs = { ...state.clubs };
  if (borrower) {
    nextClubs[borrower.id] = {
      ...borrower,
      finances: { ...borrower.finances, balance: borrower.finances.balance - penaltyFee },
      tactics: {
        ...borrower.tactics,
        slots: borrower.tactics.slots.map((s) => (s.playerId === player.id ? { ...s, playerId: null } : s)),
        benchPlayerIds: borrower.tactics.benchPlayerIds.filter((id) => id !== player.id),
      },
    };
  }
  nextClubs[owner.id] = {
    ...owner,
    finances: {
      ...owner.finances,
      balance: owner.finances.balance + penaltyFee,
      transferBudget: owner.finances.transferBudget + penaltyFee,
    },
    tactics: {
      ...owner.tactics,
      benchPlayerIds: [...owner.tactics.benchPlayerIds, player.id],
    },
  };

  return {
    ok: true,
    message: `Recalled ${player.firstName} ${player.lastName} free due to loan minutes breach (+€350K penalty compensation).`,
    state: {
      ...state,
      clubs: nextClubs,
      players: {
        ...state.players,
        [player.id]: {
          ...player,
          clubId: owner.id,
          onLoanFromClubId: undefined,
          loanMinMinutesPct: undefined,
          loanMatchesSinceJoined: undefined,
          loanMinutesPlayed: undefined,
          loanAvailableMinutes: undefined,
        },
      },
    },
  };
}

export function submitUserLoanOffer(
  state: CareerState,
  playerId: string,
  minMinutesPct: number,
  wageSplitPct: number,
  loanClause?: LoanBuyClause,
  targetSquad: 'FIRST_TEAM' | 'RESERVE_TEAM' = 'FIRST_TEAM'
): { accepted: boolean; message: string; state: CareerState } {
  const windowOpen = state.currentDate
    ? isTransferWindowOpenOnDate(state.currentDate)
    : isTransferWindowOpen(state.matchweek);
  if (!windowOpen) {
    return {
      accepted: false,
      message: 'Transfer window is closed (open Aug 1 – Sep 1 and Jan 1 – Feb 1).',
      state,
    };
  }

  const userMain = state.clubs[state.userClubId];
  const borrower =
    targetSquad === 'RESERVE_TEAM' && userMain.reserveClubId && state.clubs[userMain.reserveClubId]
      ? state.clubs[userMain.reserveClubId]
      : userMain;
  const effectiveTargetSquad: 'FIRST_TEAM' | 'RESERVE_TEAM' =
    borrower.id === userMain.id ? 'FIRST_TEAM' : 'RESERVE_TEAM';

  const player = state.players[playerId];
  if (!player) return { accepted: false, message: 'Player not found.', state };

  const owner = state.clubs[player.clubId];
  if (!owner) return { accepted: false, message: 'Owner club unavailable.', state };

  const res = evaluateLoanOffer(player, owner, borrower, minMinutesPct, wageSplitPct, loanClause);
  const sentRecord: TransferOffer = {
    id: `sent-loan-${state.currentDate}-${player.id}-${minMinutesPct}`,
    type: 'Loan',
    direction: 'OUTGOING',
    playerId: player.id,
    fromClubId: userMain.id,
    toClubId: owner.id,
    fee: loanClause && loanClause.type !== 'DRY_LOAN' ? loanClause.buyoutFee : 0,
    sellOnPct: 0,
    wageSplitPct,
    loanMinMinutesPct: minMinutesPct,
    loanClause,
    targetSquad: effectiveTargetSquad,
    status: res.accepted ? 'Accepted' : 'Rejected',
    createdMatchweek: state.matchweek,
    createdDate: state.currentDate,
    responseMessage: res.message,
  };

  if (!res.accepted) {
    return {
      accepted: false,
      message: res.message,
      state: {
        ...state,
        sentOffers: [sentRecord, ...(state.sentOffers ?? [])].slice(0, 40),
      },
    };
  }

  const nextBorrower: Club = {
    ...borrower,
    tactics: {
      ...borrower.tactics,
      benchPlayerIds: [...borrower.tactics.benchPlayerIds, player.id],
    },
  };
  const nextOwner: Club = {
    ...owner,
    tactics: {
      ...owner.tactics,
      slots: owner.tactics.slots.map((s) => (s.playerId === player.id ? { ...s, playerId: null } : s)),
      benchPlayerIds: owner.tactics.benchPlayerIds.filter((id) => id !== player.id),
    },
  };

  const loanedPlayer: Player = {
    ...player,
    clubId: borrower.id,
    onLoanFromClubId: owner.id,
    loanMinMinutesPct: minMinutesPct,
    loanMatchesSinceJoined: 0,
    loanMinutesPlayed: 0,
    loanAvailableMinutes: 0,
    loanClause: loanClause && loanClause.type !== 'DRY_LOAN' ? loanClause : undefined,
    u21Reserve: effectiveTargetSquad === 'RESERVE_TEAM' ? true : player.u21Reserve,
  };

  return {
    accepted: true,
    message: res.message,
    state: {
      ...state,
      clubs: { ...state.clubs, [borrower.id]: nextBorrower, [owner.id]: nextOwner },
      players: { ...state.players, [player.id]: loanedPlayer },
      sentOffers: [sentRecord, ...(state.sentOffers ?? [])].slice(0, 40),
      transferHistory: [
        {
          season: state.season,
          matchweek: state.matchweek,
          playerId: player.id,
          playerName: `${player.firstName} ${player.lastName}`,
          fromClubId: owner.id,
          toClubId: borrower.id,
          fee: 0,
          type: 'Loan',
        },
        ...state.transferHistory,
      ],
    },
  };
}

export function respondToIncomingOffer(
  state: CareerState,
  offerId: string,
  accept: boolean
): CareerState {
  const offer = state.incomingOffers.find((o) => o.id === offerId);
  if (!offer || offer.status !== 'Pending') return state;

  if (!accept) {
    return {
      ...state,
      incomingOffers: state.incomingOffers.map((o) =>
        o.id === offerId ? { ...o, status: 'Rejected' as const } : o
      ),
    };
  }

  const seller = state.clubs[state.userClubId];
  const buyer = state.clubs[offer.fromClubId];
  const player = state.players[offer.playerId];
  if (!player || !buyer) return state;

  if (offer.type === 'Loan') {
    const nextSeller: Club = {
      ...seller,
      tactics: {
        ...seller.tactics,
        slots: seller.tactics.slots.map((s) => (s.playerId === player.id ? { ...s, playerId: null } : s)),
        benchPlayerIds: seller.tactics.benchPlayerIds.filter((id) => id !== player.id),
      },
    };
    const nextBuyer: Club = {
      ...buyer,
      tactics: {
        ...buyer.tactics,
        benchPlayerIds: [...buyer.tactics.benchPlayerIds, player.id],
      },
    };
    const loanedOut: Player = {
      ...player,
      clubId: buyer.id,
      onLoanFromClubId: seller.id,
      loanMinMinutesPct: offer.loanMinMinutesPct ?? 60,
      loanMatchesSinceJoined: 0,
      loanMinutesPlayed: 0,
      loanAvailableMinutes: 0,
      loanClause: offer.loanClause,
    };
    return {
      ...state,
      clubs: { ...state.clubs, [seller.id]: nextSeller, [buyer.id]: nextBuyer },
      players: { ...state.players, [player.id]: loanedOut },
      incomingOffers: state.incomingOffers.map((o) =>
        o.id === offerId ? { ...o, status: 'Accepted' as const } : o
      ),
      transferHistory: [
        {
          season: state.season,
          matchweek: state.matchweek,
          playerId: player.id,
          playerName: `${player.firstName} ${player.lastName}`,
          fromClubId: seller.id,
          toClubId: buyer.id,
          fee: 0,
          type: 'Loan',
        },
        ...state.transferHistory,
      ],
    };
  }

  const nextSeller: Club = {
    ...seller,
    finances: {
      ...seller.finances,
      transferBudget: seller.finances.transferBudget + offer.fee,
      balance: seller.finances.balance + offer.fee,
      seasonTransferNet: seller.finances.seasonTransferNet + offer.fee,
    },
    tactics: {
      ...seller.tactics,
      slots: seller.tactics.slots.map((s) => (s.playerId === player.id ? { ...s, playerId: null } : s)),
      benchPlayerIds: seller.tactics.benchPlayerIds.filter((id) => id !== player.id),
    },
  };
  const nextBuyer: Club = {
    ...buyer,
    finances: {
      ...buyer.finances,
      transferBudget: Math.max(0, buyer.finances.transferBudget - offer.fee),
      balance: buyer.finances.balance - offer.fee,
    },
    tactics: {
      ...buyer.tactics,
      benchPlayerIds: [...buyer.tactics.benchPlayerIds, player.id],
    },
  };

  return {
    ...state,
    clubs: { ...state.clubs, [seller.id]: nextSeller, [buyer.id]: nextBuyer },
    players: { ...state.players, [player.id]: { ...player, clubId: buyer.id } },
    incomingOffers: state.incomingOffers.map((o) =>
      o.id === offerId ? { ...o, status: 'Accepted' as const } : o
    ),
    transferHistory: [
      {
        season: state.season,
        matchweek: state.matchweek,
        playerId: player.id,
        playerName: `${player.firstName} ${player.lastName}`,
        fromClubId: seller.id,
        toClubId: buyer.id,
        fee: offer.fee,
        type: 'Transfer',
      },
      ...state.transferHistory,
    ],
  };
}

/**
 * Interactive counter-negotiation for selling players when receiving an incoming offer.
 */
export function negotiateIncomingOffer(
  state: CareerState,
  offerId: string,
  counterFee: number,
  counterSellOnPct: number,
  counterLoanBack: boolean = false
): {
  status: 'Accepted' | 'Counter' | 'WalkedAway';
  message: string;
  offer?: TransferOffer;
  state: CareerState;
} {
  const offer = state.incomingOffers.find((o) => o.id === offerId);
  if (!offer || offer.status !== 'Pending') {
    return { status: 'WalkedAway', message: 'Offer is no longer active.', state };
  }
  const seller = state.clubs[state.userClubId];
  const buyer = state.clubs[offer.fromClubId];
  const player = state.players[offer.playerId];
  if (!buyer || !player) {
    return { status: 'WalkedAway', message: 'Buyer or player unavailable.', state };
  }

  const rng = createRng(state.seed + state.matchweek * 83 + counterFee);
  const res = evaluateIncomingCounterOffer({
    offer,
    player,
    sellerClub: seller,
    buyerClub: buyer,
    counterFee,
    counterSellOnPct,
    counterLoanBack,
    rngFloat: rng.nextFloat,
  });

  if (res.status === 'WalkedAway') {
    const updatedOffers = state.incomingOffers.map((o) =>
      o.id === offerId
        ? { ...o, status: 'WalkedAway' as const, responseMessage: res.message }
        : o
    );
    return {
      status: 'WalkedAway',
      message: res.message,
      offer: updatedOffers.find((o) => o.id === offerId),
      state: { ...state, incomingOffers: updatedOffers },
    };
  }

  if (res.status === 'Counter') {
    const nextFee = res.nextFee ?? offer.fee;
    const nextSellOn = res.nextSellOnPct ?? offer.sellOnPct;
    const updatedOffers = state.incomingOffers.map((o) =>
      o.id === offerId
        ? {
            ...o,
            fee: nextFee,
            sellOnPct: nextSellOn,
            loanClause:
              o.type === 'Loan' && o.loanClause
                ? { ...o.loanClause, buyoutFee: nextFee }
                : o.loanClause,
            negotiationRound: (o.negotiationRound ?? 1) + 1,
            responseMessage: res.message,
          }
        : o
    );
    return {
      status: 'Counter',
      message: res.message,
      offer: updatedOffers.find((o) => o.id === offerId),
      state: { ...state, incomingOffers: updatedOffers },
    };
  }

  // Buyer Accepted User's Demand!
  const finalFee = res.nextFee ?? counterFee;
  const finalSellOn = res.nextSellOnPct ?? counterSellOnPct;

  if (offer.type === 'Loan') {
    const updatedOffer: TransferOffer = {
      ...offer,
      fee: finalFee,
      loanClause: offer.loanClause ? { ...offer.loanClause, buyoutFee: finalFee } : undefined,
      responseMessage: res.message,
    };
    const nextState = respondToIncomingOffer(
      {
        ...state,
        incomingOffers: state.incomingOffers.map((o) => (o.id === offerId ? updatedOffer : o)),
      },
      offerId,
      true
    );
    return { status: 'Accepted', message: res.message, offer: updatedOffer, state: nextState };
  }

  const dealtState = executeTransferDeal({
    state,
    player,
    seller,
    buyer,
    totalFee: finalFee,
    upfrontCash: finalFee,
    installmentTotal: 0,
    installmentYears: 1,
    sellOnPct: finalSellOn,
    isMarquee: player.baselineOvr >= 82,
    loanBack: counterLoanBack,
  });

  const acceptedOffers = dealtState.incomingOffers.map((o) =>
    o.id === offerId
      ? {
          ...o,
          fee: finalFee,
          sellOnPct: finalSellOn,
          loanBack: counterLoanBack,
          status: 'Accepted' as const,
          responseMessage: res.message,
        }
      : o
  );

  return {
    status: 'Accepted',
    message: res.message,
    offer: acceptedOffers.find((o) => o.id === offerId),
    state: {
      ...dealtState,
      incomingOffers: acceptedOffers,
      inbox: [
        {
          id: `sold-${state.season}-${state.matchweek}-${player.id}`,
          matchweek: state.matchweek,
          date: state.currentDate,
          category: 'Transfer',
          title: `Sold ${player.firstName} ${player.lastName}`,
          body: `Negotiated sale to ${buyer.name} closed at €${(finalFee / 1_000_000).toFixed(2)}M${finalSellOn > 0 ? ` (+${finalSellOn}% sell-on)` : ''}${counterLoanBack ? ' with season loan-back' : ''}.`,
          read: false,
          playerId: player.id,
        },
        ...dealtState.inbox,
      ],
    },
  };
}

export function exerciseLoanBuyOption(
  state: CareerState,
  playerId: string
): { ok: boolean; state: CareerState; message: string } {
  const userClub = state.clubs[state.userClubId];
  const player = state.players[playerId];
  if (!player || !player.onLoanFromClubId || !player.loanClause) {
    return { ok: false, state, message: 'No active loan buy clause found on this player.' };
  }
  const inUserGroup =
    player.clubId === userClub.id || player.clubId === userClub.reserveClubId;
  if (!inUserGroup) {
    return { ok: false, state, message: 'Player is not currently loaned to your club.' };
  }
  if (player.loanClause.type === 'DRY_LOAN') {
    return { ok: false, state, message: 'This is a dry loan with no buy option.' };
  }
  const progress = evaluateLoanClauseProgress({
    player,
    clause: player.loanClause,
    borrowerClubId: player.clubId,
    leagues: state.leagues,
    cups: state.cups,
    players: state.players,
  });
  if (!progress.triggered) {
    return {
      ok: false,
      state,
      message: `Buy option conditions not yet met (${progress.summaryText}).`,
    };
  }
  const fee = player.loanClause.buyoutFee;
  if (userClub.finances.transferBudget < fee) {
    return {
      ok: false,
      state,
      message: `Insufficient transfer budget (need €${(fee / 1_000_000).toFixed(2)}M).`,
    };
  }
  const owner = state.clubs[player.onLoanFromClubId];
  const nextClubs = {
    ...state.clubs,
    [userClub.id]: {
      ...userClub,
      finances: {
        ...userClub.finances,
        transferBudget: userClub.finances.transferBudget - fee,
        balance: userClub.finances.balance - fee,
        seasonTransferNet: userClub.finances.seasonTransferNet - fee,
      },
    },
  };
  if (owner) {
    nextClubs[owner.id] = {
      ...owner,
      finances: {
        ...owner.finances,
        transferBudget: owner.finances.transferBudget + Math.round(fee * 0.85),
        balance: owner.finances.balance + fee,
        seasonTransferNet: owner.finances.seasonTransferNet + fee,
      },
    };
  }

  return {
    ok: true,
    message: `Exercised €${(fee / 1_000_000).toFixed(2)}M buy option to sign ${player.firstName} ${player.lastName} permanently!`,
    state: {
      ...state,
      clubs: nextClubs,
      players: {
        ...state.players,
        [player.id]: {
          ...player,
          onLoanFromClubId: undefined,
          loanToClubId: undefined,
          loanMinMinutesPct: undefined,
          loanMatchesSinceJoined: undefined,
          loanMinutesPlayed: undefined,
          loanAvailableMinutes: undefined,
          loanClause: undefined,
          contractYearsLeft: 4,
          bookValue: fee,
          annualAmortization: calculateAnnualAmortization(fee, 4),
        },
      },
      transferHistory: [
        {
          season: state.season,
          matchweek: state.matchweek,
          playerId: player.id,
          playerName: `${player.firstName} ${player.lastName}`,
          fromClubId: owner?.id ?? 'unknown',
          toClubId: player.clubId,
          fee,
          type: 'Transfer',
        },
        ...state.transferHistory,
      ],
      inbox: [
        {
          id: `opt-buy-${state.currentDate}-${player.id}`,
          matchweek: state.matchweek,
          date: state.currentDate,
          category: 'Transfer',
          title: `Permanent Signing: ${player.firstName} ${player.lastName}`,
          body: `Triggered €${(fee / 1_000_000).toFixed(2)}M loan buyout option from ${owner?.name ?? 'parent club'}.`,
          read: false,
          playerId: player.id,
        },
        ...state.inbox,
      ],
    },
  };
}

export function acceptJobOffer(state: CareerState, jobOfferId: string): CareerState {
  const offer = state.jobOffers.find((j) => j.id === jobOfferId);
  if (!offer) return state;
  const newClub = state.clubs[offer.clubId];
  if (!newClub) return state;

  return {
    ...state,
    userClubId: newClub.id,
    clubs: {
      ...state.clubs,
      [newClub.id]: {
        ...newClub,
        manager: { ...newClub.manager, name: state.managerName },
        finances: {
          ...newClub.finances,
          transferBudget: newClub.finances.transferBudget + offer.transferBudgetBoost,
        },
      },
    },
    jobOffers: state.jobOffers.map((j) =>
      j.id === jobOfferId ? { ...j, accepted: true } : j
    ),
    inbox: [
      {
        id: `joined-${state.matchweek}-${newClub.id}`,
        matchweek: state.matchweek,
        category: 'Board',
        title: `Appointed Manager of ${newClub.name}`,
        body: `Welcome to ${newClub.stadiumName}! Your transfer budget received a €${(offer.transferBudgetBoost / 1_000_000).toFixed(1)}M board boost.`,
        read: false,
      },
      ...state.inbox,
    ],
  };
}

export function toggleShortlist(state: CareerState, playerId: string): CareerState {
  const exists = state.shortlistPlayerIds.includes(playerId);
  return {
    ...state,
    shortlistPlayerIds: exists
      ? state.shortlistPlayerIds.filter((id) => id !== playerId)
      : [...state.shortlistPlayerIds, playerId],
  };
}

export function markInboxRead(state: CareerState, messageId: string): CareerState {
  return {
    ...state,
    inbox: state.inbox.map((m) => (m.id === messageId ? { ...m, read: true } : m)),
  };
}

export function updateYouthScoutAssignment(
  state: CareerState,
  scoutId: string,
  patch: Partial<Pick<YouthScout, 'assignedCountry' | 'targetPositions' | 'targetRoles' | 'active'>>
): CareerState {
  if (!state.youthAcademy) return state;
  return {
    ...state,
    youthAcademy: {
      ...state.youthAcademy,
      scouts: state.youthAcademy.scouts.map((s) =>
        s.id === scoutId
          ? {
              ...s,
              ...patch,
              targetPositions: patch.targetPositions ? patch.targetPositions.slice(0, 4) : s.targetPositions,
              targetRoles: patch.targetRoles ? patch.targetRoles.slice(0, 3) : s.targetRoles,
            }
          : s
      ),
    },
  };
}

export function promoteYouthProspect(state: CareerState, prospectId: string): CareerState {
  if (!state.youthAcademy) return state;
  const prospect = state.youthAcademy.prospects.find((p) => p.id === prospectId);
  if (!prospect) return state;
  if (prospect.player.age < 16) {
    return {
      ...state,
      inbox: [
        {
          id: `promote-age-block-${state.currentDate}-${prospect.id}`,
          matchweek: state.matchweek,
          date: state.currentDate,
          category: 'System',
          title: `Promotion Blocked: ${prospect.player.firstName} ${prospect.player.lastName}`,
          body: `${prospect.player.firstName} ${prospect.player.lastName} (${prospect.player.age}y) must reach age 16 before first-team promotion.`,
          read: false,
        },
        ...state.inbox,
      ],
    };
  }

  const userClub = state.clubs[state.userClubId];
  const reserveClub =
    userClub.reserveClubId && state.clubs[userClub.reserveClubId]
      ? state.clubs[userClub.reserveClubId]
      : undefined;
  const targetClub = reserveClub ?? userClub;

  const promotedPlayer: Player = {
    ...prospect.player,
    clubId: targetClub.id,
    u21Reserve: Boolean(reserveClub) || prospect.player.u21Reserve,
    contractYearsLeft: 4,
    wageWeekly: Math.max(1_800, Math.round((Math.pow(1.1, prospect.player.baselineOvr - 45) * 400) / 100) * 100),
    squadRolePromised: 'Prospect',
    workload: prospect.player.workload ?? createInitialPlayerWorkload(prospect.player),
    trainingFocus:
      prospect.player.trainingFocus ?? createInitialPlayerTrainingFocus(prospect.player),
  };

  const targetUpdatedTactics = reserveClub
    ? autoPickBestLineup(
        [...Object.values(state.players).filter((p) => p.clubId === targetClub.id), promotedPlayer],
        targetClub.tactics
      )
    : {
        ...targetClub.tactics,
        benchPlayerIds: [...targetClub.tactics.benchPlayerIds, promotedPlayer.id],
      };

  return {
    ...state,
    clubs: {
      ...state.clubs,
      [targetClub.id]: {
        ...targetClub,
        tactics: targetUpdatedTactics,
      },
    },
    players: {
      ...state.players,
      [promotedPlayer.id]: promotedPlayer,
    },
    youthAcademy: {
      ...state.youthAcademy,
      prospects: state.youthAcademy.prospects.filter((p) => p.id !== prospectId),
    },
    inbox: [
      {
        id: `promote-${state.season}-${promotedPlayer.id}`,
        matchweek: state.matchweek,
        date: state.currentDate,
        category: 'System',
        title: `Academy Promotion: ${promotedPlayer.firstName} ${promotedPlayer.lastName}`,
        body: reserveClub
          ? `Promoted ${promotedPlayer.age}-year-old ${promotedPlayer.primaryPosition} (${promotedPlayer.baselineOvr} OVR / ${promotedPlayer.potential} POT) to ${reserveClub.name}. Promote him from B / U23 when ready for the First Team.`
          : `Promoted ${promotedPlayer.age}-year-old ${promotedPlayer.primaryPosition} (${promotedPlayer.baselineOvr} OVR / ${promotedPlayer.potential} POT) to the first team.`,
        read: false,
        playerId: promotedPlayer.id,
      },
      ...state.inbox,
    ],
  };
}

export function hireYouthScout(
  state: CareerState,
  candidateId: string
): { ok: boolean; state: CareerState; message: string } {
  if (!state.youthAcademy) return { ok: false, state, message: 'No Youth Academy found.' };
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues.find((l) => l.id === userClub.leagueId);
  const upgraded = ensureYouthAcademyUpgraded(
    state.youthAcademy,
    userClub,
    state.currentDate,
    createRng(state.seed + 19).nextFloat,
    userLeague?.country ?? 'Italy'
  );
  if (upgraded.scouts.length >= 3) {
    return { ok: false, state, message: 'Maximum 3 Youth Scouts reached. Release one first.' };
  }
  const cand = (upgraded.scoutMarket ?? []).find((c) => c.id === candidateId);
  if (!cand) return { ok: false, state, message: 'Scout candidate no longer available.' };

  const clubRep10k = Math.round(userClub.prestige * 100);
  if (clubRep10k < cand.minClubRep10k) {
    return {
      ok: false,
      state,
      message: `Club reputation too low (${clubRep10k}/${cand.minClubRep10k} required for ★${cand.experience} scout).`,
    };
  }
  if (userClub.finances.balance < cand.hireCost) {
    return {
      ok: false,
      state,
      message: `Insufficient club balance (need €${(cand.hireCost / 1_000_000).toFixed(2)}M).`,
    };
  }

  const assignedCountry = userLeague?.country ?? 'Italy';
  const newScout: YouthScout = {
    id: cand.id,
    name: cand.name,
    experience: cand.experience,
    judgement: cand.judgement,
    assignedCountry,
    targetPositions: ['CB', 'CM', 'ST'],
    targetRoles: ['Ball-Playing Defender', 'Box-to-Box', 'Advanced Forward'],
    active: true,
    hireCost: cand.hireCost,
    weeklyWage: cand.weeklyWage,
    durationMonths: 9,
    monthlyOperatingCost: getScoutMonthlyOperatingCost(
      cand.experience,
      assignedCountry,
      userLeague?.country
    ),
  };

  return {
    ok: true,
    message: `Hired ${cand.name} (★${cand.experience}/★${cand.judgement}) for €${(cand.hireCost / 1_000_000).toFixed(2)}M.`,
    state: {
      ...state,
      clubs: {
        ...state.clubs,
        [userClub.id]: {
          ...userClub,
          finances: {
            ...userClub.finances,
            balance: userClub.finances.balance - cand.hireCost,
          },
        },
      },
      youthAcademy: {
        ...upgraded,
        scouts: [...upgraded.scouts, newScout],
        scoutMarket: (upgraded.scoutMarket ?? []).filter((c) => c.id !== candidateId),
      },
    },
  };
}

export function fireYouthScout(state: CareerState, scoutId: string): CareerState {
  if (!state.youthAcademy) return state;
  return {
    ...state,
    youthAcademy: {
      ...state.youthAcademy,
      scouts: state.youthAcademy.scouts.filter((s) => s.id !== scoutId),
    },
  };
}

export function playYouthRushTournament(
  state: CareerState
): { ok: boolean; state: CareerState; message: string } {
  if (!state.youthAcademy) return { ok: false, state, message: 'No Youth Academy active.' };
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues.find((l) => l.id === userClub.leagueId);
  const upgraded = ensureYouthAcademyUpgraded(
    state.youthAcademy,
    userClub,
    state.currentDate,
    createRng(state.seed + 55).nextFloat,
    userLeague?.country ?? 'Italy'
  );
  const rng = createRng(state.seed + state.season * 313 + state.currentDate.length * 17);
  const res = simulateBiMonthlyRushTournament(
    upgraded,
    userClub,
    state.currentDate,
    rng.nextFloat
  );
  if (!res.ok) return { ok: false, state, message: res.message };

  return {
    ok: true,
    message: res.message,
    state: {
      ...state,
      youthAcademy: res.academy,
      inbox: [
        {
          id: `rush-mail-${state.currentDate}`,
          matchweek: state.matchweek,
          date: state.currentDate,
          category: 'System',
          title: `Youth Rush 5v5: ${res.result?.stageReached}`,
          body: res.message,
          read: false,
        },
        ...state.inbox,
      ],
    },
  };
}

export function loanOutUserPlayer(
  state: CareerState,
  playerId: string,
  destinationClubId: string,
  minMinutesPct = 60,
  loanClause?: LoanBuyClause
): { ok: boolean; state: CareerState; message: string } {
  const windowOpen = state.currentDate
    ? isTransferWindowOpenOnDate(state.currentDate)
    : isTransferWindowOpen(state.matchweek);
  if (!windowOpen) {
    return {
      ok: false,
      state,
      message: 'Transfer window is closed (open Aug 1 – Sep 1 and Jan 1 – Feb 1).',
    };
  }
  const player = state.players[playerId];
  if (!player || player.clubId !== state.userClubId || player.onLoanFromClubId) {
    return { ok: false, state, message: 'Player is not eligible for an outgoing loan.' };
  }
  const dest = state.clubs[destinationClubId];
  const owner = state.clubs[state.userClubId];
  if (!dest || dest.id === owner.id) {
    return { ok: false, state, message: 'Invalid destination club.' };
  }
  const destLeague = state.leagues.find((l) => l.id === dest.leagueId);
  const fit = evaluateOutgoingLoanFit(player, dest, destLeague);

  const nextOwner: Club = {
    ...owner,
    tactics: {
      ...owner.tactics,
      slots: owner.tactics.slots.map((s) => (s.playerId === player.id ? { ...s, playerId: null } : s)),
      benchPlayerIds: owner.tactics.benchPlayerIds.filter((id) => id !== player.id),
    },
  };
  const nextDest: Club = {
    ...dest,
    tactics: {
      ...dest.tactics,
      benchPlayerIds: [...dest.tactics.benchPlayerIds, player.id],
    },
  };
  const loanedOut: Player = {
    ...player,
    clubId: dest.id,
    onLoanFromClubId: owner.id,
    loanMinMinutesPct: clamp(minMinutesPct, 40, 85),
    loanMatchesSinceJoined: 0,
    loanMinutesPlayed: 0,
    loanAvailableMinutes: 0,
    loanClause: loanClause && loanClause.type !== 'DRY_LOAN' ? loanClause : undefined,
  };

  const clauseNote =
    loanClause && loanClause.type !== 'DRY_LOAN'
      ? ` • ${loanClause.type === 'OBLIGATION_TO_BUY' ? 'Obligation' : 'Option'} €${(loanClause.buyoutFee / 1_000_000).toFixed(2)}M`
      : '';

  return {
    ok: true,
    message: `Loaned ${player.firstName} ${player.lastName} to ${dest.name} (${loanedOut.loanMinMinutesPct}% min clause • Fit ${fit.fitScore}%${clauseNote}).`,
    state: {
      ...state,
      clubs: { ...state.clubs, [owner.id]: nextOwner, [dest.id]: nextDest },
      players: { ...state.players, [player.id]: loanedOut },
      transferHistory: [
        {
          season: state.season,
          matchweek: state.matchweek,
          playerId: player.id,
          playerName: `${player.firstName} ${player.lastName}`,
          fromClubId: owner.id,
          toClubId: dest.id,
          fee: 0,
          type: 'Loan',
        },
        ...state.transferHistory,
      ],
    },
  };
}

export function updateClubTrainingConfig(
  state: CareerState,
  patch: Partial<ClubTrainingConfig>
): CareerState {
  const club = state.clubs[state.userClubId];
  const prev = club.trainingConfig ?? createDefaultClubTrainingConfig();
  return {
    ...state,
    clubs: {
      ...state.clubs,
      [club.id]: {
        ...club,
        trainingConfig: {
          ...prev,
          ...patch,
          autoIntensityMatrix: {
            ...prev.autoIntensityMatrix,
            ...(patch.autoIntensityMatrix ?? {}),
          },
        },
      },
    },
  };
}

export function updatePlayerTrainingFocus(
  state: CareerState,
  playerId: string,
  patch: Partial<PlayerTrainingFocus>
): CareerState {
  const player = state.players[playerId];
  if (!player || player.clubId !== state.userClubId) return state;
  const prev = player.trainingFocus ?? createInitialPlayerTrainingFocus(player);
  return {
    ...state,
    players: {
      ...state.players,
      [playerId]: {
        ...player,
        trainingFocus: {
          ...prev,
          ...patch,
        },
      },
    },
  };
}

export function togglePlayerU21Reserve(state: CareerState, playerId: string): CareerState {
  const player = state.players[playerId];
  if (!player || player.clubId !== state.userClubId || player.age > 21) return state;
  return {
    ...state,
    players: {
      ...state.players,
      [playerId]: {
        ...player,
        u21Reserve: !player.u21Reserve,
      },
    },
  };
}

export function releaseYouthProspect(state: CareerState, prospectId: string): CareerState {
  if (!state.youthAcademy) return state;
  return {
    ...state,
    youthAcademy: {
      ...state.youthAcademy,
      prospects: state.youthAcademy.prospects.filter((p) => p.id !== prospectId),
    },
  };
}

/**
 * Schedules a single pre-season friendly strictly >= 14 days before league kickoff
 * and without overlapping domestic cup ties, European qualifiers, or other fixtures.
 */
export function arrangePreSeasonFriendly(
  state: CareerState,
  opponentClubId: string,
  targetDate: string
): { state: CareerState; ok: boolean; message: string } {
  const pre = state.preSeason;
  if (!pre) {
    return { state, ok: false, message: 'Pre-season schedule is unavailable.' };
  }
  const userClub = state.clubs[state.userClubId];
  const opponent = state.clubs[opponentClubId];
  if (!opponent || opponent.id === userClub.id) {
    return { state, ok: false, message: 'Select a valid opposing club.' };
  }

  const occupied = getClubOccupiedDates(state.fixtures, state.cups, userClub.id);
  const check = validatePreSeasonDate(targetDate, state.currentDate, pre.firstLeagueDate, occupied);
  if (!check.valid) {
    return { state, ok: false, message: check.reason ?? 'Date is unavailable.' };
  }

  const fee = calculateFriendlyRevenue(userClub, opponent);
  const refIds = Object.keys(state.referees);
  const friendlyFixture: Fixture = {
    id: `fr-s${state.season}-${targetDate}-${opponent.id}`,
    competitionType: 'Friendly',
    competitionId: 'preseason-friendly',
    matchweek: 1,
    scheduledDate: targetDate,
    roundName: 'Pre-Season Friendly',
    appearanceFee: fee,
    homeClubId: userClub.id,
    awayClubId: opponent.id,
    weather: 'Clear',
    refereeId: refIds[0] ?? 'ref-1',
    played: false,
  };

  return {
    state: {
      ...state,
      fixtures: [...state.fixtures, friendlyFixture],
      preSeason: {
        ...pre,
        friendliesScheduled: pre.friendliesScheduled + 1,
      },
      inbox: [
        {
          id: `fr-book-${targetDate}-${opponent.id}`,
          matchweek: state.matchweek,
          date: state.currentDate,
          category: 'Board' as const,
          title: `Friendly Arranged vs ${opponent.name}`,
          body: `Scheduled for ${formatShortCalendarDate(targetDate)} with guaranteed €${(fee / 1_000_000).toFixed(2)}M match fee.`,
          read: false,
        },
        ...state.inbox,
      ].slice(0, 60),
    },
    ok: true,
    message: `Friendly vs ${opponent.shortName} scheduled on ${formatShortCalendarDate(targetDate)} (€${(fee / 1_000_000).toFixed(2)}M fee).`,
  };
}

/**
 * Enters the user's club into one of the generated 4-team pre-season revenue tournaments,
 * scheduling its Semi-Final on `matchDates[0]` (guaranteed non-overlapping and >= 14 days before league kickoff).
 */
export function joinPreSeasonTournament(
  state: CareerState,
  tournamentId: string
): { state: CareerState; ok: boolean; message: string } {
  const pre = state.preSeason;
  if (!pre) {
    return { state, ok: false, message: 'Pre-season schedule is unavailable.' };
  }
  const tourn = pre.tournaments.find((t) => t.id === tournamentId);
  if (!tourn) {
    return { state, ok: false, message: 'Tournament not found.' };
  }

  const check = getTournamentJoinCheck(state, tourn);
  if (!check.valid) {
    return { state, ok: false, message: check.reason ?? 'Tournament dates conflict.' };
  }
  if (tourn.opponentClubIds.length < 3) {
    return { state, ok: false, message: 'Insufficient invited teams for bracket.' };
  }

  const refIds = Object.keys(state.referees);
  const [opp1, opp2, opp3] = tourn.opponentClubIds;
  const userSemiId = `${tourn.id}-r1-user`;
  const otherSemiId = `${tourn.id}-r1-ai`;

  const semiUser: Fixture = {
    id: userSemiId,
    competitionType: 'PreSeasonTournament',
    competitionId: tourn.id,
    preSeasonTournamentId: tourn.id,
    matchweek: 1,
    scheduledDate: tourn.matchDates[0],
    roundName: `${tourn.name} — Semi-Final`,
    appearanceFee: tourn.appearanceFee,
    homeClubId: state.userClubId,
    awayClubId: opp1,
    weather: 'Clear',
    refereeId: refIds[0] ?? 'ref-1',
    played: false,
  };

  const semiOther: Fixture = {
    id: otherSemiId,
    competitionType: 'PreSeasonTournament',
    competitionId: tourn.id,
    preSeasonTournamentId: tourn.id,
    matchweek: 1,
    scheduledDate: tourn.matchDates[0],
    roundName: `${tourn.name} — Semi-Final`,
    homeClubId: opp2,
    awayClubId: opp3,
    weather: 'Clear',
    refereeId: refIds[1] ?? refIds[0] ?? 'ref-1',
    played: false,
  };

  return {
    state: {
      ...state,
      fixtures: [...state.fixtures, semiUser, semiOther],
      preSeason: {
        ...pre,
        joinedTournamentId: tourn.id,
        tournaments: pre.tournaments.map((t) =>
          t.id === tourn.id
            ? {
                ...t,
                joined: true,
                semiFinalPairings: {
                  userMatchId: userSemiId,
                  otherHomeClubId: opp2,
                  otherAwayClubId: opp3,
                },
              }
            : t
        ),
      },
      inbox: [
        {
          id: `pst-join-${tourn.id}`,
          matchweek: state.matchweek,
          date: state.currentDate,
          category: 'Board' as const,
          title: `Joined ${tourn.name}`,
          body: `Semi-final vs ${state.clubs[opp1]?.name ?? opp1} on ${formatShortCalendarDate(tourn.matchDates[0])}; Final / 3rd Place on ${formatShortCalendarDate(tourn.matchDates[1])}. Appearance fee: €${(tourn.appearanceFee / 1_000_000).toFixed(2)}M; Champion bonus: €${(tourn.winnerBonus / 1_000_000).toFixed(2)}M.`,
          read: false,
        },
        ...state.inbox,
      ].slice(0, 60),
    },
    ok: true,
    message: `Entered ${tourn.name} (€${(tourn.appearanceFee / 1_000_000).toFixed(2)}M appearance fee).`,
  };
}

/**
 * Founds a B / U23 Second Team for €22.00M (Top 5 European countries only)
 * and registers it into the lowest division of that nation.
 */
export function createUserReserveTeam(
  state: CareerState
): { ok: boolean; state: CareerState; message: string } {
  const userClub = state.clubs[state.userClubId];
  const check = canCreateReserveTeam(userClub, state.leagues);
  if (!check.eligible || !check.targetLeague) {
    return {
      ok: false,
      state,
      message: check.reason ?? 'Club is not eligible to create a B / U23 Second Team.',
    };
  }

  const targetLeague = check.targetLeague;
  const { reserveClub, players: resPlayers } = generateReserveClubAndSquad(
    userClub,
    targetLeague,
    state.season,
    state.seed
  );

  const nextBalance = userClub.finances.balance - RESERVE_TEAM_CREATION_COST;
  const nextTransferBudget = Math.max(
    250_000,
    Math.min(userClub.finances.transferBudget, Math.round(nextBalance * 0.65))
  );

  const nextClubs: Record<string, Club> = {
    ...state.clubs,
    [userClub.id]: {
      ...userClub,
      reserveClubId: reserveClub.id,
      multiClubGroupId: userClub.multiClubGroupId ?? userClub.id,
      finances: {
        ...userClub.finances,
        balance: nextBalance,
        transferBudget: nextTransferBudget,
      },
    },
    [reserveClub.id]: reserveClub,
  };

  const nextPlayers: Record<string, Player> = { ...state.players };
  for (const p of resPlayers) {
    nextPlayers[p.id] = p;
  }

  const nextLeagues = state.leagues.map((l) =>
    l.id === targetLeague.id
      ? {
          ...l,
          standings: [
            ...l.standings,
            {
              clubId: reserveClub.id,
              played: 0,
              won: 0,
              drawn: 0,
              lost: 0,
              goalsFor: 0,
              goalsAgainst: 0,
              points: 0,
              form: [],
            },
          ],
        }
      : l
  );

  // Schedule upcoming Tier 3 fixtures for the new B-team on open matchdays this season
  const futureMatchDates = Array.from(
    new Set(
      state.fixtures
        .filter(
          (f) =>
            f.competitionId === targetLeague.id &&
            !f.played &&
            f.scheduledDate > state.currentDate
        )
        .map((f) => f.scheduledDate)
    )
  ).sort();
  const oppPool = targetLeague.standings.map((r) => r.clubId);
  const refIds = Object.keys(state.referees);
  const newResFixtures: Fixture[] = [];
  for (let i = 0; i < Math.min(futureMatchDates.length, oppPool.length * 2); i++) {
    const oppId = oppPool[i % oppPool.length];
    if (!oppId || oppId === reserveClub.id) continue;
    const isHome = i % 2 === 0;
    newResFixtures.push({
      id: `res-fix-${reserveClub.id}-${i}`,
      competitionType: 'League',
      competitionId: targetLeague.id,
      matchweek: Math.max(state.matchweek, i + 1),
      scheduledDate: futureMatchDates[i],
      homeClubId: isHome ? reserveClub.id : oppId,
      awayClubId: isHome ? oppId : reserveClub.id,
      weather: 'Clear',
      refereeId: refIds[i % Math.max(1, refIds.length)] ?? 'ref-1',
      played: false,
    });
  }

  return {
    ok: true,
    message: `Founded ${reserveClub.name} (€22.00M) and entered ${targetLeague.name} with an 18-man U23 squad!`,
    state: {
      ...state,
      clubs: nextClubs,
      players: nextPlayers,
      leagues: nextLeagues,
      fixtures: [...state.fixtures, ...newResFixtures],
      inbox: [
        {
          id: `bteam-${state.season}-${reserveClub.id}`,
          matchweek: state.matchweek,
          date: state.currentDate,
          category: 'Board' as const,
          title: `Second Team Founded: ${reserveClub.name}`,
          body: `Invested €22.00M to establish ${reserveClub.name} in ${targetLeague.name}. Academy graduates now route here first and you can sign players directly for the U23 squad.`,
          read: false,
        },
        ...state.inbox,
      ].slice(0, 60),
    },
  };
}

export function promoteReservePlayerToFirstTeam(
  state: CareerState,
  playerId: string
): { ok: boolean; state: CareerState; message: string } {
  const userClub = state.clubs[state.userClubId];
  const reserveId = userClub.reserveClubId;
  if (!reserveId || !state.clubs[reserveId]) {
    return { ok: false, state, message: 'No linked B / U23 team found.' };
  }
  const reserveClub = state.clubs[reserveId];
  const player = state.players[playerId];
  if (!player || player.clubId !== reserveId) {
    return { ok: false, state, message: 'Player is not in your B / U23 squad.' };
  }

  const nextReservePlayers = Object.values(state.players).filter(
    (p) => p.clubId === reserveId && p.id !== playerId
  );
  const nextReserveTactics = autoPickBestLineup(nextReservePlayers, {
    ...reserveClub.tactics,
    slots: reserveClub.tactics.slots.map((s) =>
      s.playerId === playerId ? { ...s, playerId: null } : s
    ),
    benchPlayerIds: reserveClub.tactics.benchPlayerIds.filter((id) => id !== playerId),
  });

  const nextUserTactics: TeamTactics = {
    ...userClub.tactics,
    benchPlayerIds: userClub.tactics.benchPlayerIds.includes(playerId)
      ? userClub.tactics.benchPlayerIds
      : [...userClub.tactics.benchPlayerIds, playerId],
  };

  const nextUserPlayers = [
    ...Object.values(state.players).filter((p) => p.clubId === userClub.id),
    { ...player, clubId: userClub.id },
  ];
  const syncedSchemes = ensureClubSchemes(
    { ...userClub, tactics: nextUserTactics },
    nextUserPlayers
  );

  return {
    ok: true,
    message: `Promoted ${player.firstName} ${player.lastName} from ${reserveClub.name} to First Team.`,
    state: {
      ...state,
      clubs: {
        ...state.clubs,
        [userClub.id]: {
          ...userClub,
          tactics: nextUserTactics,
          savedSchemes: syncedSchemes.schemes,
          activeSchemeId: syncedSchemes.activeSchemeId,
        },
        [reserveClub.id]: {
          ...reserveClub,
          tactics: nextReserveTactics,
        },
      },
      players: {
        ...state.players,
        [playerId]: {
          ...player,
          clubId: userClub.id,
          workload: player.workload ?? createInitialPlayerWorkload(player),
          trainingFocus: player.trainingFocus ?? createInitialPlayerTrainingFocus(player),
        },
      },
    },
  };
}

export function demoteFirstTeamPlayerToReserve(
  state: CareerState,
  playerId: string
): { ok: boolean; state: CareerState; message: string } {
  const userClub = state.clubs[state.userClubId];
  const reserveId = userClub.reserveClubId;
  if (!reserveId || !state.clubs[reserveId]) {
    return { ok: false, state, message: 'No linked B / U23 team found.' };
  }
  const reserveClub = state.clubs[reserveId];
  const player = state.players[playerId];
  if (!player || player.clubId !== userClub.id || player.onLoanFromClubId) {
    return { ok: false, state, message: 'Player cannot be sent to B / U23.' };
  }
  const firstTeamCount = Object.values(state.players).filter(
    (p) => p.clubId === userClub.id
  ).length;
  if (firstTeamCount <= 14) {
    return { ok: false, state, message: 'Must retain at least 14 players in the First Team.' };
  }

  const nextUserPlayers = Object.values(state.players).filter(
    (p) => p.clubId === userClub.id && p.id !== playerId
  );
  const nextUserTactics = sanitizeTacticsForSquad(
    {
      ...userClub.tactics,
      slots: userClub.tactics.slots.map((s) =>
        s.playerId === playerId ? { ...s, playerId: null } : s
      ),
      benchPlayerIds: userClub.tactics.benchPlayerIds.filter((id) => id !== playerId),
    },
    nextUserPlayers
  );

  const nextReservePlayers = [
    ...Object.values(state.players).filter((p) => p.clubId === reserveId),
    { ...player, clubId: reserveId },
  ];
  const nextReserveTactics = autoPickBestLineup(nextReservePlayers, reserveClub.tactics);
  const syncedSchemes = ensureClubSchemes(
    { ...userClub, tactics: nextUserTactics },
    nextUserPlayers
  );

  return {
    ok: true,
    message: `Assigned ${player.firstName} ${player.lastName} to ${reserveClub.name}.`,
    state: {
      ...state,
      clubs: {
        ...state.clubs,
        [userClub.id]: {
          ...userClub,
          tactics: nextUserTactics,
          savedSchemes: syncedSchemes.schemes,
          activeSchemeId: syncedSchemes.activeSchemeId,
        },
        [reserveClub.id]: {
          ...reserveClub,
          tactics: nextReserveTactics,
        },
      },
      players: {
        ...state.players,
        [playerId]: { ...player, clubId: reserveId, u21Reserve: true },
      },
    },
  };
}

export function signSponsorContract(
  state: CareerState,
  contract: SponsorContract
): { ok: boolean; state: CareerState; message: string } {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues.find((l) => l.id === userClub.leagueId);
  const existing =
    userClub.sponsors ??
    generateInitialSponsors(
      userClub,
      userLeague?.prestige ?? 75,
      createRng(state.seed + 19).nextFloat
    );
  const updatedSponsors = existing.some((s) => s.slot === contract.slot)
    ? existing.map((s) => (s.slot === contract.slot ? contract : s))
    : [...existing, contract];
  const nextWeeklySponsor = computeWeeklySponsorIncomeFromContracts(
    updatedSponsors,
    userLeague?.country
  );

  return {
    ok: true,
    message: `Signed ${contract.brandName} (${contract.durationSeasons}y • €${(contract.annualValue / 1_000_000).toFixed(2)}M/yr + €${(contract.signingBonus / 1_000_000).toFixed(2)}M bonus).`,
    state: {
      ...state,
      clubs: {
        ...state.clubs,
        [userClub.id]: {
          ...userClub,
          sponsors: updatedSponsors,
          finances: {
            ...userClub.finances,
            balance: userClub.finances.balance + contract.signingBonus,
            weeklySponsorIncome: nextWeeklySponsor,
            seasonSponsorTotal: userClub.finances.seasonSponsorTotal + contract.signingBonus,
          },
        },
      },
      inbox: [
        {
          id: `sp-sign-${state.currentDate}-${contract.slot}`,
          matchweek: state.matchweek,
          date: state.currentDate,
          category: 'Board' as const,
          title: `Sponsor Deal Signed: ${contract.brandName}`,
          body: `Agreed a ${contract.durationSeasons}-year partnership worth €${(contract.annualValue / 1_000_000).toFixed(2)}M/year plus €${(contract.signingBonus / 1_000_000).toFixed(2)}M signing bonus.`,
          read: false,
        },
        ...state.inbox,
      ].slice(0, 60),
    },
  };
}

/**
 * Schedules a friendly on ANY free future date during the season
 * for First Team, B / U23 Team, or Youth Team.
 */
export function scheduleFriendlyMatch(
  state: CareerState,
  opponentClubId: string,
  targetDate: string,
  squadType: FriendlySquadType = 'FIRST_TEAM'
): { ok: boolean; state: CareerState; message: string } {
  const userClub = state.clubs[state.userClubId];
  const opponent = state.clubs[opponentClubId];
  if (!opponent || opponent.id === userClub.id || opponent.id === userClub.reserveClubId) {
    return { ok: false, state, message: 'Select a valid opposing club.' };
  }
  if (squadType === 'RESERVE_TEAM' && !userClub.reserveClubId) {
    return { ok: false, state, message: 'Your club does not have a B / U23 team yet.' };
  }

  const occupied =
    squadType === 'FIRST_TEAM'
      ? getClubOccupiedDates(state.fixtures, state.cups, userClub.id)
      : squadType === 'RESERVE_TEAM' && userClub.reserveClubId
        ? getClubOccupiedDates(state.fixtures, state.cups, userClub.reserveClubId)
        : state.fixtures
            .filter(
              (f) =>
                f.friendlySquad === 'YOUTH_TEAM' &&
                (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
            )
            .map((f) => f.scheduledDate);

  const check = validateYearRoundFriendlyDate(
    targetDate,
    state.currentDate,
    getSeasonEndDate(state.season, getSeasonStartYear(state.databaseSeason)),
    occupied,
    squadType
  );
  if (!check.valid) {
    return { ok: false, state, message: check.reason ?? 'Selected date is unavailable.' };
  }

  const baseFee = calculateFriendlyRevenue(userClub, opponent);
  const fee =
    squadType === 'FIRST_TEAM'
      ? baseFee
      : squadType === 'RESERVE_TEAM'
        ? Math.round(baseFee * 0.25)
        : Math.round(baseFee * 0.1);

  const refIds = Object.keys(state.referees);
  const roundLabel =
    squadType === 'FIRST_TEAM'
      ? 'Club Friendly'
      : squadType === 'RESERVE_TEAM'
        ? 'B / U23 Friendly'
        : 'Youth U18 Friendly';

  const friendlyFixture: Fixture = {
    id: `fr-${squadType.toLowerCase()}-s${state.season}-${targetDate}-${opponent.id}`,
    competitionType: 'Friendly',
    competitionId: 'club-friendly',
    matchweek: state.matchweek,
    scheduledDate: targetDate,
    roundName: roundLabel,
    friendlySquad: squadType,
    appearanceFee: fee,
    homeClubId: userClub.id,
    awayClubId: opponent.id,
    weather: 'Clear',
    refereeId: refIds[0] ?? 'ref-1',
    played: false,
  };

  return {
    ok: true,
    message: `Scheduled ${roundLabel} vs ${opponent.shortName} on ${formatShortCalendarDate(targetDate)}.`,
    state: {
      ...state,
      fixtures: [...state.fixtures, friendlyFixture],
      preSeason: state.preSeason
        ? {
            ...state.preSeason,
            friendliesScheduled: state.preSeason.friendliesScheduled + 1,
          }
        : undefined,
      inbox: [
        {
          id: `fr-book-${squadType}-${targetDate}-${opponent.id}`,
          matchweek: state.matchweek,
          date: state.currentDate,
          category: 'Board' as const,
          title: `${roundLabel} vs ${opponent.name}`,
          body: `Scheduled for ${formatShortCalendarDate(targetDate)} (€${(fee / 1_000_000).toFixed(2)}M matchday fee).`,
          read: false,
        },
        ...state.inbox,
      ].slice(0, 60),
    },
  };
}

// ============================================================================
// Coaching Staff Market, Board Expansion & Orthogonal Development Plan Actions
// ============================================================================

export function hireCoach(
  state: CareerState,
  coachId: string
): { state: CareerState; ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  if (!club) return { state, ok: false, message: 'User club not found.' };
  const staff =
    club.coachingStaff ??
    createInitialCoachingStaff(club, createRng(state.seed + 707).nextFloat);
  const market = state.coachMarket ?? [];
  const candidate = market.find((c) => c.id === coachId);
  if (!candidate) {
    return { state, ok: false, message: 'Coach is no longer available on the weekly market.' };
  }
  if (staff.coaches.length >= staff.maxSlots) {
    return {
      state,
      ok: false,
      message: `Coaching staff slots full (${staff.coaches.length}/${staff.maxSlots}). Expand slots via Board or release a coach.`,
    };
  }
  if (club.finances.transferBudget < candidate.hireCost) {
    return {
      state,
      ok: false,
      message: `Insufficient transfer budget (€${(candidate.hireCost / 1000).toFixed(0)}k required).`,
    };
  }

  const hasDeptHead = staff.coaches.some(
    (c) => c.department === candidate.department && c.isHeadCoach
  );
  const hiredCoach = { ...candidate, isHeadCoach: !hasDeptHead };

  return {
    ok: true,
    message: `Hired ${hiredCoach.name} (${hiredCoach.department}, ${hiredCoach.starRating.toFixed(1)}★).`,
    state: {
      ...state,
      coachMarket: market.filter((c) => c.id !== coachId),
      clubs: {
        ...state.clubs,
        [club.id]: {
          ...club,
          coachingStaff: {
            ...staff,
            coaches: [...staff.coaches, hiredCoach],
          },
          finances: {
            ...club.finances,
            transferBudget: club.finances.transferBudget - candidate.hireCost,
            balance: club.finances.balance - candidate.hireCost,
          },
        },
      },
    },
  };
}

export function releaseCoach(
  state: CareerState,
  coachId: string
): { state: CareerState; ok: boolean; message: string } {
  const club = state.clubs[state.userClubId];
  const staff = club?.coachingStaff;
  if (!club || !staff) return { state, ok: false, message: 'No coaching staff initialized.' };
  const target = staff.coaches.find((c) => c.id === coachId);
  if (!target) return { state, ok: false, message: 'Coach not found.' };

  const compensation = Math.round(target.weeklySalary * 3);
  const remaining = staff.coaches.filter((c) => c.id !== coachId);
  const hasNewHead = remaining.some((c) => c.department === target.department && c.isHeadCoach);
  const patched = hasNewHead
    ? remaining
    : remaining.map((c, idx) =>
        c.department === target.department &&
        idx === remaining.findIndex((x) => x.department === target.department)
          ? { ...c, isHeadCoach: true }
          : c
      );

  return {
    ok: true,
    message: `Released ${target.name} (€${(compensation / 1000).toFixed(0)}k compensation).`,
    state: {
      ...state,
      clubs: {
        ...state.clubs,
        [club.id]: {
          ...club,
          coachingStaff: { ...staff, coaches: patched },
          finances: {
            ...club.finances,
            balance: club.finances.balance - compensation,
          },
        },
      },
    },
  };
}

export function setDepartmentHeadCoach(state: CareerState, coachId: string): CareerState {
  const club = state.clubs[state.userClubId];
  const staff = club?.coachingStaff;
  if (!club || !staff) return state;
  const target = staff.coaches.find((c) => c.id === coachId);
  if (!target) return state;

  return {
    ...state,
    clubs: {
      ...state.clubs,
      [club.id]: {
        ...club,
        coachingStaff: {
          ...staff,
          coaches: staff.coaches.map((c) =>
            c.department === target.department ? { ...c, isHeadCoach: c.id === coachId } : c
          ),
        },
      },
    },
  };
}

export function expandCoachingSlots(state: CareerState): {
  state: CareerState;
  ok: boolean;
  message: string;
} {
  const club = state.clubs[state.userClubId];
  if (!club) return { state, ok: false, message: 'Club not found.' };
  const staff =
    club.coachingStaff ??
    createInitialCoachingStaff(club, createRng(state.seed + 707).nextFloat);
  const info = getBoardStaffExpansionInfo(staff);
  if (!info.canExpand) {
    return { state, ok: false, message: 'Maximum coaching capacity (20 slots) already reached.' };
  }
  if (club.finances.balance < info.cost) {
    return {
      state,
      ok: false,
      message: `Insufficient club balance (€${(info.cost / 1_000_000).toFixed(1)}M required).`,
    };
  }

  return {
    ok: true,
    message: `Board approved staff expansion to ${info.nextMaxSlots} coaching slots.`,
    state: {
      ...state,
      clubs: {
        ...state.clubs,
        [club.id]: {
          ...club,
          coachingStaff: {
            ...staff,
            maxSlots: info.nextMaxSlots,
            facilityTierExpanded: staff.facilityTierExpanded + 1,
          },
          finances: {
            ...club.finances,
            balance: club.finances.balance - info.cost,
          },
        },
      },
    },
  };
}

export function updatePlayerDevelopmentPlan(
  state: CareerState,
  playerId: string,
  planId: string
): CareerState {
  const p = state.players[playerId];
  if (!p || p.clubId !== state.userClubId) return state;
  const plan = getDevelopmentPlanById(planId);
  const baseFocus = p.trainingFocus ?? createInitialPlayerTrainingFocus(p);
  return {
    ...state,
    players: {
      ...state.players,
      [playerId]: {
        ...p,
        trainingFocus: {
          ...baseFocus,
          developmentPlanId: plan.id,
          inPossessionRole: plan.role === 'Balanced' ? baseFocus.inPossessionRole : plan.role,
        },
      },
    },
  };
}

export function startPlayerTechnicalStarTraining(
  state: CareerState,
  playerId: string,
  target: 'WEAK_FOOT' | 'SKILL_MOVES' | null
): { state: CareerState; ok: boolean; message: string } {
  const p = state.players[playerId];
  if (!p || p.clubId !== state.userClubId) {
    return { state, ok: false, message: 'Player not in your club.' };
  }
  const baseFocus = p.trainingFocus ?? createInitialPlayerTrainingFocus(p);
  if (!target) {
    return {
      ok: true,
      message: `Cancelled technical star training for ${p.lastName}.`,
      state: {
        ...state,
        players: {
          ...state.players,
          [playerId]: {
            ...p,
            trainingFocus: { ...baseFocus, technicalStarTraining: null },
          },
        },
      },
    };
  }

  const check = canStartTechnicalStarTraining(p, target);
  if (!check.ok || !check.requiredXp) {
    return { state, ok: false, message: check.reason ?? 'Cannot start technical training.' };
  }

  return {
    ok: true,
    message: `Assigned ${target === 'WEAK_FOOT' ? 'Weak Foot' : 'Skill Moves'} specialization to ${p.lastName} (attribute growth at ${Math.round(TECHNICAL_STAR_UPGRADE_CONFIG.attributeXpMultiplierWhileActive * 100)}%).`,
    state: {
      ...state,
      players: {
        ...state.players,
        [playerId]: {
          ...p,
          nativeWeakFoot: p.nativeWeakFoot ?? p.weakFoot,
          nativeSkillMoves: p.nativeSkillMoves ?? p.skillMoves,
          trainingFocus: {
            ...baseFocus,
            technicalStarTraining: {
              target,
              currentXp: 0,
              requiredXp: check.requiredXp,
            },
          },
        },
      },
    },
  };
}

export function createUserGentlemanAgreement(
  state: CareerState,
  input: {
    type: GentlemanAgreementType;
    targetPlayerId?: string;
    counterpartyClubId?: string;
    agreedPriceEur?: number;
    minMinutesShareRatio?: number;
  }
): { ok: boolean; state: CareerState; message: string } {
  const club = state.clubs[state.userClubId];
  const player = input.targetPlayerId ? state.players[input.targetPlayerId] : undefined;
  const ag: GentlemanAgreement = {
    id: `ga-user-${state.currentDate}-${(state.gentlemanAgreements ?? []).length + 1}`,
    type: input.type,
    clubId: club.id,
    targetPlayerId: player?.id,
    targetPositionGroup: player ? getPositionGroupForAgreement(player.primaryPosition) : undefined,
    counterpartyClubId: input.counterpartyClubId,
    agreedPriceEur: input.agreedPriceEur,
    minMinutesShareRatio: input.minMinutesShareRatio,
    createdAtISO: state.currentDate,
    expiresAtISO: addDays(state.currentDate, 365),
    status: 'ACTIVE',
    cohesionImpactWeight: player && player.baselineOvr >= 82 ? 1.2 : 0.85,
  };
  return {
    ok: true,
    state: {
      ...state,
      gentlemanAgreements: [ag, ...(state.gentlemanAgreements ?? [])],
    },
    message: `Gentleman's Agreement registered (${input.type.replace(/_/g, ' ')}).`,
  };
}

export function injectUserClubEquity(
  state: CareerState,
  amountEur: number
): { ok: boolean; state: CareerState; message: string } {
  const club = state.clubs[state.userClubId];
  if (!club.financialLedger || amountEur <= 0 || amountEur > 30_000_000) {
    return { ok: false, state, message: 'Equity injection must be between €1 and €30M.' };
  }
  const nextEquity = club.financialLedger.equityInjections3yEur + amountEur;
  return {
    ok: true,
    state: {
      ...state,
      clubs: {
        ...state.clubs,
        [club.id]: {
          ...club,
          finances: {
            ...club.finances,
            balance: club.finances.balance + amountEur,
          },
          financialLedger: {
            ...club.financialLedger,
            bankBalanceEur: club.financialLedger.bankBalanceEur + amountEur,
            equityInjections3yEur: nextEquity,
          },
        },
      },
    },
    message: `Injected €${(amountEur / 1_000_000).toFixed(1)}M owner equity (supports Football Earnings stability, does NOT lower SCR).`,
  };
}

export function submitUserUefaRegistration(
  state: CareerState,
  listAPlayerIds: string[],
  window: UefaRegistrationWindow
): { ok: boolean; state: CareerState; message: string } {
  const club = state.clubs[state.userClubId];
  const league = state.leagues.find((l) => l.id === club.leagueId);
  const clubPlayers = Object.values(state.players).filter((p) => p.clubId === club.id);

  const validation = evaluateUefaSquadRegistration(
    club,
    clubPlayers,
    listAPlayerIds,
    league,
    window,
    state.currentDate
  );

  if (!validation.canSubmit) {
    return {
      ok: false,
      state,
      message: validation.errors[0] ?? 'UEFA List A/B registration failed validation.',
    };
  }

  const prevSep =
    window === 'SEPTEMBER'
      ? validation.listAPlayerIds
      : club.uefaSquadRegistration?.septemberListAPlayerIds ??
        club.financialLedger?.previousUefaListAPlayerIds ??
        validation.listAPlayerIds;

  const nextClub: Club = {
    ...club,
    uefaSquadRegistration: {
      season: state.season,
      window,
      listAPlayerIds: validation.listAPlayerIds,
      listBPlayerIds: validation.listBEligibleIds,
      septemberListAPlayerIds: prevSep,
      winterChangesUsed: validation.winterAddedIds.length,
      submittedAtISO: state.currentDate,
    },
    financialLedger: club.financialLedger
      ? {
          ...club.financialLedger,
          previousUefaListAPlayerIds: validation.listAPlayerIds,
        }
      : undefined,
  };

  return {
    ok: true,
    state: {
      ...state,
      clubs: {
        ...state.clubs,
        [club.id]: nextClub,
      },
    },
    message: `UEFA ${window === 'SEPTEMBER' ? 'September' : 'February'} List A (${validation.listACount}/${validation.dynamicMaxListACap}) & List B (${validation.listBEligibleIds.length} U21) confirmed.`,
  };
}

export function stepCpuBackgroundLeagues(
  leagues: League[],
  clubs: Record<string, Club>,
  currentDateISO: string,
  seed: number,
  forceFinishSeason = false
): League[] {
  const month = Number(currentDateISO.slice(5, 7));
  const isSunday = getDayOfWeek(currentDateISO) === 0;
  const inSeasonWindow = month >= 8 || month <= 5;
  if (!forceFinishSeason && (!isSunday || !inSeasonWindow)) {
    return leagues;
  }

  return leagues.map((league, lIdx) => {
    if (league.simulationTier !== 'CPU_BACKGROUND' || league.standings.length < 2) {
      return league;
    }
    const n = league.standings.length;
    const targetMatches = Math.max(14, Math.min(30, (n - 1) * 2));
    const minPlayed = league.standings.reduce((m, r) => Math.min(m, r.played), targetMatches);
    if (minPlayed >= targetMatches) return league;

    const roundsToRun = forceFinishSeason ? targetMatches - minPlayed : 1;
    const rowMap = new Map(league.standings.map((r) => [r.clubId, { ...r, form: [...r.form] }]));
    const orderedIds = league.standings.map((r) => r.clubId);

    for (let step = 0; step < roundsToRun; step++) {
      const roundIdx = minPlayed + step;
      const rRng = createRng(seed + lIdx * 997 + roundIdx * 313 + 77);
      const rotated = [...orderedIds];
      const shift = roundIdx % Math.max(1, n - 1);
      if (n > 2 && shift > 0) {
        const tail = rotated.slice(1);
        const rotTail = [...tail.slice(shift), ...tail.slice(0, shift)];
        rotated.splice(1, tail.length, ...rotTail);
      }

      for (let i = 0; i < Math.floor(n / 2); i++) {
        const homeId = roundIdx % 2 === 0 ? rotated[i] : rotated[n - 1 - i];
        const awayId = roundIdx % 2 === 0 ? rotated[n - 1 - i] : rotated[i];
        const hRow = rowMap.get(homeId);
        const aRow = rowMap.get(awayId);
        if (!hRow || !aRow || hRow.played >= targetMatches || aRow.played >= targetMatches) continue;

        const hPres = clubs[homeId]?.prestige ?? 60;
        const aPres = clubs[awayId]?.prestige ?? 60;
        const diff = (hPres + 3 - aPres) / 14;
        const expH = Math.max(0.45, Math.min(2.8, 1.32 + diff * 0.42));
        const expA = Math.max(0.35, Math.min(2.4, 1.05 - diff * 0.35));

        const sampleGoals = (lam: number) => {
          let g = 0;
          let p = Math.exp(-lam);
          let cum = p;
          const u = rRng.nextFloat();
          while (u > cum && g < 6) {
            g += 1;
            p *= lam / g;
            cum += p;
          }
          return g;
        };

        const hg = sampleGoals(expH);
        const ag = sampleGoals(expA);
        hRow.played += 1;
        aRow.played += 1;
        hRow.goalsFor += hg;
        hRow.goalsAgainst += ag;
        aRow.goalsFor += ag;
        aRow.goalsAgainst += hg;

        if (hg > ag) {
          hRow.won += 1;
          hRow.points += 3;
          aRow.lost += 1;
          hRow.form = [...hRow.form.slice(-4), 'W'];
          aRow.form = [...aRow.form.slice(-4), 'L'];
        } else if (hg < ag) {
          aRow.won += 1;
          aRow.points += 3;
          hRow.lost += 1;
          hRow.form = [...hRow.form.slice(-4), 'L'];
          aRow.form = [...aRow.form.slice(-4), 'W'];
        } else {
          hRow.drawn += 1;
          aRow.drawn += 1;
          hRow.points += 1;
          aRow.points += 1;
          hRow.form = [...hRow.form.slice(-4), 'D'];
          aRow.form = [...aRow.form.slice(-4), 'D'];
        }
      }
    }

    return {
      ...league,
      standings: sortStandings(Array.from(rowMap.values())),
    };
  });
}

function simulateCpuBackgroundMatchSummary(
  fixtureId: string,
  seed: number,
  homeClub: Club,
  awayClub: Club,
  homePlayers: Player[],
  awayPlayers: Player[]
): MatchSummary {
  const rng = createRng(seed);
  const diff = (homeClub.prestige + 3 - awayClub.prestige) / 14;
  const expH = Math.max(0.45, Math.min(2.8, 1.32 + diff * 0.42));
  const expA = Math.max(0.35, Math.min(2.4, 1.05 - diff * 0.35));

  const sampleGoals = (lam: number) => {
    let g = 0;
    let p = Math.exp(-lam);
    let cum = p;
    const u = rng.nextFloat();
    while (u > cum && g < 6) {
      g += 1;
      p *= lam / g;
      cum += p;
    }
    return g;
  };

  const homeGoals = sampleGoals(expH);
  const awayGoals = sampleGoals(expA);

  const buildSidePerfs = (club: Club, squad: Player[], gf: number, ga: number): MatchPlayerPerformance[] => {
    const xi = [...squad].sort((a, b) => b.baselineOvr - a.baselineOvr).slice(0, 11);
    if (xi.length === 0) return [];
    const goalMap = new Map<string, number>();
    const assistMap = new Map<string, number>();
    const attackers = xi.filter((p) => {
      const g = getPositionGroup(p.primaryPosition);
      return g === 'FWD' || g === 'MID';
    });
    const scorerPool = attackers.length > 0 ? attackers : xi;
    for (let i = 0; i < gf; i++) {
      const scorer = scorerPool[Math.floor(rng.nextFloat() * scorerPool.length)];
      goalMap.set(scorer.id, (goalMap.get(scorer.id) ?? 0) + 1);
      if (rng.nextFloat() < 0.72 && xi.length > 1) {
        const assister = xi[Math.floor(rng.nextFloat() * xi.length)];
        if (assister.id !== scorer.id) {
          assistMap.set(assister.id, (assistMap.get(assister.id) ?? 0) + 1);
        }
      }
    }
    const baseRating = gf > ga ? 7.1 : gf === ga ? 6.6 : 6.2;
    return xi.map((p) => {
      const g = goalMap.get(p.id) ?? 0;
      const a = assistMap.get(p.id) ?? 0;
      return {
        playerId: p.id,
        clubId: club.id,
        started: true,
        minutesPlayed: 90,
        goals: g,
        assists: a,
        saves: getPositionGroup(p.primaryPosition) === 'GK' ? 2 + Math.floor(rng.nextFloat() * 3) : 0,
        yellowCards: rng.nextFloat() < 0.1 ? 1 : 0,
        redCards: 0,
        rating: Math.min(9.9, Math.round((baseRating + g * 0.8 + a * 0.45 + (rng.nextFloat() - 0.5) * 0.6) * 10) / 10),
        fitnessEnd: 88,
        injuredWeeks: 0,
      };
    });
  };

  return {
    fixtureId,
    seed,
    stats: {
      homeGoals,
      awayGoals,
      homeXG: Math.round((expH * 0.9 + homeGoals * 0.15) * 100) / 100,
      awayXG: Math.round((expA * 0.9 + awayGoals * 0.15) * 100) / 100,
      homeShots: Math.max(homeGoals + 2, 7 + Math.floor(rng.nextFloat() * 7)),
      awayShots: Math.max(awayGoals + 2, 6 + Math.floor(rng.nextFloat() * 7)),
      homeShotsOnTarget: Math.max(homeGoals, 2 + Math.floor(rng.nextFloat() * 5)),
      awayShotsOnTarget: Math.max(awayGoals, 2 + Math.floor(rng.nextFloat() * 4)),
      homePossession: 52,
      awayPossession: 48,
      homeCorners: 4,
      awayCorners: 3,
      homeFouls: 9,
      awayFouls: 10,
      homeYellowCards: 1,
      awayYellowCards: 1,
      homeRedCards: 0,
      awayRedCards: 0,
    },
    events: [],
    performances: [
      ...buildSidePerfs(homeClub, homePlayers, homeGoals, awayGoals),
      ...buildSidePerfs(awayClub, awayPlayers, awayGoals, homeGoals),
    ],
  };
}

const SPLIT_LEAGUE_CONFIGS: Record<
  string,
  {
    regularMws: number;
    pools: Array<{ from: number; to: number; cycles: 1 | 2 }>;
    halvePoints?: boolean;
  }
> = {
  'league-austria-bundesliga': {
    regularMws: 22,
    pools: [
      { from: 0, to: 6, cycles: 2 },
      { from: 6, to: 12, cycles: 2 },
    ],
    halvePoints: true,
  },
  'league-denmark-superliga': {
    regularMws: 22,
    pools: [
      { from: 0, to: 6, cycles: 2 },
      { from: 6, to: 12, cycles: 2 },
    ],
  },
  'league-denmark-1-div': {
    regularMws: 22,
    pools: [
      { from: 0, to: 6, cycles: 2 },
      { from: 6, to: 12, cycles: 2 },
    ],
  },
  'league-czech-chance-liga': {
    regularMws: 30,
    pools: [
      { from: 0, to: 6, cycles: 1 },
      { from: 6, to: 10, cycles: 1 },
      { from: 10, to: 16, cycles: 1 },
    ],
  },
  'league-nireland-premiership': {
    regularMws: 33,
    pools: [
      { from: 0, to: 6, cycles: 1 },
      { from: 6, to: 12, cycles: 1 },
    ],
  },
};

/**
 * Transitions split-format European leagues (Austria w/ point halving, Denmark, Czechia, NI)
 * from regular season to Championship/Relegation split pools once regular-season fixtures complete.
 */
export function maybeActivateLeaguePostSeasonSplits(
  state: CareerState,
  rng: SeededRng
): CareerState {
  let nextLeagues = state.leagues;
  let leaguesChanged = false;
  const addedFixtures: Fixture[] = [];
  const refIds = Object.keys(state.referees);
  const seasonEndYear = getSeasonStartYear(state.databaseSeason) + state.season;

  for (let idx = 0; idx < state.leagues.length; idx++) {
    const league = state.leagues[idx];
    const cfg = SPLIT_LEAGUE_CONFIGS[league.id];
    if (!cfg || league.postSeasonPhase === 'SPLIT_ACTIVE') continue;

    const leagueFix = state.fixtures.filter(
      (f) => f.competitionType === 'League' && f.competitionId === league.id
    );
    if (leagueFix.length === 0) continue;
    const allPlayed = leagueFix.every((f) => f.played);
    if (!allPlayed) continue;

    const sorted = sortStandings(league.standings);
    const updatedStandings = cfg.halvePoints
      ? sorted.map((r) => ({ ...r, points: Math.floor(r.points / 2) }))
      : sorted;

    const poolFixtures: Fixture[] = [];
    for (const pool of cfg.pools) {
      const poolIds = updatedStandings.slice(pool.from, pool.to).map((r) => r.clubId);
      if (poolIds.length < 2) continue;
      const raw = generateDoubleRoundRobinFixtures(
        league.id,
        poolIds,
        refIds,
        rng,
        pool.cycles === 2 ? 2 : (2 as 2),
        cfg.regularMws
      );
      const maxSplitMws = pool.cycles === 1 ? poolIds.length - 1 : (poolIds.length - 1) * 2;
      for (const f of raw) {
        if (f.matchweek <= cfg.regularMws + maxSplitMws) {
          const splitIdx = f.matchweek - cfg.regularMws - 1;
          const baseDate = addDays(`${seasonEndYear}-04-12`, splitIdx * 4);
          poolFixtures.push({
            ...f,
            id: `${f.id}-p${pool.from}`,
            scheduledDate: baseDate > `${seasonEndYear}-05-30` ? `${seasonEndYear}-05-30` : baseDate,
          });
        }
      }
    }

    if (poolFixtures.length > 0) {
      if (!leaguesChanged) {
        nextLeagues = [...state.leagues];
        leaguesChanged = true;
      }
      nextLeagues[idx] = {
        ...league,
        standings: updatedStandings,
        postSeasonPhase: 'SPLIT_ACTIVE',
      };
      addedFixtures.push(...poolFixtures);
    }
  }

  if (!leaguesChanged) return state;
  return {
    ...state,
    leagues: nextLeagues,
    fixtures: [...state.fixtures, ...addedFixtures],
  };
}

function getClubPlayoffStrength(
  clubId: string,
  clubs: Record<string, Club>,
  players: Record<string, Player>
): number {
  const club = clubs[clubId];
  if (!club) return 60;
  const squad = Object.values(players)
    .filter((p) => p.clubId === clubId)
    .sort((a, b) => b.baselineOvr - a.baselineOvr)
    .slice(0, 11);
  const avgOvr =
    squad.length > 0 ? squad.reduce((s, p) => s + p.baselineOvr, 0) / squad.length : club.prestige;
  return avgOvr * 0.7 + club.prestige * 0.3;
}

function resolveSingleKnockoutTie(
  homeId: string,
  awayId: string,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  rng: SeededRng,
  homeAdvantage = 2.0
): string {
  const hStr = getClubPlayoffStrength(homeId, clubs, players) + homeAdvantage;
  const aStr = getClubPlayoffStrength(awayId, clubs, players);
  const diff = (hStr - aStr) / 10;
  const homeWinProb = Math.max(0.2, Math.min(0.8, 0.5 + diff * 0.25));
  return rng.nextFloat() < homeWinProb ? homeId : awayId;
}

/**
 * Resolves a deterministic 4-team promotion play-off bracket:
 * Semi 1: #1 vs #4 (at #1), Semi 2: #2 vs #3 (at #2), Final: Semi1 vs Semi2.
 */
export function resolvePromotionPlayoffWinner(
  leagueId: string,
  contenderIds: string[],
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  seed: number
): string {
  if (contenderIds.length === 0) return '';
  if (contenderIds.length === 1) return contenderIds[0];
  let idHash = 0;
  for (let i = 0; i < leagueId.length; i++) {
    idHash = (idHash * 31 + leagueId.charCodeAt(i)) | 0;
  }
  const rng = createRng(seed ^ idHash);
  if (contenderIds.length < 4) {
    return resolveSingleKnockoutTie(contenderIds[0], contenderIds[1], clubs, players, rng);
  }
  const [c1, c2, c3, c4] = contenderIds;
  const semi1Winner = resolveSingleKnockoutTie(c1, c4, clubs, players, rng);
  const semi2Winner = resolveSingleKnockoutTie(c2, c3, clubs, players, rng);
  return resolveSingleKnockoutTie(semi1Winner, semi2Winner, clubs, players, rng, 0);
}

/**
 * Resolves a deterministic promotion/relegation play-off tie between top-flight club and lower-tier challenger.
 */
export function resolvePromotionRelegationPlayoff(
  topFlightClubId: string,
  challengerClubId: string,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  seed: number
): string {
  const rng = createRng(seed ^ 0x51a7b3);
  return resolveSingleKnockoutTie(topFlightClubId, challengerClubId, clubs, players, rng, 1.5);
}
