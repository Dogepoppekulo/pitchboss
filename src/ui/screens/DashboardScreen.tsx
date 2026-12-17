import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Coins,
  Mail,
  Pause,
  Play,
  Shirt,
  Trophy,
} from 'lucide-react';
import { sortStandings } from '../../career-engine/career-service';
import {
  formatCalendarDate,
  formatShortCalendarDate,
  getSeasonEndDate,
  isTransferWindowOpenOnDate,
} from '../../core-domain/calendar';
import {
  calculateFriendlyRevenue,
  getAvailableFriendlyDates,
  getClubOccupiedDates,
  getTournamentJoinCheck,
} from '../../core-domain/preseason';
import { evaluateTeamStrengths } from '../../core-domain/tactics';
import { CareerState } from '../../core-domain/types';
import { ClubCrest } from '../components/ClubCrest';
import { LeagueLogoBadge } from '../components/CountryFlag';
import { NativeDialog } from '../components/NativeDialog';
import { UefaRegistrationModal } from '../components/UefaRegistrationModal';
import type { UefaRegistrationWindow } from '../../core-domain/ffp-agreements';
import {
  AnimatedNumber,
  AuraCard,
  FcViewTransition,
  SlidingTabs,
} from '../components/motion';
import { formatMoney } from '../utils/format';

interface DashboardScreenProps {
  state: CareerState;
  isAdvancingDays: boolean;
  onToggleAdvanceDays: () => void;
  onAdvanceDeadlineHours?: (mode: 'DEADLINE_HOUR' | 'DEADLINE_2H') => void;
  onGoMatchday: () => void;
  onAdvanceSeason: () => void;
  onArrangeFriendly: (opponentClubId: string, date: string) => { ok: boolean; message: string };
  onJoinPreSeasonTournament: (tournamentId: string) => { ok: boolean; message: string };
  onSubmitUefaRegistration?: (
    listAPlayerIds: string[],
    window: UefaRegistrationWindow
  ) => { ok: boolean; message: string };
  onNavigate: (
    tab: 'squad' | 'transfers' | 'competitions' | 'finances' | 'inbox' | 'calendar'
  ) => void;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  state,
  isAdvancingDays,
  onToggleAdvanceDays,
  onAdvanceDeadlineHours,
  onGoMatchday,
  onAdvanceSeason,
  onArrangeFriendly,
  onJoinPreSeasonTournament,
  onSubmitUefaRegistration,
  onNavigate,
}) => {
  const club = state.clubs[state.userClubId];
  const league = state.leagues.find((l) => l.id === club.leagueId)!;
  const sortedStandings = sortStandings(league.standings);
  const userRank = sortedStandings.findIndex((r) => r.clubId === club.id) + 1;
  const strengths = evaluateTeamStrengths(club, state.players);

  const [preSeasonModalOpen, setPreSeasonModalOpen] = useState(false);
  const [preSeasonTab, setPreSeasonTab] = useState<'tournaments' | 'friendlies'>('tournaments');
  const [selectedFriendlyDate, setSelectedFriendlyDate] = useState<string>('');
  const [selectedOpponentId, setSelectedOpponentId] = useState<string>('');
  const [preSeasonFeedback, setPreSeasonFeedback] = useState<string>('');
  const [rightCardFace, setRightCardFace] = useState<0 | 1 | 2 | 3>(0);
  const [uefaRegModalOpen, setUefaRegModalOpen] = useState(false);

  const upcomingFixtures = useMemo(() => {
    return state.fixtures
      .filter(
        (f) =>
          !f.played &&
          (!f.friendlySquad || f.friendlySquad === 'FIRST_TEAM') &&
          (f.homeClubId === club.id || f.awayClubId === club.id)
      )
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  }, [state.fixtures, club.id]);

  const nextFixture = upcomingFixtures[0];

  const seasonEndDate = getSeasonEndDate(state.season);
  const allMatchesFinished =
    state.fixtures.filter(
      (f) =>
        !f.played &&
        (!f.friendlySquad || f.friendlySquad === 'FIRST_TEAM') &&
        (f.homeClubId === club.id || f.awayClubId === club.id || f.competitionId === league.id)
    ).length === 0;
  const isSeasonComplete = state.currentDate >= seasonEndDate && allMatchesFinished;

  const preSeason = state.preSeason;
  const showPreSeasonPanel = Boolean(preSeason && state.currentDate < preSeason.firstLeagueDate);
  const preSeasonOpen = Boolean(preSeason && state.currentDate <= preSeason.cutoffDate);

  const occupiedDates = useMemo(
    () => getClubOccupiedDates(state.fixtures, state.cups, club.id),
    [state.fixtures, state.cups, club.id]
  );

  const validFriendlyDates = useMemo(() => {
    if (!preSeason) return [];
    return getAvailableFriendlyDates(state.currentDate, preSeason.firstLeagueDate, occupiedDates);
  }, [preSeason, state.currentDate, occupiedDates]);

  const friendlyOpponents = useMemo(() => {
    return Object.values(state.clubs)
      .filter((c) => c.id !== club.id && c.id !== club.reserveClubId)
      .sort((a, b) => b.prestige - a.prestige)
      .slice(0, 36);
  }, [state.clubs, club.id, club.reserveClubId]);

  const activeFriendlyDate =
    selectedFriendlyDate && validFriendlyDates.includes(selectedFriendlyDate)
      ? selectedFriendlyDate
      : validFriendlyDates[0] ?? '';
  const activeOpponentId =
    selectedOpponentId && state.clubs[selectedOpponentId]
      ? selectedOpponentId
      : friendlyOpponents[0]?.id ?? '';

  const homeClub = nextFixture ? state.clubs[nextFixture.homeClubId] : null;
  const awayClub = nextFixture ? state.clubs[nextFixture.awayClubId] : null;
  const homeRank = useMemo(() => {
    if (!homeClub) return null;
    const idx = sortedStandings.findIndex((r) => r.clubId === homeClub.id);
    return idx >= 0 ? idx + 1 : null;
  }, [homeClub, sortedStandings]);
  const awayRank = useMemo(() => {
    if (!awayClub) return null;
    const idx = sortedStandings.findIndex((r) => r.clubId === awayClub.id);
    return idx >= 0 ? idx + 1 : null;
  }, [awayClub, sortedStandings]);
  const jobSecurityMeta = useMemo(() => {
    const b = Math.round(club.trust.board);
    if (b >= 75) return { label: 'SECURE', cls: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300' };
    if (b >= 50) return { label: 'OKAY', cls: 'border-amber-400/40 bg-amber-500/15 text-amber-200' };
    return { label: 'AT RISK', cls: 'border-rose-400/40 bg-rose-500/15 text-rose-300' };
  }, [club.trust.board]);

  const isMatchDueToday = Boolean(nextFixture && nextFixture.scheduledDate <= state.currentDate);
  const deadlineClock = state.calendarClock;
  const isDeadlineActive = Boolean(deadlineClock?.isDeadlineDayActive);
  const windowOpen = isTransferWindowOpenOnDate(state.currentDate);

  const squadPlayers = Object.values(state.players).filter((p) => p.clubId === club.id);
  const injuredCount = squadPlayers.filter((p) => p.injuredWeeks > 0).length;
  const suspendedCount = squadPlayers.filter((p) => p.suspendedMatches > 0).length;
  const unreadInboxCount = state.inbox.filter((m) => !m.read).length;
  const pendingIncomingOffers = (state.incomingOffers ?? []).filter((o) => o.status === 'Pending').length;

  const objectivePct = useMemo(() => {
    const teamCount = Math.max(1, sortedStandings.length);
    const rankScore =
      club.boardObjective === 'Win Title'
        ? Math.max(25, 100 - Math.max(0, userRank - 1) * 14)
        : club.boardObjective === 'Continental Qualification'
          ? Math.max(30, 100 - Math.max(0, userRank - 4) * 11)
          : club.boardObjective === 'Promotion Push'
            ? Math.max(30, 100 - Math.max(0, userRank - 2) * 12)
            : club.boardObjective === 'Top Half'
              ? Math.max(35, 100 - Math.max(0, userRank - Math.ceil(teamCount / 2)) * 12)
              : Math.max(40, 100 - Math.max(0, userRank - (teamCount - 4)) * 15);
    return Math.round(club.trust.board * 0.55 + rankScore * 0.45);
  }, [club.trust.board, club.boardObjective, userRank, sortedStandings.length]);

  const standingsRows = useMemo(() => {
    const startIdx = Math.max(
      0,
      Math.min(Math.max(0, sortedStandings.length - 6), Math.max(0, userRank - 1) - 2)
    );
    return sortedStandings.slice(startIdx, startIdx + 6).map((row, idx) => ({
      row,
      rank: startIdx + idx + 1,
    }));
  }, [sortedStandings, userRank]);

  const activeFeatured = state.inbox[0];
  const sideNews = state.inbox.slice(1, 4);

  return (
    <div className="flex-1 min-h-0 flex flex-col justify-center">
      {/* FC 26 Central Hub: 2-Column Floating Studio Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-center py-1">
        {/* LEFT HERO COLUMN: Floating directly over arena background */}
        <div className="lg:col-span-7 flex flex-col justify-center gap-4 min-h-0">
          {/* Date & Matchday Header */}
          <div className="space-y-1 pb-3 border-b border-white/12">
            <h2 className="font-display text-3xl sm:text-4xl xl:text-[46px] font-bold uppercase tracking-tight text-white leading-none">
              {formatCalendarDate(state.currentDate)}
            </h2>
            {isDeadlineActive && deadlineClock ? (
              <div className="font-mono-num text-xs font-extrabold uppercase tracking-wider text-amber-300">
                DEADLINE DAY • {deadlineClock.currentHour}:00 • {deadlineClock.deadlineHoursRemaining}h LEFT
              </div>
            ) : (
              <div className="text-sm font-bold text-teal-300">
                {isSeasonComplete
                  ? `Season ${state.season} Complete`
                  : nextFixture
                    ? nextFixture.roundName ?? `Matchday ${nextFixture.matchweek}`
                    : `Season ${state.season}`}
              </div>
            )}
          </div>

          {/* Next Match Hero Block */}
          {isSeasonComplete || (allMatchesFinished && !nextFixture) ? (
            <div className="space-y-3 py-1">
              <div className="font-display text-2xl xl:text-3xl font-black uppercase text-white">
                Finished #{userRank} in {league.name}
              </div>
              <p className="text-xs text-slate-300">
                Season {state.season} concludes on 30 June. Start Season {state.season + 1} (1 July).
              </p>
              <button
                type="button"
                onClick={onAdvanceSeason}
                className="fc-cta-pill inline-flex items-center gap-2 px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider"
              >
                Start Season {state.season + 1}
                <ArrowRight className="h-4 w-4 text-white" />
              </button>
            </div>
          ) : nextFixture && homeClub && awayClub ? (
            <div className="space-y-3.5">
              <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-200">
                <LeagueLogoBadge
                  logoUrl={league.logoUrl}
                  name={league.name}
                  shortName={league.shortName}
                  size="sm"
                />
                <span>
                  {nextFixture.competitionType === 'League'
                    ? league.name
                    : nextFixture.roundName ?? nextFixture.competitionType}
                </span>
                {isMatchDueToday && <span className="text-teal-300 font-bold">Today</span>}
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-3">
                  <ClubCrest
                    club={homeClub}
                    size="3xl"
                    className="!h-[112px] !w-[112px] xl:!h-[124px] xl:!w-[124px] drop-shadow-[0_14px_26px_rgba(0,0,0,0.75)]"
                  />
                  <ClubCrest
                    club={awayClub}
                    size="3xl"
                    className="!h-[112px] !w-[112px] xl:!h-[124px] xl:!w-[124px] drop-shadow-[0_14px_26px_rgba(0,0,0,0.75)]"
                  />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-display text-2xl xl:text-3xl font-bold uppercase tracking-tight text-white leading-none">
                      {homeClub.shortName}
                    </span>
                    {homeRank && (
                      <span className="font-mono-num text-base font-bold text-slate-400">
                        #{homeRank}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-display text-2xl xl:text-3xl font-bold uppercase tracking-tight text-white leading-none">
                      {awayClub.shortName}
                    </span>
                    {awayRank && (
                      <span className="font-mono-num text-base font-bold text-slate-400">
                        #{awayRank}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Primary FC 26 Pill CTA Row (Deadline Day Hourly or Single Advance Button) */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {isDeadlineActive && !isMatchDueToday ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onAdvanceDeadlineHours?.('DEADLINE_HOUR')}
                      className="fc-cta-pill inline-flex items-center gap-2 px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider"
                    >
                      <Play className="h-3.5 w-3.5 fill-current text-white" />
                      Advance 1h
                    </button>
                    <button
                      type="button"
                      onClick={() => onAdvanceDeadlineHours?.('DEADLINE_2H')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/75 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800/85 transition"
                    >
                      +2h
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={isMatchDueToday ? onGoMatchday : onToggleAdvanceDays}
                    className="fc-cta-pill inline-flex items-center gap-2 px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider"
                  >
                    {isMatchDueToday ? (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current text-white" />
                        Matchday
                      </>
                    ) : isAdvancingDays ? (
                      <>
                        <Pause className="h-3.5 w-3.5 text-white" />
                        Stop
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current text-white" />
                        Advance
                      </>
                    )}
                  </button>
                )}

                {showPreSeasonPanel && preSeason && (
                  <button
                    type="button"
                    disabled={!preSeasonOpen}
                    onClick={() => {
                      setPreSeasonFeedback('');
                      setPreSeasonTab('tournaments');
                      setPreSeasonModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/70 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800/80 disabled:opacity-40 transition"
                  >
                    <Trophy className="h-3.5 w-3.5 text-white" />
                    Pre-Season
                  </button>
                )}

                {(club.isInEuropeanCompetition ||
                  (club.settlementAgreement?.active &&
                    club.settlementAgreement.listATransferBalanceRule !== 'NONE')) && (
                  <button
                    type="button"
                    onClick={() => setUefaRegModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/20 border border-teal-400/40 px-3.5 py-2 text-xs font-extrabold text-teal-200 hover:bg-teal-500/30 transition"
                  >
                    <Shirt className="h-3.5 w-3.5 text-teal-300" />
                    UEFA List A/B
                  </button>
                )}
              </div>
            </div>
          ) : null}

          {state.lastCalendarAlert && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/65 px-3.5 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <BellRing className="h-3.5 w-3.5 text-white shrink-0" />
                <span className="font-extrabold text-teal-200">{state.lastCalendarAlert.title}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const reason = state.lastCalendarAlert?.reason;
                  if (reason === 'matchday') onGoMatchday();
                  else if (reason === 'transfer_offer') onNavigate('transfers');
                  else if (reason === 'injury') onNavigate('squad');
                  else if (reason === 'season_complete') onAdvanceSeason();
                  else onNavigate('inbox');
                }}
                className="shrink-0 inline-flex items-center gap-1 rounded-full bg-teal-400 px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-teal-300"
              >
                {state.lastCalendarAlert.reason === 'matchday'
                  ? 'Matchday'
                  : state.lastCalendarAlert.reason === 'transfer_offer'
                    ? 'Review Offer'
                    : state.lastCalendarAlert.reason === 'injury'
                      ? 'Squad'
                      : state.lastCalendarAlert.reason === 'season_complete'
                        ? 'Next Season'
                        : 'Inbox'}
              </button>
            </div>
          )}

          {/* 3-Row FC 26 Quick-Alert List (Max 3 Words Per Task, Pure White Icons) */}
          <div className="pt-1 divide-y divide-white/12 border-t border-white/12 max-w-xl">
            <button
              type="button"
              onClick={() => onNavigate('transfers')}
              className="w-full py-2.5 flex items-center justify-between gap-3 text-left group hover:bg-white/[0.03] px-1.5 rounded transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <ArrowLeftRight className="h-4 w-4 text-white shrink-0" />
                <span className="text-xs sm:text-sm font-semibold text-slate-200 group-hover:text-white truncate">
                  {pendingIncomingOffers > 0
                    ? `${pendingIncomingOffers} Transfer Offer${pendingIncomingOffers === 1 ? '' : 's'}`
                    : windowOpen
                      ? 'Transfer Window Open'
                      : 'Scouting Network Active'}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-white/70 group-hover:text-white shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('squad')}
              className="w-full py-2.5 flex items-center justify-between gap-3 text-left group hover:bg-white/[0.03] px-1.5 rounded transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Shirt className="h-4 w-4 text-white shrink-0" />
                <span className="text-xs sm:text-sm font-semibold text-slate-200 group-hover:text-white truncate">
                  {injuredCount > 0
                    ? `${injuredCount} Player${injuredCount === 1 ? '' : 's'} Injured`
                    : 'Squad Management'}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-white/70 group-hover:text-white shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('inbox')}
              className="w-full py-2.5 flex items-center justify-between gap-3 text-left group hover:bg-white/[0.03] px-1.5 rounded transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Mail className="h-4 w-4 text-white shrink-0" />
                <span className="text-xs sm:text-sm font-semibold text-slate-200 group-hover:text-white truncate">
                  {unreadInboxCount} Unread Email{unreadInboxCount === 1 ? '' : 's'}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-white/70 group-hover:text-white shrink-0" />
            </button>
          </div>
        </div>

        {/* RIGHT SWAPPABLE FC 26 CARD (News / Standings / Schedule / Club — No Top Bar) */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center gap-3 min-h-0 h-full">
          <AuraCard
            delayIndex={0}
            breathing
            auraColor="rgba(45, 212, 191, 0.22)"
            className="relative w-full max-w-[440px] h-full max-h-[485px] pb-panel-hero p-5 flex flex-col justify-between gap-3"
          >
            {rightCardFace === 0 && (
              <span className="absolute top-3.5 right-3.5 z-10 rounded-md bg-white px-2.5 py-0.5 text-[10px] font-black uppercase text-slate-950">
                New
              </span>
            )}

            <FcViewTransition viewKey={`face-${rightCardFace}`} direction="horizontal">
            {/* Face 0: Editorial News */}
            {rightCardFace === 0 && (
              <div className="flex-1 min-h-0 flex flex-col justify-between gap-3">
                {activeFeatured ? (
                  <div className="rounded-xl border border-white/10 bg-slate-950/55 p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <LeagueLogoBadge
                        logoUrl={league.logoUrl}
                        name={league.name}
                        shortName={league.shortName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{league.name}</div>
                        <div className="text-[10.5px] text-slate-400">
                          {activeFeatured.category} • MW {activeFeatured.matchweek}
                        </div>
                      </div>
                    </div>
                    <h3 className="font-display text-lg font-extrabold text-white leading-snug">
                      {activeFeatured.title}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-4">
                      {activeFeatured.body}
                    </p>
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 py-8 text-center">No news yet.</div>
                )}

                <div className="space-y-1.5">
                  {sideNews.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate('inbox')}
                      className="w-full flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-slate-950/45 px-3 py-1.5 text-left hover:border-teal-400/50 transition"
                    >
                      <span className="text-xs font-semibold text-slate-200 truncate">
                        {item.title}
                      </span>
                      <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                        MW {item.matchweek}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Face 1: Standings (FC 26 home face 2) */}
            {rightCardFace === 1 && (
              <div className="flex-1 min-h-0 flex flex-col justify-between">
                <div className="text-center space-y-0.5 pb-2">
                  <h3 className="font-display text-xl font-extrabold text-white">Standings</h3>
                  <div className="text-xs font-bold text-cyan-300">{league.name}</div>
                </div>
                <div className="flex-1 min-h-0 flex flex-col justify-center">
                  <div className="grid grid-cols-[26px_1fr_36px] text-[10.5px] font-bold text-slate-400 px-2 pb-1.5 border-b border-white/10">
                    <span>Pos</span>
                    <span>Club</span>
                    <span className="text-right">Pts</span>
                  </div>
                  <div className="divide-y divide-white/10">
                    {standingsRows.map(({ row, rank }) => {
                      const rc = state.clubs[row.clubId];
                      const isUser = row.clubId === club.id;
                      return (
                        <button
                          key={row.clubId}
                          type="button"
                          onClick={() => onNavigate('competitions')}
                          className={`w-full grid grid-cols-[26px_1fr_36px] items-center px-2 py-2 text-left transition hover:bg-white/[0.04] ${
                            isUser ? 'bg-teal-400/10 text-white font-bold' : 'text-slate-200'
                          }`}
                        >
                          <span className={`font-mono-num text-xs font-bold ${isUser ? 'text-teal-300' : 'text-slate-400'}`}>
                            {rank}
                          </span>
                          <span className="flex items-center gap-2 min-w-0">
                            <ClubCrest club={rc} size="xs" />
                            <span className="text-xs font-semibold truncate">{rc?.name ?? row.clubId}</span>
                          </span>
                          <span className="text-right font-mono-num text-xs font-extrabold">
                            {row.points}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Face 2: Calendar / Next Fixtures (FC 26 home face 3) */}
            {rightCardFace === 2 && (
              <div className="flex-1 min-h-0 flex flex-col justify-between">
                <div className="text-center space-y-0.5 pb-2">
                  <h3 className="font-display text-xl font-extrabold text-white">Calendar</h3>
                  <div className="text-xs font-bold text-cyan-300">Next Fixtures</div>
                </div>
                <div className="flex-1 min-h-0 divide-y divide-white/10 flex flex-col justify-center">
                  {upcomingFixtures.slice(0, 5).map((fix) => {
                    const isHome = fix.homeClubId === club.id;
                    const opp = state.clubs[isHome ? fix.awayClubId : fix.homeClubId];
                    return (
                      <button
                        key={fix.id}
                        type="button"
                        onClick={() => onNavigate('calendar')}
                        className="w-full py-2 px-1 flex items-center justify-between gap-2.5 text-left hover:bg-white/[0.04] transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <LeagueLogoBadge
                            logoUrl={league.logoUrl}
                            name={league.name}
                            shortName={league.shortName}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold uppercase text-white truncate">
                              VS {opp?.shortName ?? 'TBD'}
                            </div>
                            <div className="text-[10.5px] text-slate-400">
                              {isHome ? 'Home' : 'Away'}, {formatShortCalendarDate(fix.scheduledDate)}
                            </div>
                          </div>
                        </div>
                        <ClubCrest club={opp} size="sm" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Face 3: Club Overview & Objectives */}
            {rightCardFace === 3 && (
              <div className="flex-1 min-h-0 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-xl font-extrabold text-white">Club &amp; Objectives</h3>
                    <div className="text-xs font-bold text-cyan-300">{club.boardObjective}</div>
                  </div>
                  <span className={`rounded-md border px-2 py-0.5 font-mono-num text-[10px] font-black ${jobSecurityMeta.cls}`}>
                    {jobSecurityMeta.label}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                    <div className="text-[10px] text-slate-400 uppercase font-bold">OVR</div>
                    <div className="font-mono-num text-xl font-black text-white">{strengths.overall}</div>
                    <div className="text-[10px] text-slate-400">Team</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                    <div className="text-[10px] text-slate-400 uppercase font-bold">Board</div>
                    <div className="font-mono-num text-xl font-black text-teal-300">{objectivePct}%</div>
                    <div className="text-[10px] text-slate-400">Target</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-slate-950/55 p-2.5">
                    <div className="text-[10px] text-slate-400 uppercase font-bold">Squad</div>
                    <div className="font-mono-num text-xl font-black text-white">{squadPlayers.length}</div>
                    <div className="text-[10px] text-rose-300">{injuredCount} Inj • {suspendedCount} Sus</div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {(
                    [
                      ['ATTACK', strengths.attack, 'bg-emerald-400'],
                      ['MIDFIELD', strengths.midfield, 'bg-amber-400'],
                      ['DEFENSE', strengths.defense, 'bg-sky-400'],
                    ] as const
                  ).map(([label, val, barCls]) => (
                    <div key={label} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-bold text-slate-300">{label}</span>
                        <span className="font-mono-num font-black text-white">{val}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className={`h-full rounded-full ${barCls}`} style={{ width: `${Math.min(100, val)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs">
                  <span className="text-slate-400">Transfer Budget</span>
                  <span className="font-mono-num font-black text-white">
                    <AnimatedNumber value={formatMoney(club.finances.transferBudget)} mode="subtle" />
                  </span>
                </div>
              </div>
            )}
            </FcViewTransition>

            {/* Card Footer: See More */}
            <div className="shrink-0 flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    rightCardFace === 0
                      ? 'inbox'
                      : rightCardFace === 1
                        ? 'competitions'
                        : rightCardFace === 2
                          ? 'calendar'
                          : 'squad'
                  )
                }
                className="text-xs font-bold text-teal-300 hover:text-teal-200 inline-flex items-center gap-1"
              >
                <span>See More</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </AuraCard>

          {/* Carousel Dots Outside Card (FC 26 Style) */}
          <div className="shrink-0 flex items-center justify-center gap-2">
            <button
              type="button"
              aria-label="Previous card face"
              onClick={() => setRightCardFace(((rightCardFace + 3) % 4) as 0 | 1 | 2 | 3)}
              className="p-1 text-slate-400 hover:text-white transition"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {[0, 1, 2, 3].map((idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Card face ${idx + 1}`}
                onClick={() => setRightCardFace(idx as 0 | 1 | 2 | 3)}
                className={`h-2 rounded-full transition-all ${
                  rightCardFace === idx ? 'w-5 bg-white' : 'w-2 bg-slate-600 hover:bg-slate-400'
                }`}
              />
            ))}
            <button
              type="button"
              aria-label="Next card face"
              onClick={() => setRightCardFace(((rightCardFace + 1) % 4) as 0 | 1 | 2 | 3)}
              className="p-1 text-slate-400 hover:text-white transition"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Pre-Season Friendlies & Tournaments Modal */}
      {preSeason && (
        <NativeDialog
          open={preSeasonModalOpen}
          onClose={() => setPreSeasonModalOpen(false)}
          title="Pre-Season Planning"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SlidingTabs
                ariaLabel="Pre-season mode"
                size="sm"
                value={preSeasonTab}
                onChange={(v) => {
                  setPreSeasonFeedback('');
                  setPreSeasonTab(v);
                }}
                items={[
                  { id: 'tournaments', label: 'Summer Tournaments' },
                  { id: 'friendlies', label: 'Single Friendlies' },
                ]}
              />
              {preSeason.totalPreSeasonRevenue > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                  <Coins className="h-3.5 w-3.5" />
                  Earned {formatMoney(preSeason.totalPreSeasonRevenue)}
                </span>
              )}
            </div>

            {preSeasonFeedback && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {preSeasonFeedback}
              </div>
            )}

            {preSeasonTab === 'tournaments' ? (
              <div className="space-y-3">
                {preSeason.tournaments.map((t) => {
                  const check = getTournamentJoinCheck(state, t);
                  return (
                    <div
                      key={t.id}
                      className={`rounded-xl border p-4 space-y-2.5 ${
                        t.joined
                          ? 'border-white/50 bg-white/10'
                          : 'border-slate-800 bg-slate-900/75'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-white">{t.name}</span>
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                              {t.tier}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {t.location} • Semi: {formatShortCalendarDate(t.matchDates[0])} • Final:{' '}
                            {formatShortCalendarDate(t.matchDates[1])}
                          </div>
                        </div>
                        <div className="text-right text-[11px]">
                          <div className="font-mono-num font-bold text-white">
                            Fee {formatMoney(t.appearanceFee)}
                          </div>
                          <div className="text-emerald-300 font-mono-num">
                            Winner +{formatMoney(t.winnerBonus)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                          <span className="text-slate-400">Field:</span>
                          {t.opponentClubIds.map((cid) => {
                            const oc = state.clubs[cid];
                            return oc ? (
                              <span
                                key={cid}
                                className="inline-flex items-center gap-1 rounded bg-slate-950/70 px-1.5 py-0.5"
                              >
                                <ClubCrest club={oc} size="xs" />
                                {oc.shortName}
                              </span>
                            ) : null;
                          })}
                        </div>

                        {t.joined ? (
                          <span className="text-xs font-extrabold text-white">
                            {t.completed ? t.resultSummary : 'Registered'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!check.valid}
                            title={check.reason}
                            onClick={() => {
                              const res = onJoinPreSeasonTournament(t.id);
                              setPreSeasonFeedback(res.message);
                            }}
                            className="rounded-lg bg-white px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-[#d8ff66] disabled:opacity-40 transition"
                          >
                            {check.valid ? 'Join Tournament' : 'Blocked by Schedule'}
                          </button>
                        )}
                      </div>
                      {!t.joined && !check.valid && check.reason && (
                        <div className="text-[11px] text-rose-300">{check.reason}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4">
                {validFriendlyDates.length === 0 ? (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-300">
                    No free non-overlapping dates remain before the 14-day league cutoff (
                    {formatShortCalendarDate(preSeason.cutoffDate)}). Use the Calendar page to
                    schedule year-round First, B/U23, or Youth friendlies.
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="space-y-1.5">
                        <span className="font-semibold text-slate-300 block">
                          Available Date (No Cup/Euro Clash)
                        </span>
                        <select
                          value={activeFriendlyDate}
                          onChange={(e) => setSelectedFriendlyDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white outline-none focus:border-white"
                        >
                          {validFriendlyDates.map((d) => (
                            <option key={d} value={d}>
                              {formatCalendarDate(d)}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1.5">
                        <span className="font-semibold text-slate-300 block">Invited Opponent</span>
                        <select
                          value={activeOpponentId}
                          onChange={(e) => setSelectedOpponentId(e.target.value)}
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white outline-none focus:border-white"
                        >
                          {friendlyOpponents.map((opp) => {
                            const fee = calculateFriendlyRevenue(club, opp);
                            return (
                              <option key={opp.id} value={opp.id}>
                                {opp.name} ({opp.prestige} PR) — {formatMoney(fee)}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                    </div>

                    {activeOpponentId && state.clubs[activeOpponentId] && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 text-xs">
                        <div className="flex items-center gap-3">
                          <ClubCrest club={state.clubs[activeOpponentId]} size="md" />
                          <div>
                            <div className="font-bold text-white">
                              {club.name} vs {state.clubs[activeOpponentId].name}
                            </div>
                            <div className="text-slate-400">
                              Guaranteed Match Fee:{' '}
                              <strong className="text-white">
                                {formatMoney(
                                  calculateFriendlyRevenue(club, state.clubs[activeOpponentId])
                                )}
                              </strong>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const res = onArrangeFriendly(activeOpponentId, activeFriendlyDate);
                            setPreSeasonFeedback(res.message);
                          }}
                          className="rounded-xl bg-white px-4 py-2 font-extrabold text-slate-950 hover:bg-[#d8ff66] transition"
                        >
                          Schedule Friendly
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </NativeDialog>
      )}

      <UefaRegistrationModal
        open={uefaRegModalOpen}
        state={state}
        onClose={() => setUefaRegModalOpen(false)}
        onSubmitRegistration={onSubmitUefaRegistration}
      />
    </div>
  );
};
