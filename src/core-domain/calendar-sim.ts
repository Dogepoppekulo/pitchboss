import { addDays, getSeasonEndDate } from './calendar';

export type AdvanceMode =
  | '1_DAY'
  | 'TO_NEXT_MATCH'
  | 'TO_NEXT_EVENT'
  | 'DEADLINE_HOUR'
  | 'DEADLINE_2H';

export type CalendarEventType =
  | 'MATCH_DAY'
  | 'TRANSFER_OFFER_RECEIVED'
  | 'TRANSFER_NEGOTIATION_STAGE'
  | 'RIVAL_CLUB_HIJACK'
  | 'SCOUT_REPORT_STAGE'
  | 'INJURY_OCCURRED'
  | 'INJURY_RECOVERED'
  | 'RELAPSE_RISK'
  | 'BOARD_OBJECTIVE_ALERT'
  | 'UNEXPECTED_CLUB_EVENT'
  | 'DEADLINE_DAY_START'
  | 'DEADLINE_DAY_END'
  | 'SEASON_COMPLETE';

export type StopReason = CalendarEventType | 'MAX_STEPS_REACHED';

export type CalendarEventPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type CalendarQuickActionTarget =
  | 'matchday'
  | 'transfers'
  | 'squad'
  | 'academy'
  | 'notifications'
  | 'office'
  | 'dashboard';

export type CalendarQuickActionType =
  | 'PLAY_MATCH'
  | 'REVIEW_OFFER'
  | 'RESPOND_NEGOTIATION'
  | 'COUNTER_HIJACK'
  | 'VIEW_SCOUT_REPORT'
  | 'MANAGE_INJURY'
  | 'REVIEW_BOARD_ALERT'
  | 'HANDLE_CLUB_EVENT'
  | 'ENTER_DEADLINE_DAY'
  | 'START_NEXT_SEASON';

export interface CalendarQuickAction {
  id: string;
  label: string;
  targetScreen: CalendarQuickActionTarget;
  actionType: CalendarQuickActionType;
  entityId?: string;
}

export interface CalendarEvent {
  id: string;
  type: CalendarEventType;
  priority: CalendarEventPriority;
  date: string;
  hour: number;
  title: string;
  summary: string;
  requiresStop: boolean;
  entityId?: string;
  quickAction?: CalendarQuickAction;
  metadata?: Record<string, string | number | boolean>;
}

export interface CalendarSimClock {
  season: number;
  currentDate: string;
  currentHour: number;
  isDeadlineDayActive: boolean;
  deadlineHoursRemaining: number;
  stepCounter: number;
}

export interface ScheduledMatchSlot {
  fixtureId: string;
  date: string;
  opponentName: string;
  competitionLabel?: string;
  isFirstTeam?: boolean;
}

export interface ScheduledCalendarTrigger {
  id: string;
  date: string;
  hour?: number;
  type: CalendarEventType;
  priority?: CalendarEventPriority;
  title: string;
  summary: string;
  requiresStop?: boolean;
  entityId?: string;
  quickAction?: CalendarQuickAction;
  metadata?: Record<string, string | number | boolean>;
}

export interface CalendarRng {
  nextFloat: () => number;
  nextInt: (min: number, max: number) => number;
  chance: (probability: number) => boolean;
  pick: <T>(items: readonly T[]) => T;
}

export interface CalendarStepTickContext<TState = undefined> {
  clock: CalendarSimClock;
  stepSeed: number;
  rng: CalendarRng;
  domainState: TState;
  isDeadlineHour: boolean;
}

export interface CalendarTickHookResult<TState = undefined> {
  domainState: TState;
  events: CalendarEvent[];
}

export type CalendarTickHook<TState = undefined> = (
  ctx: CalendarStepTickContext<TState>
) => CalendarTickHookResult<TState>;

export interface AdvanceCalendarInput<TState = undefined> {
  baseSeed: number;
  clock: CalendarSimClock;
  mode: AdvanceMode;
  userMatches?: readonly ScheduledMatchSlot[];
  scheduledTriggers?: readonly ScheduledCalendarTrigger[];
  highPriorityStops?: readonly CalendarEventType[];
  maxIterations?: number;
  domainState?: TState;
  onDailyTick?: CalendarTickHook<TState>;
  onDeadlineHourTick?: CalendarTickHook<TState>;
}

export interface AdvanceStepResult<TState = undefined> {
  clock: CalendarSimClock;
  domainState: TState;
  daysAdvanced: number;
  hoursAdvanced: number;
  derivedSeed: number;
  stopReason: StopReason | null;
  stopEvent: CalendarEvent | null;
  events: CalendarEvent[];
  suggestedActions: CalendarQuickAction[];
}

export const NORMAL_DAY_HOUR = 9;
export const DEADLINE_START_HOUR = 13;
export const DEADLINE_END_HOUR = 23;
export const DEADLINE_TOTAL_HOURS = 10;

export const DEFAULT_HIGH_PRIORITY_STOPS: readonly CalendarEventType[] = [
  'MATCH_DAY',
  'TRANSFER_OFFER_RECEIVED',
  'RIVAL_CLUB_HIJACK',
  'INJURY_OCCURRED',
  'RELAPSE_RISK',
  'BOARD_OBJECTIVE_ALERT',
  'UNEXPECTED_CLUB_EVENT',
  'DEADLINE_DAY_START',
  'DEADLINE_DAY_END',
  'SEASON_COMPLETE',
];

const PRIORITY_WEIGHT: Record<CalendarEventPriority, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

const DEFAULT_PRIORITY_BY_TYPE: Record<CalendarEventType, CalendarEventPriority> = {
  MATCH_DAY: 'CRITICAL',
  SEASON_COMPLETE: 'CRITICAL',
  DEADLINE_DAY_START: 'HIGH',
  DEADLINE_DAY_END: 'HIGH',
  TRANSFER_OFFER_RECEIVED: 'HIGH',
  RIVAL_CLUB_HIJACK: 'HIGH',
  INJURY_OCCURRED: 'HIGH',
  RELAPSE_RISK: 'HIGH',
  BOARD_OBJECTIVE_ALERT: 'HIGH',
  UNEXPECTED_CLUB_EVENT: 'HIGH',
  TRANSFER_NEGOTIATION_STAGE: 'MEDIUM',
  SCOUT_REPORT_STAGE: 'MEDIUM',
  INJURY_RECOVERED: 'MEDIUM',
};

export function isDeadlineDayDate(isoDate: string): boolean {
  const mmDd = isoDate.slice(5, 10);
  return mmDd === '09-01' || mmDd === '02-01';
}

export function getDeadlineWindowLabel(isoDate: string): 'SUMMER' | 'WINTER' | null {
  const mmDd = isoDate.slice(5, 10);
  if (mmDd === '09-01') return 'SUMMER';
  if (mmDd === '02-01') return 'WINTER';
  return null;
}

export function createInitialCalendarClock(
  season: number,
  currentDate: string
): CalendarSimClock {
  const deadline = isDeadlineDayDate(currentDate);
  return {
    season,
    currentDate,
    currentHour: deadline ? DEADLINE_START_HOUR : NORMAL_DAY_HOUR,
    isDeadlineDayActive: deadline,
    deadlineHoursRemaining: deadline ? DEADLINE_TOTAL_HOURS : 0,
    stepCounter: 0,
  };
}

/**
 * Deterministic 32-bit seed derived from baseSeed, date, hour, stepIndex, and optional salt.
 * Uses FNV-1a followed by a Murmur3/SplitMix finalizer avalanche.
 */
export function deriveCalendarStepSeed(
  baseSeed: number,
  isoDate: string,
  hour: number,
  stepIndex: number,
  salt = 'calendar'
): number {
  const safeBase = Number.isFinite(baseSeed) ? baseSeed >>> 0 : 1;
  const safeHour = Number.isFinite(hour) ? hour | 0 : 0;
  const safeStep = Number.isFinite(stepIndex) ? stepIndex | 0 : 0;
  const key = `${safeBase}|${isoDate}|${safeHour}|${safeStep}|${salt}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  const seed = h >>> 0;
  return seed === 0 ? 0x6d2b79f5 : seed;
}

/**
 * Deterministic Mulberry32 PRNG matching the repository's core PRNG.
 */
export function createCalendarRng(seed: number): CalendarRng {
  let state = seed >>> 0;
  if (state === 0) state = 0x6d2b79f5;

  const nextFloat = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextInt = (min: number, max: number): number => {
    if (max <= min) return min;
    return Math.floor(nextFloat() * (max - min + 1)) + min;
  };

  const chance = (probability: number): boolean => {
    return nextFloat() < probability;
  };

  const pick = <T>(items: readonly T[]): T => {
    return items[Math.floor(nextFloat() * items.length)];
  };

  return { nextFloat, nextInt, chance, pick };
}

function defaultActionForEvent(ev: {
  id: string;
  type: CalendarEventType;
  entityId?: string;
}): CalendarQuickAction | undefined {
  switch (ev.type) {
    case 'MATCH_DAY':
      return {
        id: `qa-${ev.id}`,
        label: 'Play Match',
        targetScreen: 'matchday',
        actionType: 'PLAY_MATCH',
        entityId: ev.entityId,
      };
    case 'TRANSFER_OFFER_RECEIVED':
      return {
        id: `qa-${ev.id}`,
        label: 'Review Offer',
        targetScreen: 'transfers',
        actionType: 'REVIEW_OFFER',
        entityId: ev.entityId,
      };
    case 'TRANSFER_NEGOTIATION_STAGE':
      return {
        id: `qa-${ev.id}`,
        label: 'Respond Negotiation',
        targetScreen: 'transfers',
        actionType: 'RESPOND_NEGOTIATION',
        entityId: ev.entityId,
      };
    case 'RIVAL_CLUB_HIJACK':
      return {
        id: `qa-${ev.id}`,
        label: 'Counter Hijack',
        targetScreen: 'transfers',
        actionType: 'COUNTER_HIJACK',
        entityId: ev.entityId,
      };
    case 'SCOUT_REPORT_STAGE':
      return {
        id: `qa-${ev.id}`,
        label: 'View Scout Report',
        targetScreen: 'transfers',
        actionType: 'VIEW_SCOUT_REPORT',
        entityId: ev.entityId,
      };
    case 'INJURY_OCCURRED':
    case 'RELAPSE_RISK':
      return {
        id: `qa-${ev.id}`,
        label: 'Manage Squad',
        targetScreen: 'squad',
        actionType: 'MANAGE_INJURY',
        entityId: ev.entityId,
      };
    case 'BOARD_OBJECTIVE_ALERT':
      return {
        id: `qa-${ev.id}`,
        label: 'View Notifications',
        targetScreen: 'notifications',
        actionType: 'REVIEW_BOARD_ALERT',
        entityId: ev.entityId,
      };
    case 'UNEXPECTED_CLUB_EVENT':
      return {
        id: `qa-${ev.id}`,
        label: 'Handle Club Event',
        targetScreen: 'notifications',
        actionType: 'HANDLE_CLUB_EVENT',
        entityId: ev.entityId,
      };
    case 'DEADLINE_DAY_START':
      return {
        id: `qa-${ev.id}`,
        label: 'Enter Deadline Day',
        targetScreen: 'transfers',
        actionType: 'ENTER_DEADLINE_DAY',
        entityId: ev.entityId,
      };
    case 'SEASON_COMPLETE':
      return {
        id: `qa-${ev.id}`,
        label: 'Start Next Season',
        targetScreen: 'dashboard',
        actionType: 'START_NEXT_SEASON',
        entityId: ev.entityId,
      };
    default:
      return undefined;
  }
}

function materializeTrigger(
  trigger: ScheduledCalendarTrigger,
  date: string,
  hour: number,
  highPrioritySet: ReadonlySet<CalendarEventType>
): CalendarEvent {
  const priority = trigger.priority ?? DEFAULT_PRIORITY_BY_TYPE[trigger.type];
  const requiresStop = trigger.requiresStop ?? highPrioritySet.has(trigger.type);
  return {
    id: trigger.id,
    type: trigger.type,
    priority,
    date,
    hour,
    title: trigger.title,
    summary: trigger.summary,
    requiresStop,
    entityId: trigger.entityId,
    quickAction: trigger.quickAction ?? defaultActionForEvent(trigger),
    metadata: trigger.metadata ? { ...trigger.metadata } : undefined,
  };
}

function sortEventsByPriority(events: readonly CalendarEvent[]): CalendarEvent[] {
  return [...events].sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]);
}

function collectSuggestedActions(events: readonly CalendarEvent[]): CalendarQuickAction[] {
  const ordered = sortEventsByPriority(events);
  const seen = new Set<string>();
  const actions: CalendarQuickAction[] = [];
  for (const ev of ordered) {
    const action = ev.quickAction ?? defaultActionForEvent(ev);
    if (!action) continue;
    const dedupeKey = `${action.actionType}|${action.targetScreen}|${action.entityId ?? ''}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    actions.push(action);
  }
  return actions;
}

function buildMatchDayEvent(match: ScheduledMatchSlot, date: string, hour: number): CalendarEvent {
  const id = `match-${match.fixtureId}`;
  return {
    id,
    type: 'MATCH_DAY',
    priority: 'CRITICAL',
    date,
    hour,
    title: `Matchday: vs ${match.opponentName}`,
    summary: match.competitionLabel
      ? `${match.competitionLabel} fixture vs ${match.opponentName} is ready for kick-off.`
      : `Fixture vs ${match.opponentName} is ready for kick-off.`,
    requiresStop: true,
    entityId: match.fixtureId,
    quickAction: defaultActionForEvent({ id, type: 'MATCH_DAY', entityId: match.fixtureId }),
  };
}

function findDueMatch(
  matches: readonly ScheduledMatchSlot[],
  onOrBeforeDate: string,
  exactDateOnly: boolean
): ScheduledMatchSlot | undefined {
  const firstTeam = matches.filter(
    (m) =>
      m.isFirstTeam !== false &&
      (exactDateOnly ? m.date === onOrBeforeDate : m.date <= onOrBeforeDate)
  );
  if (firstTeam.length === 0) return undefined;
  return [...firstTeam].sort((a, b) => a.date.localeCompare(b.date))[0];
}

/**
 * Pure, deterministic FC 27-style Career Calendar Advancement engine.
 * Supports 1-day, To Next Match, To Next Event, and hourly Deadline Day modes.
 */
export function advanceCalendarStep<TState = undefined>(
  input: AdvanceCalendarInput<TState>
): AdvanceStepResult<TState> {
  const userMatches = input.userMatches ?? [];
  const scheduledTriggers = input.scheduledTriggers ?? [];
  const highPrioritySet = new Set<CalendarEventType>(
    input.highPriorityStops ?? DEFAULT_HIGH_PRIORITY_STOPS
  );
  const maxIterations = Math.max(1, Math.floor(input.maxIterations ?? 120));

  let workingClock: CalendarSimClock = { ...input.clock };
  let workingDomain = input.domainState as TState;
  let daysAdvanced = 0;
  let hoursAdvanced = 0;
  let derivedSeed = deriveCalendarStepSeed(
    input.baseSeed,
    workingClock.currentDate,
    workingClock.currentHour,
    workingClock.stepCounter,
    'preflight'
  );

  const accumulatedEvents: CalendarEvent[] = [];
  let stopReason: StopReason | null = null;
  let stopEvent: CalendarEvent | null = null;

  // Pre-flight guard: refuse to skip an unplayed first-team match already due
  if (!workingClock.isDeadlineDayActive) {
    const dueNow = findDueMatch(userMatches, workingClock.currentDate, false);
    if (dueNow) {
      const ev = buildMatchDayEvent(dueNow, workingClock.currentDate, workingClock.currentHour);
      return {
        clock: workingClock,
        domainState: workingDomain,
        daysAdvanced: 0,
        hoursAdvanced: 0,
        derivedSeed,
        stopReason: 'MATCH_DAY',
        stopEvent: ev,
        events: [ev],
        suggestedActions: collectSuggestedActions([ev]),
      };
    }

    const seasonEndDate = getSeasonEndDate(workingClock.season);
    const hasRemainingMatches = userMatches.some((m) => m.isFirstTeam !== false);
    if (workingClock.currentDate >= seasonEndDate && !hasRemainingMatches) {
      const id = `season-end-${workingClock.season}`;
      const ev: CalendarEvent = {
        id,
        type: 'SEASON_COMPLETE',
        priority: 'CRITICAL',
        date: workingClock.currentDate,
        hour: workingClock.currentHour,
        title: `Season ${workingClock.season} Complete`,
        summary: `Sporting year ${workingClock.season} has concluded on 30 June.`,
        requiresStop: true,
        quickAction: defaultActionForEvent({ id, type: 'SEASON_COMPLETE' }),
      };
      return {
        clock: workingClock,
        domainState: workingDomain,
        daysAdvanced: 0,
        hoursAdvanced: 0,
        derivedSeed,
        stopReason: 'SEASON_COMPLETE',
        stopEvent: ev,
        events: [ev],
        suggestedActions: collectSuggestedActions([ev]),
      };
    }
  }

  // ── DEADLINE DAY HOURLY COUNTDOWN PATH ────────────────────────────────────
  if (workingClock.isDeadlineDayActive) {
    const remainingHours = Math.max(1, workingClock.deadlineHoursRemaining);
    const hourlyCap =
      input.mode === 'DEADLINE_HOUR'
        ? 1
        : input.mode === 'DEADLINE_2H'
          ? Math.min(2, remainingHours)
          : Math.min(maxIterations, remainingHours);

    for (let i = 0; i < hourlyCap; i++) {
      const nextHour = workingClock.currentHour + 1;
      const nextRemaining = Math.max(0, workingClock.deadlineHoursRemaining - 1);
      const nextStepCounter = workingClock.stepCounter + 1;
      hoursAdvanced += 1;

      derivedSeed = deriveCalendarStepSeed(
        input.baseSeed,
        workingClock.currentDate,
        nextHour,
        nextStepCounter,
        'deadline-hour'
      );
      const rng = createCalendarRng(derivedSeed);

      workingClock = {
        ...workingClock,
        currentHour: nextHour,
        deadlineHoursRemaining: nextRemaining,
        stepCounter: nextStepCounter,
      };

      const tickEvents: CalendarEvent[] = [];
      for (const trig of scheduledTriggers) {
        if (
          trig.date === workingClock.currentDate &&
          (trig.hour === undefined || trig.hour === nextHour)
        ) {
          tickEvents.push(
            materializeTrigger(trig, workingClock.currentDate, nextHour, highPrioritySet)
          );
        }
      }

      if (input.onDeadlineHourTick) {
        const hookRes = input.onDeadlineHourTick({
          clock: workingClock,
          stepSeed: derivedSeed,
          rng,
          domainState: workingDomain,
          isDeadlineHour: true,
        });
        workingDomain = hookRes.domainState;
        tickEvents.push(...hookRes.events);
      }

      if (nextRemaining === 0 || nextHour >= DEADLINE_END_HOUR) {
        const windowLabel = getDeadlineWindowLabel(workingClock.currentDate) ?? 'SUMMER';
        const endId = `deadline-end-${workingClock.currentDate}`;
        const endEvent: CalendarEvent = {
          id: endId,
          type: 'DEADLINE_DAY_END',
          priority: 'HIGH',
          date: workingClock.currentDate,
          hour: nextHour,
          title: `${windowLabel === 'WINTER' ? 'Winter' : 'Summer'} Transfer Window Closed`,
          summary: 'The final Deadline Day hour has expired. Pending unsigned deals have lapsed.',
          requiresStop: true,
          metadata: { window: windowLabel },
        };
        tickEvents.push(endEvent);

        const sortedEnd = sortEventsByPriority(tickEvents);
        accumulatedEvents.push(...sortedEnd);

        const rolledDate = addDays(workingClock.currentDate, 1);
        daysAdvanced += 1;
        workingClock = {
          ...workingClock,
          currentDate: rolledDate,
          currentHour: NORMAL_DAY_HOUR,
          isDeadlineDayActive: false,
          deadlineHoursRemaining: 0,
        };

        stopReason = 'DEADLINE_DAY_END';
        stopEvent = endEvent;
        break;
      }

      const sortedTick = sortEventsByPriority(tickEvents);
      accumulatedEvents.push(...sortedTick);

      const highStop = sortedTick.find(
        (ev) => ev.requiresStop || highPrioritySet.has(ev.type)
      );
      if (highStop) {
        stopReason = highStop.type;
        stopEvent = highStop;
        break;
      }
      if (input.mode === 'TO_NEXT_EVENT' && sortedTick.length > 0) {
        stopReason = sortedTick[0].type;
        stopEvent = sortedTick[0];
        break;
      }
    }

    return {
      clock: workingClock,
      domainState: workingDomain,
      daysAdvanced,
      hoursAdvanced,
      derivedSeed,
      stopReason,
      stopEvent,
      events: accumulatedEvents,
      suggestedActions: collectSuggestedActions(accumulatedEvents),
    };
  }

  // ── NORMAL DAILY PATH ─────────────────────────────────────────────────────
  const dailyCap =
    input.mode === '1_DAY' ||
    input.mode === 'DEADLINE_HOUR' ||
    input.mode === 'DEADLINE_2H'
      ? 1
      : maxIterations;

  const seasonEndDate = getSeasonEndDate(workingClock.season);

  for (let i = 0; i < dailyCap; i++) {
    const nextDate = addDays(workingClock.currentDate, 1);
    const nextStepCounter = workingClock.stepCounter + 1;
    daysAdvanced += 1;

    if (isDeadlineDayDate(nextDate)) {
      const windowLabel = getDeadlineWindowLabel(nextDate) ?? 'SUMMER';
      derivedSeed = deriveCalendarStepSeed(
        input.baseSeed,
        nextDate,
        DEADLINE_START_HOUR,
        nextStepCounter,
        'deadline-start'
      );
      workingClock = {
        ...workingClock,
        currentDate: nextDate,
        currentHour: DEADLINE_START_HOUR,
        isDeadlineDayActive: true,
        deadlineHoursRemaining: DEADLINE_TOTAL_HOURS,
        stepCounter: nextStepCounter,
      };

      const startId = `deadline-start-${nextDate}`;
      const startEvent: CalendarEvent = {
        id: startId,
        type: 'DEADLINE_DAY_START',
        priority: 'HIGH',
        date: nextDate,
        hour: DEADLINE_START_HOUR,
        title: `${windowLabel === 'WINTER' ? 'Winter' : 'Summer'} Transfer Deadline Day`,
        summary: `${DEADLINE_TOTAL_HOURS} hours remaining until the window slams shut.`,
        requiresStop: true,
        quickAction: defaultActionForEvent({ id: startId, type: 'DEADLINE_DAY_START' }),
        metadata: { window: windowLabel, hoursRemaining: DEADLINE_TOTAL_HOURS },
      };

      const tickEvents: CalendarEvent[] = [startEvent];
      for (const trig of scheduledTriggers) {
        if (
          trig.date === nextDate &&
          (trig.hour === undefined || trig.hour === DEADLINE_START_HOUR)
        ) {
          tickEvents.push(
            materializeTrigger(trig, nextDate, DEADLINE_START_HOUR, highPrioritySet)
          );
        }
      }

      const sorted = sortEventsByPriority(tickEvents);
      accumulatedEvents.push(...sorted);
      stopReason = 'DEADLINE_DAY_START';
      stopEvent = startEvent;
      break;
    }

    derivedSeed = deriveCalendarStepSeed(
      input.baseSeed,
      nextDate,
      NORMAL_DAY_HOUR,
      nextStepCounter,
      'day'
    );
    const rng = createCalendarRng(derivedSeed);

    workingClock = {
      ...workingClock,
      currentDate: nextDate,
      currentHour: NORMAL_DAY_HOUR,
      isDeadlineDayActive: false,
      deadlineHoursRemaining: 0,
      stepCounter: nextStepCounter,
    };

    const tickEvents: CalendarEvent[] = [];

    const dueMatch = findDueMatch(userMatches, nextDate, true);
    if (dueMatch) {
      tickEvents.push(buildMatchDayEvent(dueMatch, nextDate, NORMAL_DAY_HOUR));
    }

    for (const trig of scheduledTriggers) {
      if (trig.date === nextDate) {
        tickEvents.push(
          materializeTrigger(trig, nextDate, trig.hour ?? NORMAL_DAY_HOUR, highPrioritySet)
        );
      }
    }

    if (input.onDailyTick) {
      const hookRes = input.onDailyTick({
        clock: workingClock,
        stepSeed: derivedSeed,
        rng,
        domainState: workingDomain,
        isDeadlineHour: false,
      });
      workingDomain = hookRes.domainState;
      tickEvents.push(...hookRes.events);
    }

    const unplayedAfterToday = userMatches.some(
      (m) => m.isFirstTeam !== false && m.date > nextDate
    );
    if (nextDate >= seasonEndDate && !dueMatch && !unplayedAfterToday) {
      const endId = `season-end-${workingClock.season}`;
      tickEvents.push({
        id: endId,
        type: 'SEASON_COMPLETE',
        priority: 'CRITICAL',
        date: nextDate,
        hour: NORMAL_DAY_HOUR,
        title: `Season ${workingClock.season} Complete`,
        summary: `Sporting year ${workingClock.season} has concluded on 30 June.`,
        requiresStop: true,
        quickAction: defaultActionForEvent({ id: endId, type: 'SEASON_COMPLETE' }),
      });
    }

    const sortedTick = sortEventsByPriority(tickEvents);
    accumulatedEvents.push(...sortedTick);

    const highStop = sortedTick.find(
      (ev) => ev.requiresStop || highPrioritySet.has(ev.type)
    );
    if (highStop) {
      stopReason = highStop.type;
      stopEvent = highStop;
      break;
    }

    if (input.mode === 'TO_NEXT_EVENT' && sortedTick.length > 0) {
      stopReason = sortedTick[0].type;
      stopEvent = sortedTick[0];
      break;
    }
  }

  if (
    stopReason === null &&
    (input.mode === 'TO_NEXT_MATCH' || input.mode === 'TO_NEXT_EVENT')
  ) {
    stopReason = 'MAX_STEPS_REACHED';
  }

  return {
    clock: workingClock,
    domainState: workingDomain,
    daysAdvanced,
    hoursAdvanced,
    derivedSeed,
    stopReason,
    stopEvent,
    events: accumulatedEvents,
    suggestedActions: collectSuggestedActions(accumulatedEvents),
  };
}
