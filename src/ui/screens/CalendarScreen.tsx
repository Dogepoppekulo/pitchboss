import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Coins,
  GraduationCap,
  Shield,
  Trophy,
  Users,
} from 'lucide-react';
import {
  addDays,
  formatCalendarDate,
  formatShortCalendarDate,
  getSeasonEndDate,
  isTransferWindowOpenOnDate,
} from '../../core-domain/calendar';
import {
  calculateFriendlyRevenue,
  getClubOccupiedDates,
  validateYearRoundFriendlyDate,
} from '../../core-domain/preseason';
import { CareerState, Fixture, FriendlySquadType } from '../../core-domain/types';
import { ClubCrest } from '../components/ClubCrest';
import { AuraButton, AuraCard } from '../components/motion';
import { formatMoney } from '../utils/format';
import { getTransferWindowSummary } from '../utils/transfer-hub-helpers';

interface CalendarScreenProps {
  state: CareerState;
  onScheduleFriendly: (
    opponentClubId: string,
    targetDate: string,
    squadType: FriendlySquadType
  ) => { ok: boolean; message: string };
  onGoMatchday: () => void;
}

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function getBadgeStyle(f: Fixture): string {
  if (f.competitionType === 'Cup') return 'border-amber-400/50 bg-amber-500/20 text-amber-200';
  if (f.friendlySquad === 'RESERVE_TEAM') return 'border-purple-400/50 bg-purple-500/20 text-purple-200';
  if (f.friendlySquad === 'YOUTH_TEAM') return 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200';
  if (f.competitionType === 'Friendly' || f.competitionType === 'PreSeasonTournament') {
    return 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200';
  }
  return 'border-white/45 bg-white/15 text-white';
}

export const CalendarScreen: React.FC<CalendarScreenProps> = ({
  state,
  onScheduleFriendly,
  onGoMatchday,
}) => {
  const club = state.clubs[state.userClubId];
  const hasReserveTeam = Boolean(club.reserveClubId && state.clubs[club.reserveClubId]);
  const windowSummary = useMemo(
    () => getTransferWindowSummary(state.currentDate, state.season),
    [state.currentDate, state.season]
  );
  const [viewMonth, setViewMonth] = useState<string>(() => state.currentDate.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState<string>(() => addDays(state.currentDate, 2));
  const [squadType, setSquadType] = useState<FriendlySquadType>('FIRST_TEAM');
  const [opponentId, setOpponentId] = useState<string>('');
  const [feedback, setFeedback] = useState<string>('');

  const [year, monthNum] = viewMonth.split('-').map(Number);

  const stepMonth = (delta: number) => {
    const dt = new Date(Date.UTC(year, monthNum - 1 + delta, 1));
    setViewMonth(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
  };

  const userFixturesByDate = useMemo(() => {
    const map = new Map<string, Fixture[]>();
    for (const f of state.fixtures) {
      const involvesFirst = f.homeClubId === club.id || f.awayClubId === club.id;
      const involvesRes =
        Boolean(club.reserveClubId) &&
        (f.homeClubId === club.reserveClubId || f.awayClubId === club.reserveClubId);
      if (!involvesFirst && !involvesRes) continue;
      const list = map.get(f.scheduledDate) ?? [];
      list.push(f);
      map.set(f.scheduledDate, list);
    }
    return map;
  }, [state.fixtures, club.id, club.reserveClubId]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(Date.UTC(year, monthNum - 1, 1));
    const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
    // Monday = 0 .. Sunday = 6
    const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
    const cells: { iso: string | null; day: number | null }[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ iso: null, day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(monthNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, day: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ iso: null, day: null });
    }
    return cells;
  }, [year, monthNum]);

  const opponentPool = useMemo(() => {
    return Object.values(state.clubs)
      .filter((c) => c.id !== club.id && c.id !== club.reserveClubId)
      .sort((a, b) => b.prestige - a.prestige)
      .slice(0, 60);
  }, [state.clubs, club.id, club.reserveClubId]);

  const activeOpponentId =
    opponentId && state.clubs[opponentId] ? opponentId : opponentPool[0]?.id ?? '';
  const activeOpponent = activeOpponentId ? state.clubs[activeOpponentId] : undefined;

  const occupiedForSelectedSquad = useMemo(() => {
    if (squadType === 'FIRST_TEAM') {
      return getClubOccupiedDates(state.fixtures, state.cups, club.id);
    }
    if (squadType === 'RESERVE_TEAM' && club.reserveClubId) {
      return getClubOccupiedDates(state.fixtures, state.cups, club.reserveClubId);
    }
    return state.fixtures
      .filter(
        (f) =>
          f.friendlySquad === 'YOUTH_TEAM' &&
          (f.homeClubId === club.id || f.awayClubId === club.id)
      )
      .map((f) => f.scheduledDate);
  }, [state.fixtures, state.cups, club.id, club.reserveClubId, squadType]);

  const dateCheck = useMemo(
    () =>
      validateYearRoundFriendlyDate(
        selectedDate,
        state.currentDate,
        getSeasonEndDate(state.season),
        occupiedForSelectedSquad,
        squadType
      ),
    [selectedDate, state.currentDate, state.season, occupiedForSelectedSquad, squadType]
  );

  const estimatedRevenue = useMemo(() => {
    if (!activeOpponent) return 0;
    const base = calculateFriendlyRevenue(club, activeOpponent);
    return squadType === 'FIRST_TEAM'
      ? base
      : squadType === 'RESERVE_TEAM'
        ? Math.round(base * 0.25)
        : Math.round(base * 0.1);
  }, [club, activeOpponent, squadType]);

  const selectedFixtures = userFixturesByDate.get(selectedDate) ?? [];

  const upcomingFriendlies = useMemo(() => {
    return state.fixtures
      .filter(
        (f) =>
          f.competitionType === 'Friendly' &&
          (f.homeClubId === club.id || f.awayClubId === club.id)
      )
      .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))
      .slice(0, 12);
  }, [state.fixtures, club.id]);

  return (
    <div className="flex flex-col gap-2.5 lg:h-full lg:min-h-0">
      {/* Header Toolbar */}
      <div className="shrink-0 pb-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <CalendarIcon className="h-4 w-4 text-white" />
          <h2 className="font-display text-lg font-extrabold uppercase text-white">
            Club Calendar &amp; Year-Round Friendlies
          </h2>
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono-num text-[10.5px] font-bold ${
              windowSummary.isOpen
                ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                : 'border-white/15 bg-slate-900/70 text-slate-300'
            }`}
            title={windowSummary.subtext}
          >
            <span>{windowSummary.badgeLabel}</span>
            <span className="text-[10px] opacity-80">• {windowSummary.subtext}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-white font-bold">
            ● League
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-200 font-bold">
            ● Cup
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-cyan-200 font-bold">
            ● First Friendly
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2.5 py-0.5 text-purple-200 font-bold">
            ● B / U23
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-200 font-bold">
            ● Youth U18
          </span>
        </div>
      </div>

      {/* Main Two-Column Grid (FC 26 Calendar Layout: Left Inspector/Friendly + Right Month Grid) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left: Selected Match Preview, Window Countdown & Arrange Friendly */}
        <div className="lg:col-span-4 flex flex-col gap-2.5 min-h-0">
          <AuraCard
            delayIndex={0}
            auraColor="rgba(45, 212, 191, 0.2)"
            className="shrink-0 pb-panel p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarPlus className="h-4 w-4 text-white" />
                <h3 className="font-display text-base font-extrabold uppercase text-white">
                  Arrange Friendly
                </h3>
              </div>
              <span className="font-mono-num text-[11px] font-bold text-white">
                {formatShortCalendarDate(selectedDate)}
              </span>
            </div>

            {/* Squad Selector: First Team / B-U23 / Youth Team */}
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              {(
                [
                  { id: 'FIRST_TEAM', label: 'First Team', icon: <Users className="h-3 w-3" />, disabled: false },
                  {
                    id: 'RESERVE_TEAM',
                    label: 'B / U23',
                    icon: <Shield className="h-3 w-3" />,
                    disabled: !hasReserveTeam,
                  },
                  { id: 'YOUTH_TEAM', label: 'Youth U18', icon: <GraduationCap className="h-3 w-3" />, disabled: false },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={opt.disabled}
                  title={opt.disabled ? 'Create or link a B / U23 team in Squad first' : opt.label}
                  onClick={() => {
                    setSquadType(opt.id);
                    setFeedback('');
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 font-bold transition disabled:opacity-35 ${
                    squadType === opt.id
                      ? 'border-white bg-white text-slate-950'
                      : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/30'
                  }`}
                >
                  {opt.icon}
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-[11px] font-semibold text-slate-400">Opponent Club</span>
              <select
                value={activeOpponentId}
                onChange={(e) => setOpponentId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-white"
              >
                {opponentPool.map((opp) => (
                  <option key={opp.id} value={opp.id}>
                    {opp.name} ({opp.prestige} PR)
                  </option>
                ))}
              </select>
            </label>

            {activeOpponent && (
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <ClubCrest club={activeOpponent} size="sm" />
                  <span className="font-bold text-white truncate">
                    {formatCalendarDate(selectedDate)}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 font-mono-num font-bold text-emerald-300 shrink-0">
                  <Coins className="h-3.5 w-3.5" />
                  {formatMoney(estimatedRevenue)}
                </span>
              </div>
            )}

            {!dateCheck.valid && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">
                {dateCheck.reason}
              </div>
            )}

            {feedback && (
              <div className="rounded-lg border border-white/40 bg-white/10 px-2.5 py-1.5 text-[11px] text-white font-semibold">
                {feedback}
              </div>
            )}

            <AuraButton
              disabled={!dateCheck.valid || !activeOpponentId}
              onClick={() => {
                const res = onScheduleFriendly(activeOpponentId, selectedDate, squadType);
                setFeedback(res.message);
              }}
              className="w-full rounded-xl bg-white px-4 py-2 text-xs font-extrabold uppercase text-slate-950 hover:bg-[#d8ff66] disabled:opacity-40"
            >
              Schedule {squadType === 'FIRST_TEAM' ? 'First Team' : squadType === 'RESERVE_TEAM' ? 'B / U23' : 'Youth'} Friendly
            </AuraButton>
          </AuraCard>

          {/* Selected Date Fixtures & Recent Friendlies */}
          <AuraCard
            delayIndex={1}
            auraColor="rgba(56, 189, 248, 0.2)"
            className="flex-1 min-h-0 pb-panel p-3.5 flex flex-col"
          >
            <div className="shrink-0 flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 font-display text-sm font-extrabold uppercase text-white">
                <Trophy className="h-3.5 w-3.5 text-white" />
                {selectedFixtures.length > 0 ? `On ${formatShortCalendarDate(selectedDate)}` : 'Scheduled Friendlies'}
              </span>
            </div>

            <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {(selectedFixtures.length > 0 ? selectedFixtures : upcomingFriendlies).map((f) => {
                const h = state.clubs[f.homeClubId];
                const a = state.clubs[f.awayClubId];
                const isDue = !f.played && f.scheduledDate <= state.currentDate && (!f.friendlySquad || f.friendlySquad === 'FIRST_TEAM');
                return (
                  <div
                    key={f.id}
                    className="rounded-xl border border-white/[0.07] bg-slate-900/70 p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-cyan-300">
                        {formatShortCalendarDate(f.scheduledDate)} • {f.roundName ?? f.competitionType}
                      </div>
                      <div className="flex items-center gap-1.5 font-bold text-white truncate mt-0.5">
                        <ClubCrest club={h} size="xs" />
                        <span className="truncate">{h?.shortName}</span>
                        <span className="text-slate-500">vs</span>
                        <ClubCrest club={a} size="xs" />
                        <span className="truncate">{a?.shortName}</span>
                      </div>
                    </div>

                    {f.played && f.result ? (
                      <span className="font-mono-num rounded bg-white/10 px-2 py-0.5 text-xs font-extrabold text-white">
                        {f.result.stats.homeGoals}-{f.result.stats.awayGoals}
                      </span>
                    ) : isDue ? (
                      <AuraButton
                        onClick={onGoMatchday}
                        className="rounded-lg bg-white px-2.5 py-1 text-[10px] font-extrabold text-slate-950"
                      >
                        Play
                      </AuraButton>
                    ) : (
                      <span className="text-[10px] font-semibold text-slate-400">
                        {f.friendlySquad === 'RESERVE_TEAM' ? 'Auto B-Sim' : f.friendlySquad === 'YOUTH_TEAM' ? 'Auto U18' : 'Upcoming'}
                      </span>
                    )}
                  </div>
                );
              })}

              {selectedFixtures.length === 0 && upcomingFriendlies.length === 0 && (
                <p className="text-xs text-slate-400">
                  Select any open future day on the calendar to arrange a First Team, B / U23, or Youth friendly.
                </p>
              )}
            </div>
          </AuraCard>
        </div>

        {/* Right: 7-Column Month Calendar Grid (FC 26 Style) */}
        <div className="lg:col-span-8 pb-panel p-3.5 flex flex-col min-h-0">
          <div className="shrink-0 flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label="Previous month"
                className="rounded-lg border border-white/10 bg-slate-900 p-1.5 text-slate-200 hover:border-teal-400"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <h3 className="font-display text-lg font-extrabold uppercase text-white min-w-[165px] text-center">
                {MONTH_NAMES[(monthNum - 1 + 12) % 12]} {year}
              </h3>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                aria-label="Next month"
                className="rounded-lg border border-white/10 bg-slate-900 p-1.5 text-slate-200 hover:border-teal-400"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setViewMonth(state.currentDate.slice(0, 7));
                setSelectedDate(addDays(state.currentDate, 1));
              }}
              className="rounded-lg border border-white/10 bg-slate-900 px-3 py-1 text-xs font-bold text-slate-200 hover:border-teal-400"
            >
              Jump to Today ({formatShortCalendarDate(state.currentDate)})
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1 shrink-0">
            {WEEKDAY_HEADERS.map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-7 auto-rows-fr gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell.iso || cell.day === null) {
                return <div key={`empty-${idx}`} className="rounded-lg bg-slate-950/25" />;
              }
              const dayFixtures = userFixturesByDate.get(cell.iso) ?? [];
              const isToday = cell.iso === state.currentDate;
              const isSelected = cell.iso === selectedDate;
              const marketOpen = isTransferWindowOpenOnDate(cell.iso);
              const hasFixture = dayFixtures.length > 0;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.iso!);
                    setFeedback('');
                  }}
                  className={`rounded-lg border p-1.5 text-left flex flex-col justify-between transition overflow-hidden ${
                    isSelected
                      ? 'fc-selected-card'
                      : hasFixture
                        ? 'fc-calendar-match-tile border-teal-400/35 hover:border-teal-300/70'
                        : isToday
                          ? 'border-cyan-400/70 bg-cyan-500/10'
                          : 'border-white/[0.06] bg-slate-900/55 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`font-mono-num text-xs font-extrabold ${
                        isToday ? 'text-cyan-300' : isSelected ? 'text-teal-300' : 'text-white'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {marketOpen && (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Market Open" />
                    )}
                  </div>

                  <div className="space-y-0.5 overflow-hidden">
                    {dayFixtures.slice(0, 2).map((fix) => {
                      const isHome = fix.homeClubId === club.id || fix.homeClubId === club.reserveClubId;
                      const oppId = isHome ? fix.awayClubId : fix.homeClubId;
                      const opp = state.clubs[oppId];
                      return (
                        <div
                          key={fix.id}
                          className={`rounded border px-1 py-0.5 text-[9.5px] font-bold flex items-center gap-1 truncate ${getBadgeStyle(fix)}`}
                        >
                          <ClubCrest club={opp} size="xs" />
                          <span className="truncate">
                            {fix.played && fix.result
                              ? `${fix.result.stats.homeGoals}-${fix.result.stats.awayGoals}`
                              : opp?.shortName ?? 'TBD'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
