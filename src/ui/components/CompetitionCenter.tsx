import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Footprints,
  Plus,
  Shield,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CareerState,
  League,
  LeagueStandingRow,
  Player,
} from '../../core-domain/types';
import {
  computeLeagueRankHistory,
  computeLeagueStatLeaders,
  formatBoardObjectiveItalian,
  formatItalianMatchDateTime,
  getNextMatchdayContext,
  getTeamFocusBannerTheme,
} from '../utils/competition-stats';
import { ClubCrest } from './ClubCrest';
import { PlayerAvatar } from './PlayerAvatar';
import { AnimatedNumber, AuraCard } from './motion';

interface CompetitionCenterProps {
  state: CareerState;
  league: League;
  sortedStandings: LeagueStandingRow[];
  focusedClubId: string;
  onSelectClub: (clubId: string) => void;
  onInspectPlayer: (player: Player) => void;
}

const COMPARE_PALETTE = ['#38bdf8', '#f59e0b', '#ec4899'];

export const CompetitionCenter: React.FC<CompetitionCenterProps> = ({
  state,
  league,
  sortedStandings,
  focusedClubId,
  onSelectClub,
  onInspectPlayer,
}) => {
  const [roundOverride, setRoundOverride] = useState<number | undefined>(undefined);
  const [showAllRoundMatches, setShowAllRoundMatches] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareClubIds, setCompareClubIds] = useState<string[]>([]);
  const [hoveredPoint, setHoveredPoint] = useState<{
    clubId: string;
    mw: number;
    rank: number;
    points: number;
    x: number;
    y: number;
  } | null>(null);

  // Reset round inspection & comparisons when switching leagues
  useEffect(() => {
    setRoundOverride(undefined);
    setShowAllRoundMatches(false);
    setCompareClubIds([]);
    setCompareOpen(false);
    setHoveredPoint(null);
  }, [league.id]);

  // Reset round override when user clicks another club in the table
  useEffect(() => {
    setRoundOverride(undefined);
    setHoveredPoint(null);
  }, [focusedClubId]);

  const effectiveFocusedId = useMemo(() => {
    if (sortedStandings.some((r) => r.clubId === focusedClubId)) return focusedClubId;
    return sortedStandings[0]?.clubId ?? focusedClubId;
  }, [sortedStandings, focusedClubId]);

  const focusedRankIdx = sortedStandings.findIndex((r) => r.clubId === effectiveFocusedId);
  const focusedRank = focusedRankIdx >= 0 ? focusedRankIdx + 1 : 1;
  const focusedRow =
    sortedStandings[focusedRankIdx] ??
    sortedStandings[0] ?? {
      clubId: effectiveFocusedId,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      points: 0,
      form: [],
    };
  const focusedClub = state.clubs[focusedRow.clubId];
  const bannerTheme = useMemo(() => getTeamFocusBannerTheme(focusedClub), [focusedClub]);

  const gd = focusedRow.goalsFor - focusedRow.goalsAgainst;
  const gdStr = gd >= 0 ? `+${gd}` : `${gd}`;
  const lastFiveSlots: (('W' | 'D' | 'L') | null)[] = useMemo(() => {
    const recent = focusedRow.form.slice(-5);
    const padCount = Math.max(0, 5 - recent.length);
    return [...recent, ...Array<'W' | 'D' | 'L' | null>(padCount).fill(null)];
  }, [focusedRow.form]);

  const objectiveLabel = focusedClub
    ? formatBoardObjectiveItalian(focusedClub.boardObjective, focusedClub.prestige, league.tier)
    : 'Obiettivo Stagionale';

  const nextMatchCtx = useMemo(
    () =>
      getNextMatchdayContext(
        league,
        state.fixtures,
        focusedRow.clubId,
        roundOverride
      ),
    [league, state.fixtures, focusedRow.clubId, roundOverride]
  );

  const rankHistory = useMemo(
    () => computeLeagueRankHistory(league, state.fixtures),
    [league, state.fixtures]
  );

  const statLeaders = useMemo(
    () => computeLeagueStatLeaders(league.standings, Object.values(state.players)),
    [league.standings, state.players]
  );

  // Chart dimensions & coordinates (inverted Y: rank 1 at top, N at bottom)
  const teamCount = Math.max(2, sortedStandings.length);
  const svgW = 460;
  const svgH = 152;
  const padL = 32;
  const padR = 14;
  const padT = 12;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const maxX = Math.max(2, rankHistory.totalMatchweeks);

  const xForMw = (mw: number) =>
    padL + ((Math.max(1, Math.min(maxX, mw)) - 1) / Math.max(1, maxX - 1)) * plotW;
  const yForRank = (r: number) =>
    padT + ((Math.max(1, Math.min(teamCount, r)) - 1) / Math.max(1, teamCount - 1)) * plotH;

  const yTicks = useMemo(() => {
    const raw = [1, 5, 10, 15, teamCount];
    return Array.from(new Set(raw.filter((v) => v >= 1 && v <= teamCount))).sort((a, b) => a - b);
  }, [teamCount]);

  const xTicks = useMemo(() => {
    const ticks = [1];
    for (let m = 5; m < rankHistory.totalMatchweeks; m += 5) {
      ticks.push(m);
    }
    if (!ticks.includes(rankHistory.totalMatchweeks)) {
      ticks.push(rankHistory.totalMatchweeks);
    }
    return ticks;
  }, [rankHistory.totalMatchweeks]);

  const focusedSeriesColor = '#ffffff';

  const chartSeries = useMemo(() => {
    const items: { clubId: string; color: string; isFocused: boolean }[] = [];
    compareClubIds
      .filter((cid) => cid !== focusedRow.clubId && state.clubs[cid])
      .slice(0, 3)
      .forEach((cid, i) => {
        items.push({
          clubId: cid,
          color: COMPARE_PALETTE[i % COMPARE_PALETTE.length],
          isFocused: false,
        });
      });
    items.push({
      clubId: focusedRow.clubId,
      color: focusedSeriesColor,
      isFocused: true,
    });
    return items;
  }, [compareClubIds, focusedRow.clubId, focusedSeriesColor, state.clubs]);

  const toggleCompareClub = (clubId: string) => {
    if (clubId === focusedRow.clubId) return;
    setCompareClubIds((prev) =>
      prev.includes(clubId)
        ? prev.filter((id) => id !== clubId)
        : prev.length >= 3
          ? [...prev.slice(1), clubId]
          : [...prev, clubId]
    );
  };

  const spotlightFix = nextMatchCtx.clubFixture;
  const homeClub = spotlightFix ? state.clubs[spotlightFix.homeClubId] : undefined;
  const awayClub = spotlightFix ? state.clubs[spotlightFix.awayClubId] : undefined;

  return (
    <div className="flex flex-col gap-2 h-full min-h-0">
      {/* ============================================================ */}
      {/* A. TEAM FOCUS HERO BANNER + LAST 5 + SEASON OBJECTIVE        */}
      {/* ============================================================ */}
      <AuraCard
        delayIndex={0}
        breathing
        auraColor="rgba(255, 255, 255, 0.16)"
        borderColor={focusedSeriesColor}
        className="shrink-0 pb-panel overflow-hidden flex flex-col"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={focusedRow.clubId}
            initial={{ opacity: 0.72 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0.72 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            style={{ background: bannerTheme.background, color: bannerTheme.textColor }}
            className={`relative px-3.5 py-2.5 flex items-center gap-3 overflow-hidden ${
              bannerTheme.isLightBanner ? '' : 'pb-preserve-dark'
            }`}
          >
            {/* Subtle architectural stadium motif on the right */}
            <svg
              aria-hidden="true"
              viewBox="0 0 220 110"
              className="pointer-events-none select-none absolute right-0 top-0 h-full w-44 opacity-20"
            >
              <path d="M 35 110 L 220 28 L 220 110 Z" fill="currentColor" opacity="0.22" />
              <path d="M 85 110 Q 150 42 220 42" fill="none" stroke="currentColor" strokeWidth="3" />
              <path d="M 105 110 Q 160 58 220 58" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <line x1="20" y1="95" x2="220" y2="12" stroke="currentColor" strokeWidth="1" opacity="0.5" />
            </svg>

            <div className="relative z-10 shrink-0 rounded-xl bg-white/10 p-1.5 backdrop-blur-sm border border-white/15 shadow-lg">
              <ClubCrest club={focusedClub} size="xl" />
            </div>

            <div className="relative z-10 min-w-0 flex-1">
              <h3
                style={{ color: bannerTheme.textColor }}
                className="font-display text-2xl sm:text-[26px] font-black uppercase tracking-wide leading-none truncate"
              >
                {focusedClub?.name ?? 'Club'}
              </h3>
              <div
                style={{ color: bannerTheme.mutedColor }}
                className="text-xs font-bold mt-1"
              >
                {focusedRank}° in classifica
              </div>
              <div
                style={{ color: bannerTheme.mutedColor }}
                className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono-num font-bold"
              >
                <span>
                  <AnimatedNumber value={focusedRow.points} mode="subtle" /> PT
                </span>
                <span aria-hidden="true">•</span>
                <span>
                  <AnimatedNumber value={focusedRow.goalsFor} mode="subtle" /> GF
                </span>
                <span aria-hidden="true">•</span>
                <span>
                  <AnimatedNumber value={focusedRow.goalsAgainst} mode="subtle" /> GA
                </span>
                <span aria-hidden="true">|</span>
                <span>{gdStr}</span>
                {focusedRow.played > 0 && (
                  <>
                    <span aria-hidden="true">•</span>
                    <span>
                      {focusedRow.won}W-{focusedRow.drawn}D-{focusedRow.lost}L
                    </span>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-white/10 px-3 py-2 gap-2 sm:gap-0">
          <div className="sm:pr-3 flex flex-col justify-center gap-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Ultime 5 Partite
            </span>
            <div className="flex items-center gap-1.5">
              {lastFiveSlots.map((res, i) => (
                <span
                  key={i}
                  title={
                    res === 'W'
                      ? 'Vittoria'
                      : res === 'D'
                        ? 'Pareggio'
                        : res === 'L'
                          ? 'Sconfitta'
                          : 'Da disputare'
                  }
                  className={`h-7 w-7 rounded-full border text-[11px] font-extrabold inline-flex items-center justify-center transition-transform duration-150 hover:scale-110 ${
                    res === 'W'
                      ? 'border-emerald-400/50 bg-emerald-500/25 text-emerald-300'
                      : res === 'D'
                        ? 'border-slate-400/40 bg-slate-600/35 text-slate-200'
                        : res === 'L'
                          ? 'border-rose-400/50 bg-rose-500/25 text-rose-300'
                          : 'border-white/15 bg-white/[0.06] text-slate-400'
                  }`}
                >
                  {res ?? '-'}
                </span>
              ))}
            </div>
          </div>

          <div className="sm:pl-3.5 pt-2 sm:pt-0 flex flex-col justify-center gap-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Obiettivo Stagionale
            </span>
            <div className="flex items-center gap-2">
              <Star className="h-5 w-5 shrink-0 fill-white text-white" />
              <span className="text-xs font-extrabold text-white leading-tight">
                {objectiveLabel}
              </span>
            </div>
          </div>
        </div>
      </AuraCard>

      {/* ============================================================ */}
      {/* B. PROSSIMA GIORNATA + ESPANSIONE ALTRE PARTITE              */}
      {/* ============================================================ */}
      <AuraCard
        delayIndex={1}
        auraColor="rgba(255, 255, 255, 0.14)"
        className="shrink-0 pb-panel px-3 py-2 space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
            <Calendar className="h-3.5 w-3.5 text-white" />
            <span>Prossima Giornata</span>
          </div>
          <div className="flex items-center gap-1.5">
            {showAllRoundMatches && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Giornata precedente"
                  disabled={nextMatchCtx.matchweek <= 1}
                  onClick={() => setRoundOverride(Math.max(1, nextMatchCtx.matchweek - 1))}
                  className="h-6 w-6 rounded-full border border-white/15 bg-black/25 text-slate-300 inline-flex items-center justify-center hover:border-white/40 disabled:opacity-35"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Giornata successiva"
                  disabled={nextMatchCtx.matchweek >= nextMatchCtx.totalMatchweeks}
                  onClick={() =>
                    setRoundOverride(
                      Math.min(nextMatchCtx.totalMatchweeks, nextMatchCtx.matchweek + 1)
                    )
                  }
                  className="h-6 w-6 rounded-full border border-white/15 bg-black/25 text-slate-300 inline-flex items-center justify-center hover:border-white/40 disabled:opacity-35"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <span className="text-[11px] font-bold text-slate-300 font-mono-num">
              Giornata {nextMatchCtx.matchweek} di {nextMatchCtx.totalMatchweeks}
            </span>
          </div>
        </div>

        {spotlightFix && homeClub && awayClub ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0 flex flex-col items-center">
              <div className="w-full flex items-center justify-center gap-2.5 sm:gap-3.5">
                <button
                  type="button"
                  onClick={() => onSelectClub(homeClub.id)}
                  className="flex items-center justify-end gap-2 min-w-0 max-w-[44%] hover:opacity-85 transition"
                >
                  <span
                    className={`text-xs sm:text-sm font-extrabold truncate ${
                      homeClub.id === focusedRow.clubId ? 'text-white underline decoration-white/60 underline-offset-2' : 'text-slate-200'
                    }`}
                  >
                    {homeClub.name}
                  </span>
                  <ClubCrest club={homeClub} size="md" />
                </button>

                <span className="shrink-0 font-mono-num text-sm font-black text-slate-300 px-1">
                  {spotlightFix.played && spotlightFix.result
                    ? `${spotlightFix.result.stats.homeGoals} - ${spotlightFix.result.stats.awayGoals}`
                    : '—'}
                </span>

                <button
                  type="button"
                  onClick={() => onSelectClub(awayClub.id)}
                  className="flex items-center justify-start gap-2 min-w-0 max-w-[44%] hover:opacity-85 transition"
                >
                  <ClubCrest club={awayClub} size="md" />
                  <span
                    className={`text-xs sm:text-sm font-extrabold truncate ${
                      awayClub.id === focusedRow.clubId ? 'text-white underline decoration-white/60 underline-offset-2' : 'text-slate-200'
                    }`}
                  >
                    {awayClub.name}
                  </span>
                </button>
              </div>
              <div className="text-[11px] font-medium text-slate-400 mt-0.5">
                {formatItalianMatchDateTime(spotlightFix.scheduledDate, spotlightFix.id)}
              </div>
            </div>

            <button
              type="button"
              aria-expanded={showAllRoundMatches}
              title={
                showAllRoundMatches
                  ? 'Nascondi tutte le partite della giornata'
                  : 'Consulta tutte le partite della giornata'
              }
              onClick={() => setShowAllRoundMatches((v) => !v)}
              className="shrink-0 h-8 w-8 rounded-full border border-white/15 bg-black/25 text-slate-300 inline-flex items-center justify-center hover:border-white/60 hover:text-white transition"
            >
              {showAllRoundMatches ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          </div>
        ) : (
          <div className="text-xs text-slate-400 py-2 text-center">
            {focusedRow.played > 0
              ? 'Calendario completato per questa stagione.'
              : 'Calendario in attesa di avvio.'}
          </div>
        )}

        {showAllRoundMatches && nextMatchCtx.allRoundFixtures.length > 0 && (
          <div className="border-t border-white/10 pt-2 max-h-[126px] overflow-y-auto space-y-1 pr-1">
            {nextMatchCtx.allRoundFixtures.map((fix) => {
              const hc = state.clubs[fix.homeClubId];
              const ac = state.clubs[fix.awayClubId];
              const involvesFocused =
                fix.homeClubId === focusedRow.clubId || fix.awayClubId === focusedRow.clubId;
              return (
                <div
                  key={fix.id}
                  className={`grid grid-cols-[1fr_44px_1fr] items-center rounded-lg px-2 py-1 text-[11px] border ${
                    involvesFocused
                      ? 'border-white/45 bg-white/10'
                      : 'border-white/10 bg-black/20'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => hc && onSelectClub(hc.id)}
                    className="flex items-center gap-1.5 min-w-0 truncate text-left hover:underline"
                  >
                    <ClubCrest club={hc} size="xs" />
                    <span className="truncate font-semibold text-white">
                      {hc?.shortName ?? hc?.name}
                    </span>
                  </button>
                  <span className="text-center font-mono-num font-bold text-slate-300">
                    {fix.played && fix.result
                      ? `${fix.result.stats.homeGoals}-${fix.result.stats.awayGoals}`
                      : 'vs'}
                  </span>
                  <button
                    type="button"
                    onClick={() => ac && onSelectClub(ac.id)}
                    className="flex items-center justify-end gap-1.5 min-w-0 truncate text-right hover:underline"
                  >
                    <span className="truncate font-semibold text-white">
                      {ac?.shortName ?? ac?.name}
                    </span>
                    <ClubCrest club={ac} size="xs" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </AuraCard>

      {/* ============================================================ */}
      {/* C. ANDAMENTO IN STAGIONE (INVERTED-Y RANK CHART + COMPARE)   */}
      {/* ============================================================ */}
      <AuraCard
        delayIndex={2}
        auraColor="rgba(255, 255, 255, 0.14)"
        className="flex-1 min-h-[146px] pb-panel px-3 py-2 flex flex-col justify-between relative"
      >
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
            <TrendingUp className="h-3.5 w-3.5 text-white" />
            <span>Andamento in Stagione</span>
            {rankHistory.maxPlayedMw === 0 && (
              <span
                title="Giornata 1: nessuna gara disputata"
                aria-label="Giornata 1: nessuna gara disputata"
                className="inline-flex items-center justify-center h-4 w-4 rounded-full border border-white/25 bg-white/10 text-white"
              >
                <AlertCircle className="h-2.5 w-2.5" />
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 relative">
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/30 px-2 py-0.5 text-[10px] font-bold text-white">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: focusedSeriesColor }}
              />
              {focusedClub?.shortName ?? focusedClub?.name}
            </span>

            {compareClubIds
              .filter((cid) => cid !== focusedRow.clubId && state.clubs[cid])
              .map((cid, idx) => {
                const c = state.clubs[cid];
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => toggleCompareClub(cid)}
                    title={`Rimuovi ${c.name}`}
                    className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/30 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:border-rose-400/50"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: COMPARE_PALETTE[idx % COMPARE_PALETTE.length] }}
                    />
                    {c.shortName}
                    <X className="h-2.5 w-2.5 text-slate-400" />
                  </button>
                );
              })}

            <button
              type="button"
              onClick={() => setCompareOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/25 px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:border-white/60 hover:text-white"
            >
              <Plus className="h-2.5 w-2.5" />
              Confronta
            </button>

            {compareOpen && (
              <div className="absolute right-0 top-full mt-1 z-30 w-52 max-h-44 overflow-y-auto rounded-xl border border-white/15 bg-slate-950/95 p-1.5 shadow-2xl pb-preserve-dark space-y-0.5">
                {sortedStandings
                  .filter((r) => r.clubId !== focusedRow.clubId)
                  .map((r) => {
                    const c = state.clubs[r.clubId];
                    const active = compareClubIds.includes(r.clubId);
                    return (
                      <button
                        key={r.clubId}
                        type="button"
                        onClick={() => toggleCompareClub(r.clubId)}
                        className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] font-semibold text-left ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0 truncate">
                          <ClubCrest club={c} size="xs" />
                          <span className="truncate">{c?.name}</span>
                        </span>
                        {active && <span className="text-[10px] font-black">✓</span>}
                      </button>
                    );
                  })}
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 flex items-center justify-center relative pt-1">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-full max-h-[136px] overflow-visible"
            role="img"
            aria-label={`Andamento posizione in classifica per ${focusedClub?.name}`}
          >
            {/* Horizontal rank grid lines (1° at top -> N° at bottom) */}
            {yTicks.map((tick) => {
              const y = yForRank(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    x2={svgW - padR}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity="0.12"
                    strokeDasharray={tick === 1 ? undefined : '3 3'}
                  />
                  <text
                    x={padL - 6}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="9"
                    fontWeight="700"
                    fill="currentColor"
                    opacity="0.65"
                  >
                    {tick}°
                  </text>
                </g>
              );
            })}

            {/* Vertical faint guide ticks */}
            {xTicks.map((mw) => {
              const x = xForMw(mw);
              return (
                <g key={mw}>
                  <line
                    x1={x}
                    x2={x}
                    y1={padT}
                    y2={svgH - padB}
                    stroke="currentColor"
                    strokeOpacity="0.06"
                  />
                  <text
                    x={x}
                    y={svgH - 6}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="600"
                    fill="currentColor"
                    opacity="0.65"
                  >
                    {mw}
                  </text>
                </g>
              );
            })}

            {/* Team position polylines & interactive points */}
            {chartSeries.map((series) => {
              const pts = rankHistory.historyByClub[series.clubId] ?? [];
              if (pts.length === 0) return null;
              const poly = pts.map((pt) => `${xForMw(pt.mw).toFixed(1)},${yForRank(pt.rank).toFixed(1)}`).join(' ');
              return (
                <g key={series.clubId}>
                  {pts.length >= 2 && (
                    <polyline
                      fill="none"
                      stroke={series.color}
                      strokeWidth={series.isFocused ? 2.6 : 1.7}
                      strokeOpacity={series.isFocused ? 0.96 : 0.78}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={poly}
                    />
                  )}
                  {pts.map((pt) => {
                    const cx = xForMw(pt.mw);
                    const cy = yForRank(pt.rank);
                    return (
                      <circle
                        key={`${series.clubId}-${pt.mw}`}
                        cx={cx}
                        cy={cy}
                        r={series.isFocused ? 3.2 : 2.3}
                        fill={series.color}
                        stroke="#0b0f17"
                        strokeWidth={1}
                        className="cursor-pointer"
                        onMouseEnter={() =>
                          setHoveredPoint({
                            clubId: series.clubId,
                            mw: pt.mw,
                            rank: pt.rank,
                            points: pt.points,
                            x: cx,
                            y: cy,
                          })
                        }
                        onMouseLeave={() => setHoveredPoint(null)}
                      />
                    );
                  })}
                </g>
              );
            })}
          </svg>

          {hoveredPoint && (
            <div className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 rounded-lg border border-white/15 bg-slate-950/95 px-2.5 py-1 text-[10.5px] font-bold text-white shadow-lg pb-preserve-dark">
              {state.clubs[hoveredPoint.clubId]?.shortName} • G{hoveredPoint.mw} • {hoveredPoint.rank}° ({hoveredPoint.points} PT)
            </div>
          )}
        </div>
      </AuraCard>

      {/* ============================================================ */}
      {/* D. STATISTICHE CAMPIONATO (MARCATORI / ASSIST / DIFESA)      */}
      {/* ============================================================ */}
      <AuraCard
        delayIndex={3}
        auraColor="rgba(255, 255, 255, 0.14)"
        className="shrink-0 pb-panel px-3 py-2 space-y-1.5"
      >
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
          <BarChart3 className="h-3.5 w-3.5 text-white" />
          <span>Statistiche Campionato</span>
        </div>

        <div className="grid grid-cols-3 divide-x divide-white/10">
          {/* Top Scorer */}
          <div className="pr-2.5 flex items-center gap-2 min-w-0">
            {statLeaders.topScorer ? (
              <button
                type="button"
                onClick={() => onInspectPlayer(statLeaders.topScorer!)}
                className="flex items-center gap-2 min-w-0 text-left hover:opacity-85 transition"
              >
                <PlayerAvatar player={statLeaders.topScorer} size="xs" variant="cutout" />
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400 truncate">
                    Miglior marcatore
                  </div>
                  <div className="text-xs font-extrabold text-white truncate">
                    {statLeaders.topScorer.lastName}
                  </div>
                  <div className="text-[11px] font-mono-num font-bold text-white">
                    {statLeaders.topScorer.seasonStats.goals} gol
                  </div>
                </div>
              </button>
            ) : (
              <>
                <div className="h-7 w-7 shrink-0 rounded-full bg-white/10 flex items-center justify-center text-slate-300">
                  <CircleDot className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400 truncate">
                    Miglior marcatore
                  </div>
                  <div className="text-xs font-extrabold text-white">—</div>
                  <div className="text-[11px] font-mono-num font-bold text-slate-300">0 gol</div>
                </div>
              </>
            )}
          </div>

          {/* Top Assister */}
          <div className="px-2.5 flex items-center gap-2 min-w-0">
            {statLeaders.topAssister ? (
              <button
                type="button"
                onClick={() => onInspectPlayer(statLeaders.topAssister!)}
                className="flex items-center gap-2 min-w-0 text-left hover:opacity-85 transition"
              >
                <PlayerAvatar player={statLeaders.topAssister} size="xs" variant="cutout" />
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400 truncate">
                    Miglior assistman
                  </div>
                  <div className="text-xs font-extrabold text-white truncate">
                    {statLeaders.topAssister.lastName}
                  </div>
                  <div className="text-[11px] font-mono-num font-bold text-cyan-300">
                    {statLeaders.topAssister.seasonStats.assists} assist
                  </div>
                </div>
              </button>
            ) : (
              <>
                <div className="h-7 w-7 shrink-0 rounded-full bg-white/10 flex items-center justify-center text-slate-300">
                  <Footprints className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400 truncate">
                    Miglior assistman
                  </div>
                  <div className="text-xs font-extrabold text-white">—</div>
                  <div className="text-[11px] font-mono-num font-bold text-slate-300">0 assist</div>
                </div>
              </>
            )}
          </div>

          {/* Best Defense */}
          <div className="pl-2.5 flex items-center gap-2 min-w-0">
            {statLeaders.bestDefense ? (
              <button
                type="button"
                onClick={() => onSelectClub(statLeaders.bestDefense!.row.clubId)}
                className="flex items-center gap-2 min-w-0 text-left hover:opacity-85 transition"
              >
                <ClubCrest club={state.clubs[statLeaders.bestDefense.row.clubId]} size="sm" />
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400 truncate">
                    Miglior difesa
                  </div>
                  <div className="text-xs font-extrabold text-white truncate">
                    {state.clubs[statLeaders.bestDefense.row.clubId]?.shortName ??
                      state.clubs[statLeaders.bestDefense.row.clubId]?.name}
                  </div>
                  <div className="text-[11px] font-mono-num font-bold text-emerald-300">
                    {statLeaders.bestDefense.goalsAgainst} gol
                  </div>
                </div>
              </button>
            ) : (
              <>
                <div className="h-7 w-7 shrink-0 rounded-full bg-white/10 flex items-center justify-center text-slate-300">
                  <Shield className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-slate-400 truncate">
                    Miglior difesa
                  </div>
                  <div className="text-xs font-extrabold text-white">—</div>
                  <div className="text-[11px] font-mono-num font-bold text-slate-300">0 gol</div>
                </div>
              </>
            )}
          </div>
        </div>
      </AuraCard>
    </div>
  );
};
