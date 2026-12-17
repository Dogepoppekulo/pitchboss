import { describe, expect, it } from 'vitest';
import { createNewCareer } from '../src/career-engine/career-bootstrap';
import { advanceCareerCalendar } from '../src/career-engine/calendar-orchestrator';
import {
  mapCalendarEventToInboxMessage,
  mergeActionableInbox,
} from '../src/core-domain/calendar-notifications';
import { CalendarEvent, CalendarEventType } from '../src/core-domain/calendar-sim';

describe('FC 27 Calendar Orchestrator & Actionable Notifications (Step 3)', () => {
  const baseCareer = createNewCareer('real-club-45', 'Raffaele Palladino', 202627);

  it('produces 100% deterministic CPU matches, standings, fitness, and notifications for the same seed', () => {
    const firstUserLeagueDate =
      baseCareer.fixtures
        .filter(
          (f) =>
            !f.played &&
            (f.homeClubId === baseCareer.userClubId || f.awayClubId === baseCareer.userClubId)
        )
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0]?.scheduledDate ??
      '2026-08-23';

    const prepCareer = {
      ...baseCareer,
      currentDate: firstUserLeagueDate === '2026-08-23' ? '2026-08-19' : baseCareer.currentDate,
    };

    const runA = advanceCareerCalendar(prepCareer, 'TO_NEXT_MATCH', {
      unexpectedEventDailyChance: 0,
      maxIterations: 10,
    });
    const runB = advanceCareerCalendar(prepCareer, 'TO_NEXT_MATCH', {
      unexpectedEventDailyChance: 0,
      maxIterations: 10,
    });

    expect(runA.derivedSeed).toBe(runB.derivedSeed);
    expect(runA.clock).toEqual(runB.clock);
    expect(runA.stopReason).toBe(runB.stopReason);
    expect(runA.cpuSummary).toEqual(runB.cpuSummary);
    expect(runA.newNotifications).toEqual(runB.newNotifications);
    expect(runA.state.leagues[0].standings).toEqual(runB.state.leagues[0].standings);
  }, 15_000);

  it('simulates due CPU fixtures, updates standings, rotates tired CPU clubs, and keeps baselineOvr immutable', () => {
    // Pick an early league matchday where CPU matches are scheduled, ensuring no earlier user match blocks advancement
    const firstCpuLeagueMatch = baseCareer.fixtures
      .filter(
        (f) =>
          !f.played &&
          f.competitionType === 'League' &&
          f.homeClubId !== baseCareer.userClubId &&
          f.awayClubId !== baseCareer.userClubId
      )
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];

    const cpuMatchDate = firstCpuLeagueMatch?.scheduledDate ?? '2026-08-23';
    const [y, m, d] = cpuMatchDate.split('-').map((n) => parseInt(n, 10));
    const dt = new Date(Date.UTC(y, m - 1, d - 1));
    const startDate = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;

    // Make one CPU starter tired to verify rotation
    const cpuClub = Object.values(baseCareer.clubs).find((c) => c.id !== baseCareer.userClubId)!;
    const tiredStarterId = cpuClub.tactics.slots[2]?.playerId;
    const playersCopy = { ...baseCareer.players };
    if (tiredStarterId && playersCopy[tiredStarterId]) {
      playersCopy[tiredStarterId] = { ...playersCopy[tiredStarterId], fitness: 58 };
    }

    const initialBaselines = Object.fromEntries(
      Object.values(playersCopy)
        .slice(0, 40)
        .map((p) => [p.id, p.baselineOvr])
    );

    const startState = {
      ...baseCareer,
      currentDate: startDate,
      fixtures: baseCareer.fixtures.filter(
        (f) =>
          (f.homeClubId !== baseCareer.userClubId && f.awayClubId !== baseCareer.userClubId) ||
          f.scheduledDate > cpuMatchDate
      ),
      players: playersCopy,
    };

    const res = advanceCareerCalendar(startState, 'TO_NEXT_MATCH', {
      unexpectedEventDailyChance: 0,
      maxIterations: 12,
    });

    expect(res.daysAdvanced).toBeGreaterThanOrEqual(1);
    expect(res.cpuSummary.matchesSimulated).toBeGreaterThanOrEqual(1);
    expect(res.cpuSummary.clubsRotated).toBeGreaterThanOrEqual(1);
    for (const [pid, ovr] of Object.entries(initialBaselines)) {
      expect(res.state.players[pid].baselineOvr).toBe(ovr);
    }
  }, 15_000);

  it('enters Deadline Day on 2026-09-01, runs hourly CPU market passes, and emits actionable inbox items', () => {
    const preDeadline = {
      ...baseCareer,
      currentDate: '2026-08-31',
      fixtures: baseCareer.fixtures.filter((f) => f.scheduledDate > '2026-09-05'),
    };

    const enterDl = advanceCareerCalendar(preDeadline, '1_DAY', {
      unexpectedEventDailyChance: 0,
    });
    expect(enterDl.stopReason).toBe('DEADLINE_DAY_START');
    expect(enterDl.clock.isDeadlineDayActive).toBe(true);
    expect(enterDl.clock.deadlineHoursRemaining).toBe(10);
    expect(enterDl.state.calendarClock?.isDeadlineDayActive).toBe(true);

    const dlInbox = enterDl.state.inbox.find((m) => m.eventType === 'DEADLINE_DAY_START');
    expect(dlInbox).toBeDefined();
    expect(dlInbox?.category).toBe('Transfer');
    expect(dlInbox?.targetScreen).toBe('transfers');
    expect(dlInbox?.expiresOnDate).toBe('2026-09-01');
    expect(dlInbox?.expiresAtHour).toBe(23);

    const hourStep = advanceCareerCalendar(enterDl.state, 'DEADLINE_2H', {
      unexpectedEventDailyChance: 0,
    });
    expect(hourStep.hoursAdvanced).toBe(2);
    expect(hourStep.clock.deadlineHoursRemaining).toBe(8);
    expect(Number.isNaN(hourStep.clock.currentHour)).toBe(false);
    expect(Number.isNaN(hourStep.derivedSeed)).toBe(false);
  });

  it('maps all key CalendarEventTypes to structured actionable InboxMessages and deduplicates merges', () => {
    const types: CalendarEventType[] = [
      'MATCH_DAY',
      'TRANSFER_OFFER_RECEIVED',
      'RIVAL_CLUB_HIJACK',
      'SCOUT_REPORT_STAGE',
      'INJURY_OCCURRED',
      'RELAPSE_RISK',
      'BOARD_OBJECTIVE_ALERT',
      'UNEXPECTED_CLUB_EVENT',
      'DEADLINE_DAY_START',
    ];

    const msgs = types.map((t, i) => {
      const ev: CalendarEvent = {
        id: `ev-${i}`,
        type: t,
        priority: t === 'MATCH_DAY' ? 'CRITICAL' : 'HIGH',
        date: '2026-09-01',
        hour: 15,
        title: `Event ${t}`,
        summary: `Summary for ${t}`,
        requiresStop: true,
        entityId: `ent-${i}`,
        metadata: { playerId: 'p-123' },
      };
      return mapCalendarEventToInboxMessage(ev, 4);
    });

    for (const m of msgs) {
      expect(m.title).toBeTruthy();
      expect(m.body).toBeTruthy();
      expect(m.priority).toBeTruthy();
      expect(m.expiresOnDate).toBeTruthy();
      expect(m.targetScreen).toBeTruthy();
      expect(m.actionLabel).toBeTruthy();
      expect(m.playerId).toBe('p-123');
    }

    const merged = mergeActionableInbox(msgs, [msgs[0], msgs[1]], 60);
    expect(merged).toHaveLength(msgs.length);
  });
});
