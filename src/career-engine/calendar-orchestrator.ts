import { isTransferWindowOpenOnDate } from '../core-domain/calendar';
import {
  CalendarMaturationState,
  PlayerMedicalTracking,
  RecoveryMode,
  ScoutAssignmentState,
  TransferNegotiationThread,
  stepDailyMaturation,
  stepDeadlineHourMaturation,
} from '../core-domain/calendar-maturation';
import {
  buildCpuMarketHeadlineNotification,
  mapCalendarEventToInboxMessage,
  mergeActionableInbox,
} from '../core-domain/calendar-notifications';
import {
  AdvanceMode,
  CalendarEvent,
  CalendarQuickAction,
  CalendarSimClock,
  ScheduledCalendarTrigger,
  ScheduledMatchSlot,
  StopReason,
  advanceCalendarStep,
  createInitialCalendarClock,
} from '../core-domain/calendar-sim';
import { syncUserCupFixtures } from '../core-domain/european-cups';
import { getSeasonStartYear } from '../core-domain/season-database';
import {
  evaluateSolvencyWindow,
  evaluateClfsrCompliance,
} from '../core-domain/ffp-agreements';
import { computeDynamicOvrMod } from '../core-domain/growth';
import { autoPickBestLineup } from '../core-domain/tactics';
import {
  CareerState,
  DayStopReason,
  InboxMessage,
  Player,
} from '../core-domain/types';
import {
  advanceCupRoundsIfReady,
  executeAiToAiTransferWindowPass,
  simulateAiFixturesBatch,
} from './career-service';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function mapStopReasonToLegacyAlert(reason: StopReason | null): DayStopReason | null {
  switch (reason) {
    case 'MATCH_DAY':
      return 'matchday';
    case 'TRANSFER_OFFER_RECEIVED':
    case 'RIVAL_CLUB_HIJACK':
    case 'DEADLINE_DAY_START':
    case 'DEADLINE_DAY_END':
      return 'transfer_offer';
    case 'INJURY_OCCURRED':
    case 'RELAPSE_RISK':
      return 'injury';
    case 'BOARD_OBJECTIVE_ALERT':
    case 'UNEXPECTED_CLUB_EVENT':
      return 'board_mail';
    case 'SEASON_COMPLETE':
      return 'season_complete';
    default:
      return null;
  }
}

export interface CareerCalendarAdvanceOptions {
  negotiations?: TransferNegotiationThread[];
  scoutAssignments?: ScoutAssignmentState[];
  medicalTracking?: Record<string, PlayerMedicalTracking>;
  recoveryMode?: RecoveryMode;
  unexpectedEventDailyChance?: number;
  scheduledTriggers?: readonly ScheduledCalendarTrigger[];
  maxIterations?: number;
}

export interface CpuWorldTickSummary {
  matchesSimulated: number;
  cpuTransfersCompleted: number;
  clubsRotated: number;
}

export interface CareerCalendarAdvanceResult {
  state: CareerState;
  clock: CalendarSimClock;
  daysAdvanced: number;
  hoursAdvanced: number;
  derivedSeed: number;
  stopReason: StopReason | null;
  stopEvent: CalendarEvent | null;
  events: CalendarEvent[];
  suggestedActions: CalendarQuickAction[];
  newNotifications: InboxMessage[];
  cpuSummary: CpuWorldTickSummary;
  negotiations: TransferNegotiationThread[];
  scoutAssignments: ScoutAssignmentState[];
  medicalTracking: Record<string, PlayerMedicalTracking>;
}

interface OrchestratorDomainState {
  career: CareerState;
  maturation: CalendarMaturationState;
  cpuSummary: CpuWorldTickSummary;
  cpuNotifications: InboxMessage[];
  boardAlertSentThisMatchweek: number;
}

/**
 * Unified deterministic Career Calendar orchestrator:
 * advances time (daily or hourly on Deadline Day), synchronizes CPU leagues/rotations/market
 * on the shared derived step seed, runs user maturation hooks, and emits actionable inbox items.
 */
export function advanceCareerCalendar(
  state: CareerState,
  mode: AdvanceMode,
  options: CareerCalendarAdvanceOptions = {}
): CareerCalendarAdvanceResult {
  const initialClock: CalendarSimClock = state.calendarClock
    ? {
        season: state.season,
        currentDate: state.currentDate,
        currentHour: state.calendarClock.currentHour,
        isDeadlineDayActive: state.calendarClock.isDeadlineDayActive,
        deadlineHoursRemaining: state.calendarClock.deadlineHoursRemaining,
        stepCounter: state.calendarClock.stepCounter,
      }
    : createInitialCalendarClock(state.season, state.currentDate);

  const userMatches: ScheduledMatchSlot[] = state.fixtures
    .filter(
      (f) =>
        !f.played &&
        (!f.friendlySquad || f.friendlySquad === 'FIRST_TEAM') &&
        (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
    )
    .map((f) => {
      const oppId = f.homeClubId === state.userClubId ? f.awayClubId : f.homeClubId;
      const opp = state.clubs[oppId];
      return {
        fixtureId: f.id,
        date: f.scheduledDate,
        opponentName: opp?.name ?? 'Opponent',
        competitionLabel: f.roundName ?? f.competitionType,
        isFirstTeam: true,
      };
    });

  const userClub = state.clubs[state.userClubId];
  const userPlayersOnly: Record<string, Player> = {};
  for (const [pid, p] of Object.entries(state.players)) {
    if (p.clubId === state.userClubId || p.onLoanFromClubId === state.userClubId) {
      userPlayersOnly[pid] = p;
    }
  }

  const initialDomain: OrchestratorDomainState = {
    career: state,
    maturation: {
      players: userPlayersOnly,
      negotiations: options.negotiations ?? [],
      scoutAssignments: options.scoutAssignments ?? [],
      medicalTracking: options.medicalTracking ?? {},
      clubBudget: userClub?.finances.transferBudget ?? 0,
      recoveryMode: options.recoveryMode ?? 'NORMAL',
      unexpectedEventDailyChance: options.unexpectedEventDailyChance ?? 0.02,
    },
    cpuSummary: {
      matchesSimulated: 0,
      cpuTransfersCompleted: 0,
      clubsRotated: 0,
    },
    cpuNotifications: [],
    boardAlertSentThisMatchweek: -1,
  };

  const simResult = advanceCalendarStep<OrchestratorDomainState>({
    baseSeed: state.seed,
    clock: initialClock,
    mode,
    userMatches,
    scheduledTriggers: options.scheduledTriggers,
    maxIterations: options.maxIterations,
    domainState: initialDomain,
    onDailyTick: ({ clock, stepSeed, rng, domainState }) => {
      let nextCareer: CareerState = {
        ...domainState.career,
        currentDate: clock.currentDate,
      };
      const tickEvents: CalendarEvent[] = [];
      const cpuNotifications = [...domainState.cpuNotifications];
      let matchesSimulated = domainState.cpuSummary.matchesSimulated;
      let cpuTransfersCompleted = domainState.cpuSummary.cpuTransfersCompleted;
      let clubsRotated = domainState.cpuSummary.clubsRotated;
      let boardAlertSentThisMatchweek = domainState.boardAlertSentThisMatchweek;

      // 1. CPU Matches & Standings (shared deterministic stepSeed)
      const dueAiFixtures = nextCareer.fixtures.filter(
        (f) =>
          !f.played &&
          f.homeClubId !== nextCareer.userClubId &&
          f.awayClubId !== nextCareer.userClubId &&
          f.scheduledDate <= clock.currentDate
      );
      if (dueAiFixtures.length > 0) {
        nextCareer = simulateAiFixturesBatch(nextCareer, dueAiFixtures, true, stepSeed);
        matchesSimulated += dueAiFixtures.length;
      }

      // 1b. Advance European (UCL/UEL/UECL) & Domestic Cup rounds on scheduled dates
      const cupStep = advanceCupRoundsIfReady(nextCareer, rng.nextFloat, true);
      if (cupStep.cups !== nextCareer.cups || cupStep.inbox.length > 0) {
        nextCareer = {
          ...nextCareer,
          cups: cupStep.cups,
          fixtures: syncUserCupFixtures(
            cupStep.cups,
            nextCareer.fixtures,
            nextCareer.userClubId,
            Object.keys(nextCareer.referees),
            nextCareer.season,
            nextCareer.seed,
            getSeasonStartYear(nextCareer.databaseSeason)
          ),
        };
        if (cupStep.inbox.length > 0) {
          cpuNotifications.push(
            ...cupStep.inbox.map((m) => ({ ...m, date: m.date ?? clock.currentDate }))
          );
        }
      }

      // 2. CPU Squad Rotations & Daily Fitness/Form Recovery (never mutates baselineOvr)
      const cpuPlayersByClub = new Map<string, Player[]>();
      const updatedPlayers: Record<string, Player> = { ...nextCareer.players };
      for (const p of Object.values(updatedPlayers)) {
        if (p.clubId === nextCareer.userClubId) continue;
        const arr = cpuPlayersByClub.get(p.clubId) ?? [];
        const isInj = p.injuredWeeks > 0 || (p.injuredDays ?? 0) > 0;
        const nextDays = isInj
          ? Math.max(0, (p.injuredDays ?? p.injuredWeeks * 7) - 1)
          : 0;
        const nextWeeks = nextDays === 0 ? 0 : Math.ceil(nextDays / 7);
        const recovered: Player = {
          ...p,
          injuredDays: nextDays,
          injuredWeeks: nextWeeks,
          injuryType: nextDays === 0 ? undefined : p.injuryType,
          injuryCategory: nextDays === 0 ? undefined : p.injuryCategory,
          fitness: clamp(p.fitness + (isInj ? 2 : 5), 40, 100),
          sharpness: clamp(
            p.sharpness < 85 ? p.sharpness + 1 : p.sharpness > 92 ? p.sharpness - 1 : p.sharpness,
            45,
            100
          ),
        };
        recovered.dynamicOvrMod = computeDynamicOvrMod(recovered);
        updatedPlayers[p.id] = recovered;
        arr.push(recovered);
        cpuPlayersByClub.set(p.clubId, arr);
      }

      const nextClubs = { ...nextCareer.clubs };
      for (const club of Object.values(nextClubs)) {
        if (club.id === nextCareer.userClubId) continue;
        const squad = cpuPlayersByClub.get(club.id) ?? [];
        const hasTiredStarter = club.tactics.slots.some((slot) => {
          const pl = slot.playerId ? updatedPlayers[slot.playerId] : undefined;
          return pl && (pl.fitness < 72 || pl.injuredWeeks > 0 || pl.suspendedMatches > 0);
        });
        if (hasTiredStarter && squad.length >= 11) {
          nextClubs[club.id] = {
            ...club,
            tactics: autoPickBestLineup(squad, club.tactics),
          };
          clubsRotated += 1;
        }
      }
      nextCareer = { ...nextCareer, players: updatedPlayers, clubs: nextClubs };

      // 3. CPU-to-CPU Market Operations during open transfer window
      if (isTransferWindowOpenOnDate(clock.currentDate)) {
        const prevHistLen = nextCareer.transferHistory.length;
        const marketPass = executeAiToAiTransferWindowPass(nextCareer, 2, rng.nextFloat);
        nextCareer = marketPass.state;
        if (marketPass.dealsCompleted > 0) {
          cpuTransfersCompleted += marketPass.dealsCompleted;
          const newDeals = nextCareer.transferHistory.slice(
            0,
            Math.max(0, nextCareer.transferHistory.length - prevHistLen)
          );
          const uLeagueId = nextCareer.clubs[nextCareer.userClubId]?.leagueId;
          for (const deal of newDeals) {
            const toClub = nextCareer.clubs[deal.toClubId];
            const fromClub = nextCareer.clubs[deal.fromClubId];
            const player = nextCareer.players[deal.playerId];
            if (
              player &&
              toClub &&
              fromClub &&
              (deal.fee >= 15_000_000 || toClub.leagueId === uLeagueId)
            ) {
              cpuNotifications.push(
                buildCpuMarketHeadlineNotification({
                  id: `cpu-deal-${clock.currentDate}-${deal.playerId}-${clock.stepCounter}`,
                  date: clock.currentDate,
                  matchweek: nextCareer.matchweek,
                  playerName: player.firstName ? `${player.firstName[0]}. ${player.lastName}` : player.lastName,
                  playerId: player.id,
                  fromClubName: fromClub.shortName,
                  toClubName: toClub.shortName,
                  fee: deal.fee,
                  isDeadlineHour: false,
                })
              );
            }
          }
        }
      }

      // 4. User Squad & Maturation Hook (shared rng)
      const userSlice: Record<string, Player> = {};
      for (const pid of Object.keys(domainState.maturation.players)) {
        const latest = nextCareer.players[pid];
        if (latest) userSlice[pid] = latest;
      }
      const matRes = stepDailyMaturation({
        clock,
        stepSeed,
        rng,
        isDeadlineHour: false,
        domainState: {
          ...domainState.maturation,
          players: userSlice,
          clubBudget: nextCareer.clubs[nextCareer.userClubId]?.finances.transferBudget ?? 0,
        },
      });
      nextCareer = {
        ...nextCareer,
        players: {
          ...nextCareer.players,
          ...matRes.domainState.players,
        },
      };
      tickEvents.push(...matRes.events);

      // 5. Board Objective Critical Alert Check
      const uClub = nextCareer.clubs[nextCareer.userClubId];
      if (
        uClub &&
        uClub.trust.board < 42 &&
        nextCareer.matchweek > 3 &&
        boardAlertSentThisMatchweek !== nextCareer.matchweek
      ) {
        boardAlertSentThisMatchweek = nextCareer.matchweek;
        tickEvents.push({
          id: `board-crit-${nextCareer.matchweek}-${clock.stepCounter}`,
          type: 'BOARD_OBJECTIVE_ALERT',
          priority: 'HIGH',
          date: clock.currentDate,
          hour: clock.currentHour,
          title: 'Board Confidence Critical',
          summary: `Board trust dropped to ${Math.round(uClub.trust.board)}% relative to objective (${uClub.boardObjective}).`,
          requiresStop: true,
          quickAction: {
            id: `qa-board-${nextCareer.matchweek}`,
            label: 'Review Board Alert',
            targetScreen: 'notifications',
            actionType: 'REVIEW_BOARD_ALERT',
          },
        });
      }

      // 5b. CLFSR Solvency Windows (15 Jul, 15 Oct, 15 Jan), 31 Dec SCR Check, 1 Jun Fiscal Alert
      if (uClub && uClub.financialLedger) {
        const mmdd = clock.currentDate.slice(5);
        if (mmdd === '07-15' || mmdd === '10-15' || mmdd === '01-15') {
          const solv = evaluateSolvencyWindow(uClub.financialLedger, clock.currentDate);
          nextCareer = {
            ...nextCareer,
            clubs: {
              ...nextCareer.clubs,
              [uClub.id]: { ...uClub, financialLedger: solv.ledger },
            },
          };
          if (solv.message) {
            cpuNotifications.push({
              id: `solv-${clock.currentDate}-${uClub.id}`,
              matchweek: nextCareer.matchweek,
              date: clock.currentDate,
              category: 'Board',
              title: 'CFCB Solvency Check Alert',
              body: solv.message,
              read: false,
              priority: 'HIGH',
              targetScreen: 'office',
              actionLabel: 'Open Finances',
            });
          }
        } else if (mmdd === '12-31' || mmdd === '06-01') {
          const uSquad = Object.values(nextCareer.players).filter((p) => p.clubId === uClub.id);
          const uLeague = nextCareer.leagues.find((l) => l.id === uClub.leagueId);
          const snap = evaluateClfsrCompliance(uClub, uSquad, uLeague, clock.currentDate);
          if (mmdd === '12-31' && !snap.isExemptUnder30mStaff && snap.scrPct > 70) {
            cpuNotifications.push({
              id: `scr-dec31-${clock.currentDate}-${uClub.id}`,
              matchweek: nextCareer.matchweek,
              date: clock.currentDate,
              category: 'Board',
              title: `31 Dec SCR Audit: ${snap.scrPct}%`,
              body: `Calendar-year Squad Cost Ratio stands at ${snap.scrPct}% (UEFA limit 70%).${snap.significantScrBreach ? ' Significant breach risk!' : ''}`,
              read: false,
              priority: snap.significantScrBreach ? 'HIGH' : 'MEDIUM',
              targetScreen: 'office',
              actionLabel: 'Inspect SCR',
            });
          } else if (mmdd === '06-01' && (uClub.settlementAgreement?.active || !snap.stabilityCompliant)) {
            cpuNotifications.push({
              id: `jun30-warn-${clock.currentDate}-${uClub.id}`,
              matchweek: nextCareer.matchweek,
              date: clock.currentDate,
              category: 'Board',
              title: '30 June Fiscal Close in 30 Days',
              body: `CFCB fiscal year-end closes on 30 June. Review Football Earnings (€${(snap.footballEarnings3yEur / 1_000_000).toFixed(1)}M) & capital gains before deadline.`,
              read: false,
              priority: 'HIGH',
              targetScreen: 'office',
              actionLabel: 'Open FFP Panel',
            });
          }
        }
      }

      return {
        domainState: {
          career: nextCareer,
          maturation: matRes.domainState,
          cpuSummary: { matchesSimulated, cpuTransfersCompleted, clubsRotated },
          cpuNotifications,
          boardAlertSentThisMatchweek,
        },
        events: tickEvents,
      };
    },
    onDeadlineHourTick: ({ clock, stepSeed, rng, domainState }) => {
      let nextCareer = domainState.career;
      const cpuNotifications = [...domainState.cpuNotifications];
      let cpuTransfersCompleted = domainState.cpuSummary.cpuTransfersCompleted;

      // Hourly maturation (negotiations, hijacks, deadline urgency, rush scouting)
      const matRes = stepDeadlineHourMaturation({
        clock,
        stepSeed,
        rng,
        isDeadlineHour: true,
        domainState: domainState.maturation,
      });

      // Hourly CPU Deadline Day Market Deals
      const prevHistLen = nextCareer.transferHistory.length;
      const marketPass = executeAiToAiTransferWindowPass(nextCareer, 2, rng.nextFloat);
      nextCareer = marketPass.state;
      if (marketPass.dealsCompleted > 0) {
        cpuTransfersCompleted += marketPass.dealsCompleted;
        const newDeals = nextCareer.transferHistory.slice(
          0,
          Math.max(0, nextCareer.transferHistory.length - prevHistLen)
        );
        for (const deal of newDeals) {
          const toClub = nextCareer.clubs[deal.toClubId];
          const fromClub = nextCareer.clubs[deal.fromClubId];
          const player = nextCareer.players[deal.playerId];
          if (player && toClub && fromClub) {
            cpuNotifications.push(
              buildCpuMarketHeadlineNotification({
                id: `dl-deal-${clock.currentDate}-h${clock.currentHour}-${deal.playerId}`,
                date: clock.currentDate,
                matchweek: nextCareer.matchweek,
                playerName: `${player.firstName[0]}. ${player.lastName}`,
                playerId: player.id,
                fromClubName: fromClub.shortName,
                toClubName: toClub.shortName,
                fee: deal.fee,
                isDeadlineHour: true,
              })
            );
          }
        }
      }

      return {
        domainState: {
          ...domainState,
          career: nextCareer,
          maturation: matRes.domainState,
          cpuSummary: {
            ...domainState.cpuSummary,
            cpuTransfersCompleted,
          },
          cpuNotifications,
        },
        events: matRes.events,
      };
    },
  });

  const finalCareerBase = simResult.domainState.career;
  const eventNotifications = simResult.events.map((ev) =>
    mapCalendarEventToInboxMessage(ev, finalCareerBase.matchweek)
  );
  const newNotifications = [
    ...eventNotifications,
    ...simResult.domainState.cpuNotifications,
  ];
  const mergedInbox = mergeActionableInbox(finalCareerBase.inbox, newNotifications, 60);
  const legacyReason = mapStopReasonToLegacyAlert(simResult.stopReason);

  const finalState: CareerState = {
    ...finalCareerBase,
    currentDate: simResult.clock.currentDate,
    calendarClock: {
      currentHour: simResult.clock.currentHour,
      isDeadlineDayActive: simResult.clock.isDeadlineDayActive,
      deadlineHoursRemaining: simResult.clock.deadlineHoursRemaining,
      stepCounter: simResult.clock.stepCounter,
    },
    inbox: mergedInbox,
    lastCalendarAlert:
      legacyReason && simResult.stopEvent
        ? {
            reason: legacyReason,
            title: simResult.stopEvent.title,
            detail: simResult.stopEvent.summary,
            date: simResult.stopEvent.date,
          }
        : finalCareerBase.lastCalendarAlert ?? null,
  };

  return {
    state: finalState,
    clock: simResult.clock,
    daysAdvanced: simResult.daysAdvanced,
    hoursAdvanced: simResult.hoursAdvanced,
    derivedSeed: simResult.derivedSeed,
    stopReason: simResult.stopReason,
    stopEvent: simResult.stopEvent,
    events: simResult.events,
    suggestedActions: simResult.suggestedActions,
    newNotifications,
    cpuSummary: simResult.domainState.cpuSummary,
    negotiations: simResult.domainState.maturation.negotiations,
    scoutAssignments: simResult.domainState.maturation.scoutAssignments,
    medicalTracking: simResult.domainState.maturation.medicalTracking,
  };
}
