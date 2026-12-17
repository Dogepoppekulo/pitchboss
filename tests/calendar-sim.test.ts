import { describe, expect, it } from 'vitest';
import {
  CalendarEvent,
  CalendarSimClock,
  DEADLINE_START_HOUR,
  DEADLINE_TOTAL_HOURS,
  NORMAL_DAY_HOUR,
  ScheduledCalendarTrigger,
  ScheduledMatchSlot,
  advanceCalendarStep,
  createInitialCalendarClock,
  deriveCalendarStepSeed,
} from '../src/core-domain/calendar-sim';

describe('FC 27 Deterministic Calendar Advancement (calendar-sim)', () => {
  it('produces 100% identical outputs for the same seed and different seeds on different baseSeed', () => {
    const clock = createInitialCalendarClock(1, '2026-08-10');
    const matches: ScheduledMatchSlot[] = [
      {
        fixtureId: 'fix-1',
        date: '2026-08-16',
        opponentName: 'Inter',
        competitionLabel: 'Serie A',
      },
    ];

    const hook = ({ clock: clk, rng, domainState }: {
      clock: CalendarSimClock;
      rng: { nextInt: (min: number, max: number) => number; chance: (p: number) => boolean };
      domainState: number[];
    }) => {
      const roll = rng.nextInt(1, 100);
      const events: CalendarEvent[] = [];
      if (roll <= 35) {
        events.push({
          id: `scout-${clk.currentDate}`,
          type: 'SCOUT_REPORT_STAGE',
          priority: 'MEDIUM',
          date: clk.currentDate,
          hour: clk.currentHour,
          title: 'Scout Update',
          summary: `Report stage roll ${roll}`,
          requiresStop: false,
        });
      }
      return { domainState: [...domainState, roll], events };
    };

    const runA = advanceCalendarStep<number[]>({
      baseSeed: 98765,
      clock,
      mode: 'TO_NEXT_MATCH',
      userMatches: matches,
      domainState: [],
      onDailyTick: hook,
    });
    const runB = advanceCalendarStep<number[]>({
      baseSeed: 98765,
      clock,
      mode: 'TO_NEXT_MATCH',
      userMatches: matches,
      domainState: [],
      onDailyTick: hook,
    });

    expect(runA).toEqual(runB);
    expect(runA.stopReason).toBe('MATCH_DAY');
    expect(runA.daysAdvanced).toBe(6);

    const seedA = deriveCalendarStepSeed(98765, '2026-08-11', 9, 1);
    const seedB = deriveCalendarStepSeed(12345, '2026-08-11', 9, 1);
    expect(seedA).not.toBe(seedB);
    expect(Number.isFinite(seedA)).toBe(true);
    expect(Number.isNaN(seedA)).toBe(false);
  });

  it('advances 1_DAY quietly and stops on MATCH_DAY without skipping an already-due match', () => {
    const clock = createInitialCalendarClock(1, '2026-08-14');
    const matches: ScheduledMatchSlot[] = [
      { fixtureId: 'fix-m1', date: '2026-08-17', opponentName: 'AC Milan' },
    ];

    const day1 = advanceCalendarStep({
      baseSeed: 1001,
      clock,
      mode: '1_DAY',
      userMatches: matches,
    });
    expect(day1.daysAdvanced).toBe(1);
    expect(day1.hoursAdvanced).toBe(0);
    expect(day1.clock.currentDate).toBe('2026-08-15');
    expect(day1.clock.currentHour).toBe(NORMAL_DAY_HOUR);
    expect(day1.stopReason).toBeNull();
    // Input clock remains immutable
    expect(clock.currentDate).toBe('2026-08-14');

    const toMatch = advanceCalendarStep({
      baseSeed: 1001,
      clock: day1.clock,
      mode: 'TO_NEXT_MATCH',
      userMatches: matches,
    });
    expect(toMatch.daysAdvanced).toBe(2);
    expect(toMatch.clock.currentDate).toBe('2026-08-17');
    expect(toMatch.stopReason).toBe('MATCH_DAY');
    expect(toMatch.suggestedActions[0]?.actionType).toBe('PLAY_MATCH');

    // Calling again on the same unplayed matchday must refuse to skip
    const blocked = advanceCalendarStep({
      baseSeed: 1001,
      clock: toMatch.clock,
      mode: '1_DAY',
      userMatches: matches,
    });
    expect(blocked.daysAdvanced).toBe(0);
    expect(blocked.stopReason).toBe('MATCH_DAY');
  });

  it('halts TO_NEXT_MATCH immediately on high-priority stop conditions before match day', () => {
    const highStopTypes = [
      'INJURY_OCCURRED',
      'TRANSFER_OFFER_RECEIVED',
      'RIVAL_CLUB_HIJACK',
      'RELAPSE_RISK',
      'BOARD_OBJECTIVE_ALERT',
      'UNEXPECTED_CLUB_EVENT',
    ] as const;

    const matches: ScheduledMatchSlot[] = [
      { fixtureId: 'fix-next', date: '2026-08-20', opponentName: 'Napoli' },
    ];

    for (const evType of highStopTypes) {
      const clock = createInitialCalendarClock(1, '2026-08-10');
      const triggers: ScheduledCalendarTrigger[] = [
        {
          id: `trig-${evType}`,
          date: '2026-08-13',
          type: evType,
          title: `Alert ${evType}`,
          summary: `Triggered ${evType}`,
          entityId: 'ent-1',
        },
      ];

      const res = advanceCalendarStep({
        baseSeed: 4242,
        clock,
        mode: 'TO_NEXT_MATCH',
        userMatches: matches,
        scheduledTriggers: triggers,
      });

      expect(res.stopReason).toBe(evType);
      expect(res.clock.currentDate).toBe('2026-08-13');
      expect(res.daysAdvanced).toBe(3);
      expect(res.suggestedActions.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('stops TO_NEXT_EVENT on medium-priority events while TO_NEXT_MATCH continues to MATCH_DAY', () => {
    const clock = createInitialCalendarClock(1, '2026-08-10');
    const matches: ScheduledMatchSlot[] = [
      { fixtureId: 'fix-10', date: '2026-08-16', opponentName: 'Roma' },
    ];
    const triggers: ScheduledCalendarTrigger[] = [
      {
        id: 'scout-1',
        date: '2026-08-12',
        type: 'SCOUT_REPORT_STAGE',
        title: 'Scout Report Ready',
        summary: 'Stage 2 tactical fit complete.',
      },
      {
        id: 'neg-1',
        date: '2026-08-13',
        type: 'TRANSFER_NEGOTIATION_STAGE',
        title: 'Club Talks',
        summary: 'Counter-offer pending review.',
      },
      {
        id: 'rec-1',
        date: '2026-08-14',
        type: 'INJURY_RECOVERED',
        title: 'Back in Training',
        summary: 'Player cleared for light training.',
      },
    ];

    const nextEventRes = advanceCalendarStep({
      baseSeed: 555,
      clock,
      mode: 'TO_NEXT_EVENT',
      userMatches: matches,
      scheduledTriggers: triggers,
    });
    expect(nextEventRes.stopReason).toBe('SCOUT_REPORT_STAGE');
    expect(nextEventRes.clock.currentDate).toBe('2026-08-12');

    const toMatchRes = advanceCalendarStep({
      baseSeed: 555,
      clock,
      mode: 'TO_NEXT_MATCH',
      userMatches: matches,
      scheduledTriggers: triggers,
    });
    expect(toMatchRes.stopReason).toBe('MATCH_DAY');
    expect(toMatchRes.clock.currentDate).toBe('2026-08-16');
    expect(toMatchRes.events.some((e) => e.type === 'SCOUT_REPORT_STAGE')).toBe(true);
    expect(toMatchRes.events.some((e) => e.type === 'TRANSFER_NEGOTIATION_STAGE')).toBe(true);
    expect(toMatchRes.events.some((e) => e.type === 'INJURY_RECOVERED')).toBe(true);
  });

  it('manages Summer & Winter Deadline Day hourly countdown, early high-priority stop, and end rollover', () => {
    // 1. Entering Summer Deadline Day (2026-09-01)
    const preSummer = createInitialCalendarClock(1, '2026-08-31');
    const enterSummer = advanceCalendarStep({
      baseSeed: 777,
      clock: preSummer,
      mode: 'TO_NEXT_MATCH',
      userMatches: [{ fixtureId: 'fix-sep', date: '2026-09-05', opponentName: 'Lazio' }],
    });
    expect(enterSummer.stopReason).toBe('DEADLINE_DAY_START');
    expect(enterSummer.clock.currentDate).toBe('2026-09-01');
    expect(enterSummer.clock.isDeadlineDayActive).toBe(true);
    expect(enterSummer.clock.currentHour).toBe(DEADLINE_START_HOUR);
    expect(enterSummer.clock.deadlineHoursRemaining).toBe(DEADLINE_TOTAL_HOURS);

    // 2. DEADLINE_HOUR advances exactly 1 hour
    const plus1h = advanceCalendarStep({
      baseSeed: 777,
      clock: enterSummer.clock,
      mode: 'DEADLINE_HOUR',
    });
    expect(plus1h.hoursAdvanced).toBe(1);
    expect(plus1h.daysAdvanced).toBe(0);
    expect(plus1h.clock.currentHour).toBe(14);
    expect(plus1h.clock.deadlineHoursRemaining).toBe(9);
    expect(plus1h.stopReason).toBeNull();

    // 3. DEADLINE_2H advances 2h normally, but halts early at +1h on high-priority trigger
    const plus2hEarly = advanceCalendarStep({
      baseSeed: 777,
      clock: plus1h.clock,
      mode: 'DEADLINE_2H',
      scheduledTriggers: [
        {
          id: 'hijack-15',
          date: '2026-09-01',
          hour: 15,
          type: 'RIVAL_CLUB_HIJACK',
          title: 'Rival Hijack!',
          summary: 'Rival matched release clause.',
        },
      ],
    });
    expect(plus2hEarly.hoursAdvanced).toBe(1);
    expect(plus2hEarly.clock.currentHour).toBe(15);
    expect(plus2hEarly.clock.deadlineHoursRemaining).toBe(8);
    expect(plus2hEarly.stopReason).toBe('RIVAL_CLUB_HIJACK');

    // 4. Advance remaining 8 hours -> DEADLINE_DAY_END and roll to 2026-09-02 09:00
    let cursor = plus2hEarly.clock;
    for (let i = 0; i < 3; i++) {
      const step2h = advanceCalendarStep({
        baseSeed: 777,
        clock: cursor,
        mode: 'DEADLINE_2H',
      });
      expect(step2h.hoursAdvanced).toBe(2);
      cursor = step2h.clock;
    }
    expect(cursor.deadlineHoursRemaining).toBe(2);

    const final2h = advanceCalendarStep({
      baseSeed: 777,
      clock: cursor,
      mode: 'DEADLINE_2H',
    });
    expect(final2h.stopReason).toBe('DEADLINE_DAY_END');
    expect(final2h.clock.isDeadlineDayActive).toBe(false);
    expect(final2h.clock.deadlineHoursRemaining).toBe(0);
    expect(final2h.clock.currentDate).toBe('2026-09-02');
    expect(final2h.clock.currentHour).toBe(NORMAL_DAY_HOUR);

    // 5. Winter Deadline Day (2027-02-01)
    const preWinter = createInitialCalendarClock(1, '2027-01-31');
    const enterWinter = advanceCalendarStep({
      baseSeed: 777,
      clock: preWinter,
      mode: '1_DAY',
    });
    expect(enterWinter.stopReason).toBe('DEADLINE_DAY_START');
    expect(enterWinter.clock.currentDate).toBe('2027-02-01');
    expect(enterWinter.clock.isDeadlineDayActive).toBe(true);
    expect(enterWinter.events[0]?.metadata?.window).toBe('WINTER');
  });

  it('emits SEASON_COMPLETE on June 30 when no first-team matches remain and never produces NaN', () => {
    const june29 = createInitialCalendarClock(1, '2027-06-29');
    const res = advanceCalendarStep({
      baseSeed: 321,
      clock: june29,
      mode: 'TO_NEXT_MATCH',
      userMatches: [],
    });

    expect(res.stopReason).toBe('SEASON_COMPLETE');
    expect(res.clock.currentDate).toBe('2027-06-30');
    expect(res.daysAdvanced).toBe(1);
    expect(Number.isNaN(res.clock.currentHour)).toBe(false);
    expect(Number.isNaN(res.clock.deadlineHoursRemaining)).toBe(false);
    expect(Number.isNaN(res.derivedSeed)).toBe(false);
    expect(res.suggestedActions[0]?.actionType).toBe('START_NEXT_SEASON');
  });
});
