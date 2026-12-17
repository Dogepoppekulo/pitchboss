import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowDownRight, ArrowUpRight, Calendar, Globe, ShieldAlert, Star, Trophy } from 'lucide-react';
import { formatShortCalendarDate } from '../../core-domain/calendar';
import {
  UEFA_COUNTRY_QUOTAS,
  createInitialUefaCoefficients,
} from '../../core-domain/european-cups';
import {
  CareerState,
  CupCompetition,
  CupRoundMatch,
} from '../../core-domain/types';
import {
  DEFAULT_UEFA_RULESETS,
  EuropeanCompetitionId,
  KnockoutTieNode,
} from '../../core-domain/uefa-ruleset';
import { ClubCrest } from './ClubCrest';
import { CountryFlag } from './CountryFlag';
import { UefaRegistrationModal } from './UefaRegistrationModal';
import type { UefaRegistrationWindow } from '../../core-domain/ffp-agreements';
import { formatMoney } from '../utils/format';

interface EuropeanHubPanelProps {
  state: CareerState;
  europeanCups: CupCompetition[];
  selectedCupId?: string;
  onSelectCupId?: (cupId: string) => void;
  onSubmitUefaRegistration?: (
    listAPlayerIds: string[],
    window: UefaRegistrationWindow
  ) => { ok: boolean; message: string };
}

type EuroSubTab = 'table' | 'qualifying' | 'fixtures' | 'bracket' | 'rules';

const COMP_META: Record<
  EuropeanCompetitionId,
  {
    color: string;
    gradient: string;
    badgeCls: string;
    trophyCls: string;
    borderCls: string;
    matchDaysLabel: string;
  }
> = {
  UCL: {
    color: '#2563eb',
    gradient: 'linear-gradient(160deg, rgba(30, 58, 138, 0.42), rgba(8, 14, 34, 0.96))',
    badgeCls: 'bg-blue-500/25 text-blue-200 border border-blue-400/45',
    trophyCls: 'text-blue-400',
    borderCls: 'border-blue-400',
    matchDaysLabel: 'Tue / Wed',
  },
  UEL: {
    color: '#f97316',
    gradient: 'linear-gradient(160deg, rgba(154, 52, 18, 0.42), rgba(20, 11, 7, 0.96))',
    badgeCls: 'bg-orange-500/25 text-orange-200 border border-orange-400/45',
    trophyCls: 'text-orange-400',
    borderCls: 'border-orange-400',
    matchDaysLabel: 'Thursday',
  },
  UECL: {
    color: '#10b981',
    gradient: 'linear-gradient(160deg, rgba(6, 95, 70, 0.42), rgba(6, 20, 15, 0.96))',
    badgeCls: 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/45',
    trophyCls: 'text-emerald-400',
    borderCls: 'border-emerald-400',
    matchDaysLabel: 'Thursday',
  },
};

export const EuropeanHubPanel: React.FC<EuropeanHubPanelProps> = ({
  state,
  europeanCups,
  selectedCupId: controlledCupId,
  onSelectCupId,
  onSubmitUefaRegistration,
}) => {
  const userClubId = state.userClubId;
  const defaultCup =
    europeanCups.find((c) => c.participatingClubIds.includes(userClubId)) ??
    europeanCups[0];

  const [internalCupId, setInternalCupId] = useState<string>(
    defaultCup?.id ?? 'cup-ucl'
  );
  const selectedCupId = controlledCupId ?? internalCupId;
  const setSelectedCupId = onSelectCupId ?? setInternalCupId;
  const isControlled = controlledCupId !== undefined;

  const [subTab, setSubTab] = useState<EuroSubTab>('table');
  const [selectedRoundIdx, setSelectedRoundIdx] = useState<number | null>(null);
  const [qualRoundFilter, setQualRoundFilter] = useState<'ALL' | 'Q1' | 'Q2' | 'Q3' | 'PO'>('ALL');
  const [qualPathFilter, setQualPathFilter] = useState<'ALL' | 'CHAMPIONS' | 'LEAGUE' | 'MAIN'>('ALL');
  const [regModalOpen, setRegModalOpen] = useState(false);

  const activeCup =
    europeanCups.find((c) => c.id === selectedCupId) ?? europeanCups[0];

  useEffect(() => {
    setSelectedRoundIdx(null);
    setQualRoundFilter('ALL');
    setQualPathFilter('ALL');
  }, [activeCup?.id]);

  const compId = (activeCup?.tier === 'UCL' ||
  activeCup?.tier === 'UEL' ||
  activeCup?.tier === 'UECL'
    ? activeCup.tier
    : 'UCL') as EuropeanCompetitionId;
  const meta = COMP_META[compId];
  const ruleSet = activeCup?.ruleSet ?? DEFAULT_UEFA_RULESETS[compId];

  const displayRoundIdx =
    selectedRoundIdx !== null &&
    activeCup &&
    selectedRoundIdx < activeCup.rounds.length
      ? selectedRoundIdx
      : activeCup?.currentRoundIndex ?? 0;

  const roundMatches = useMemo(() => {
    if (!activeCup) return [];
    return activeCup.matches.filter((m) => m.roundIndex === displayRoundIdx);
  }, [activeCup, displayRoundIdx]);

  const uefaCoeff = state.uefaCoefficients ?? createInitialUefaCoefficients();
  const assocRows = useMemo(() => {
    return Object.values(uefaCoeff.associations).sort(
      (a, b) => b.rolling5YearScore - a.rolling5YearScore
    );
  }, [uefaCoeff.associations]);

  const userDisciplineList = useMemo(() => {
    if (!activeCup?.disciplineByPlayer) return [];
    return Object.values(activeCup.disciplineByPlayer)
      .filter((d) => {
        const p = state.players[d.playerId];
        return (
          p &&
          p.clubId === userClubId &&
          (d.yellowCardsActive > 0 ||
            d.pendingSuspensionMatches > 0 ||
            d.redCardsSeason > 0)
        );
      })
      .sort((a, b) => b.pendingSuspensionMatches - a.pendingSuspensionMatches || b.yellowCardsActive - a.yellowCardsActive);
  }, [activeCup?.disciplineByPlayer, state.players, userClubId]);

  const qualifyingTies = activeCup?.qualifyingSummary ?? [];
  const clubCountryById = useMemo(() => {
    const leagueCountry = new Map(state.leagues.map((l) => [l.id, l.country]));
    const out = new Map<string, string>();
    for (const c of Object.values(state.clubs)) {
      const country = leagueCountry.get(c.leagueId);
      if (country) out.set(c.id, country);
    }
    return out;
  }, [state.clubs, state.leagues]);

  const qualifyingPaths = useMemo(
    () => Array.from(new Set(qualifyingTies.map((t) => t.path))),
    [qualifyingTies]
  );

  const filteredQualifyingTies = useMemo(
    () =>
      qualifyingTies.filter(
        (t) =>
          (qualRoundFilter === 'ALL' || t.round === qualRoundFilter) &&
          (qualPathFilter === 'ALL' || t.path === qualPathFilter)
      ),
    [qualifyingTies, qualRoundFilter, qualPathFilter]
  );

  if (!activeCup) return null;

  const isSwiss36 = activeCup.format === 'UEFA_SWISS_36';
  const tableRows = activeCup.leaguePhaseTable ?? [];

  const renderTieCard = (tie: KnockoutTieNode) => {
    const leg1: CupRoundMatch | undefined = tie.leg1MatchId
      ? activeCup.matches.find((m) => m.id === tie.leg1MatchId)
      : undefined;
    const leg2: CupRoundMatch | undefined = tie.leg2MatchId
      ? activeCup.matches.find((m) => m.id === tie.leg2MatchId)
      : undefined;
    const seeded = tie.seededClubId ? state.clubs[tie.seededClubId] : null;
    const unseeded = tie.unseededClubId ? state.clubs[tie.unseededClubId] : null;

    const aggSeeded =
      leg1 && leg2 && leg1.played && leg2.played
        ? (leg1.awayGoals ?? 0) + (leg2.homeGoals ?? 0)
        : null;
    const aggUnseeded =
      leg1 && leg2 && leg1.played && leg2.played
        ? (leg1.homeGoals ?? 0) + (leg2.awayGoals ?? 0)
        : null;

    return (
      <div
        key={tie.tieId}
        className="rounded-xl border border-white/10 bg-slate-950/65 p-2.5 space-y-1.5 text-xs"
      >
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span className="font-mono-num">
            {tie.stage === 'FINAL' ? activeCup.finalVenue ?? 'Final' : `${tie.bracketSide} #${tie.slotIndex + 1}`}
          </span>
          {leg2?.penalties && (
            <span className="text-amber-300 font-bold">
              ET/P {leg2.penalties.home}-{leg2.penalties.away}
            </span>
          )}
          {!leg2?.penalties && leg2?.wentToExtraTime && (
            <span className="text-sky-300 font-bold">AET</span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <span
            className={`flex items-center gap-1.5 min-w-0 truncate ${
              tie.seededClubId === userClubId
                ? 'text-white font-extrabold'
                : tie.winnerClubId === tie.seededClubId
                  ? 'text-white font-bold'
                  : 'text-slate-200'
            }`}
          >
            {seeded && <ClubCrest club={seeded} size="xs" />}
            <span className="truncate">
              {seeded ? seeded.shortName : 'TBD'}
              {tie.seededRank ? ` (#${tie.seededRank})` : ''}
            </span>
          </span>
          <span className="font-mono-num font-bold text-white shrink-0">
            {tie.stage === 'FINAL' && leg1?.played
              ? leg1.homeGoals
              : aggSeeded !== null
                ? aggSeeded
                : leg1?.played
                  ? `${leg1.awayGoals ?? 0}`
                  : '-'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span
            className={`flex items-center gap-1.5 min-w-0 truncate ${
              tie.unseededClubId === userClubId
                ? 'text-white font-extrabold'
                : tie.winnerClubId === tie.unseededClubId
                  ? 'text-white font-bold'
                  : 'text-slate-300'
            }`}
          >
            {unseeded && <ClubCrest club={unseeded} size="xs" />}
            <span className="truncate">
              {unseeded ? unseeded.shortName : 'TBD'}
              {tie.unseededRank ? ` (#${tie.unseededRank})` : ''}
            </span>
          </span>
          <span className="font-mono-num font-bold text-white shrink-0">
            {tie.stage === 'FINAL' && leg1?.played
              ? leg1.awayGoals
              : aggUnseeded !== null
                ? aggUnseeded
                : leg1?.played
                  ? `${leg1.homeGoals ?? 0}`
                  : '-'}
          </span>
        </div>
      </div>
    );
  };

  const infoTooltip = [
    activeCup.historicalFormatNote ?? `${meta.matchDaysLabel} • No Post-League Drop-Down`,
    activeCup.defendingChampionName ? `Defending Champion: ${activeCup.defendingChampionName}` : undefined,
    `Final: ${activeCup.finalVenue ?? 'UEFA Stadium'}`,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <div
      style={{ background: meta.gradient, borderColor: `${meta.color}55` }}
      className="flex-1 min-h-0 pb-panel relative overflow-hidden p-3.5 flex flex-col gap-2.5"
    >
      <div
        className="pointer-events-none absolute top-0 left-0 right-0 h-1"
        style={{ backgroundColor: meta.color }}
      />

      {/* Competition Header Banner (STANDINGS style) */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
        {!isControlled ? (
          <div
            role="tablist"
            aria-label="UEFA European Competitions"
            className="flex items-center gap-2 overflow-x-auto scrollbar-none"
          >
            {europeanCups.map((cup) => {
              const cTier = (cup.tier === 'UCL' || cup.tier === 'UEL' || cup.tier === 'UECL'
                ? cup.tier
                : 'UCL') as EuropeanCompetitionId;
              const cMeta = COMP_META[cTier];
              const selected = cup.id === activeCup.id;
              const userInCup = cup.participatingClubIds.includes(userClubId);
              return (
                <button
                  key={cup.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setSelectedCupId(cup.id);
                    setSelectedRoundIdx(null);
                    setQualRoundFilter('ALL');
                    setQualPathFilter('ALL');
                  }}
                  className={`relative shrink-0 inline-flex items-center gap-2 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider transition border-b-2 ${
                    selected
                      ? `${cMeta.borderCls} text-white bg-white/10 rounded-t-lg`
                      : 'border-transparent text-slate-300 hover:text-white'
                  }`}
                >
                  <Trophy className={`h-3.5 w-3.5 ${cMeta.trophyCls}`} />
                  <span>{cup.shortName}</span>
                  {userInCup && (
                    <span className="h-1.5 w-1.5 rounded-full bg-white" aria-label="User club participating" />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className={`h-5 w-5 shrink-0 ${meta.trophyCls}`} />
            <h2 className="font-display text-base sm:text-lg font-extrabold uppercase text-white truncate">
              {activeCup.name}
            </h2>
            <span className="relative group inline-flex items-center shrink-0">
              <button
                type="button"
                aria-label="Competition format & rules"
                title={infoTooltip}
                className="h-5 w-5 rounded-full border border-white/25 bg-white/10 text-white inline-flex items-center justify-center hover:bg-white hover:text-slate-950 transition"
              >
                <AlertCircle className="h-3.5 w-3.5" />
              </button>
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute left-0 top-full mt-1.5 z-40 w-72 rounded-lg border border-white/15 bg-slate-950/95 px-2.5 py-2 text-[11px] font-medium text-slate-200 shadow-xl">
                {infoTooltip}
              </span>
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className={`rounded-full px-2.5 py-0.5 font-bold font-mono-num ${meta.badgeCls}`}>
            {activeCup.championClubId
              ? `Champion: ${state.clubs[activeCup.championClubId]?.shortName}`
              : `${activeCup.rounds[activeCup.currentRoundIndex]} (${formatShortCalendarDate(
                  activeCup.roundDates?.[activeCup.currentRoundIndex] ?? state.currentDate
                )})`}
          </span>
          <button
            type="button"
            onClick={() => setRegModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-slate-200 transition"
          >
            UEFA List A / B
          </button>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div
        role="tablist"
        aria-label="European competition sections"
        className="shrink-0 flex items-center gap-4 border-b border-white/10 overflow-x-auto scrollbar-none"
      >
        {(
          [
            {
              id: 'table',
              label: activeCup.format === 'KNOCKOUT' ? 'Match & Format' : `League Phase (${tableRows.length || 36})`,
            },
            {
              id: 'qualifying',
              label:
                qualifyingTies.length > 0
                  ? `Qualifying Q1–PO (${qualifyingTies.length})`
                  : 'Qualifying Q1–PO',
            },
            { id: 'fixtures', label: 'Fixtures & Schedule' },
            { id: 'bracket', label: 'Knockout Bracket' },
            { id: 'rules', label: 'UEFA Ranking & Art. 52.04' },
          ] as const
        ).map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(t.id)}
              className={`shrink-0 pb-2 text-xs font-bold transition border-b-2 ${
                active
                  ? `${meta.borderCls} text-white`
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: 36-Club League Phase Table or Single-Match Knockout */}
      {subTab === 'table' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {!isSwiss36 ? (
            <div className="flex-1 min-h-0 rounded-xl bg-slate-950/45 p-4 flex flex-col gap-3 overflow-y-auto">
              <div className="text-xs text-slate-300">
                {activeCup.historicalFormatNote ?? 'Knockout competition'}
                {activeCup.defendingChampionName ? ` • Defending Champion: ${activeCup.defendingChampionName}` : ''}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {activeCup.matches.map((m) => {
                  const home = state.clubs[m.homeClubId];
                  const away = state.clubs[m.awayClubId];
                  return (
                    <div
                      key={m.id}
                      className="rounded-xl border border-white/10 bg-slate-950/75 px-4 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <ClubCrest club={home} size="sm" />
                        <span className="font-bold text-white truncate">{home?.name ?? m.homeClubId}</span>
                      </div>
                      <div className="text-center font-mono-num font-extrabold text-white shrink-0 px-2">
                        {m.played ? `${m.homeGoals} - ${m.awayGoals}` : m.dateISO ? formatShortCalendarDate(m.dateISO) : 'vs'}
                      </div>
                      <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                        <span className="font-bold text-white truncate">{away?.name ?? m.awayClubId}</span>
                        <ClubCrest club={away} size="sm" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : isSwiss36 && tableRows.length > 0 ? (
            <div
              tabIndex={0}
              role="region"
              aria-label={`${activeCup.name} League Phase Table`}
              className="table-wrapper flex-1 min-h-0 overflow-y-auto overflow-x-auto rounded-xl bg-slate-950/45"
            >
              <table className="w-full text-xs min-w-[600px] border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-950/95 text-[11px] font-medium text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="py-1.5 px-2 text-left w-10">Pos</th>
                    <th className="py-1.5 px-2 text-left">Club</th>
                    <th className="py-1.5 px-1.5 text-center w-10">Pot</th>
                    <th className="py-1.5 px-1.5 text-right w-9">P</th>
                    <th className="py-1.5 px-1.5 text-right w-9">W</th>
                    <th className="py-1.5 px-1.5 text-right w-9">D</th>
                    <th className="py-1.5 px-1.5 text-right w-9">L</th>
                    <th className="py-1.5 px-1.5 text-right w-9">GF</th>
                    <th className="py-1.5 px-1.5 text-right w-9">GA</th>
                    <th className="py-1.5 px-1.5 text-right w-10">GD</th>
                    <th className="py-1.5 px-2 text-right w-11 text-white font-bold">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map((row, idx) => {
                    const rank = idx + 1;
                    const club = state.clubs[row.clubId];
                    const isUser = row.clubId === userClubId;
                    const gd = row.goalsFor - row.goalsAgainst;
                    const sectionLabel =
                      rank === 1
                        ? 'Round of 16 (Direct)'
                        : rank === 9
                          ? 'Knockout Play-Offs (Seeded)'
                          : rank === 17
                            ? 'Knockout Play-Offs (Unseeded)'
                            : rank === 25
                              ? 'Eliminated'
                              : null;
                    const zoneStripe =
                      rank <= 8
                        ? '#3b82f6'
                        : rank <= 16
                          ? '#38bdf8'
                          : rank <= 24
                            ? '#f59e0b'
                            : '#ef4444';
                    return (
                      <React.Fragment key={row.clubId}>
                        {sectionLabel && (
                          <tr className="bg-white/[0.06] border-y border-white/[0.06]">
                            <td
                              colSpan={11}
                              className="py-1 text-center text-[11px] font-medium tracking-wide text-slate-300"
                            >
                              {sectionLabel}
                            </td>
                          </tr>
                        )}
                        <tr
                          style={{ '--zone-stripe': zoneStripe } as React.CSSProperties}
                          className={`pb-standings-row border-b border-white/[0.06] ${
                            isUser ? 'is-user font-bold text-white' : 'text-slate-200'
                          }`}
                        >
                          <td className="py-1.5 px-2 font-mono-num text-slate-300">{rank}</td>
                          <th scope="row" className="py-1.5 px-2 text-left">
                            <div className="flex items-center gap-2 min-w-0">
                              <ClubCrest club={club} size="xs" />
                              <span className={`truncate ${isUser ? 'font-extrabold text-white' : 'font-semibold'}`}>
                                {club?.name ?? club?.shortName ?? row.clubId}
                              </span>
                              {isUser && (
                                <Star className="h-3 w-3 shrink-0 fill-white text-white" aria-label="Your club" />
                              )}
                            </div>
                          </th>
                          <td className="py-1.5 px-1.5 text-center font-mono-num text-slate-400">
                            P{row.pot}
                          </td>
                          <td className="py-1.5 px-1.5 text-right font-mono-num">{row.played}</td>
                          <td className="py-1.5 px-1.5 text-right font-mono-num">{row.wins}</td>
                          <td className="py-1.5 px-1.5 text-right font-mono-num">{row.draws}</td>
                          <td className="py-1.5 px-1.5 text-right font-mono-num">{row.losses}</td>
                          <td className="py-1.5 px-1.5 text-right font-mono-num">{row.goalsFor}</td>
                          <td className="py-1.5 px-1.5 text-right font-mono-num">{row.goalsAgainst}</td>
                          <td className="py-1.5 px-1.5 text-right font-mono-num">{gd}</td>
                          <td className="py-1.5 px-2 text-right font-mono-num font-extrabold text-white">
                            {row.points}
                          </td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-300">
              League Phase data unavailable for legacy knockout cup.
            </div>
          )}
        </div>
      )}

      {/* TAB 1B: Summer Qualifying Rounds (Q1 -> Q2 -> Q3 -> PO) */}
      {subTab === 'qualifying' && (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 pb-preserve-dark">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'Q1', 'Q2', 'Q3', 'PO'] as const).map((r) => {
                const count =
                  r === 'ALL'
                    ? qualifyingTies.length
                    : qualifyingTies.filter((t) => t.round === r).length;
                const active = qualRoundFilter === r;
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={r !== 'ALL' && count === 0}
                    onClick={() => setQualRoundFilter(r)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold tabular-nums transition ${
                      active
                        ? 'bg-white text-slate-950'
                        : count > 0
                          ? 'bg-slate-950/60 text-slate-200 hover:bg-slate-900'
                          : 'bg-slate-950/30 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {r === 'ALL' ? `All (${count})` : `${r} (${count})`}
                  </button>
                );
              })}
            </div>

            {qualifyingPaths.length > 1 && (
              <div className="flex items-center gap-1">
                {(['ALL', ...qualifyingPaths] as const).map((p) => {
                  const label =
                    p === 'ALL'
                      ? 'All Paths'
                      : p === 'CHAMPIONS'
                        ? 'Champions'
                        : p === 'LEAGUE'
                          ? 'League'
                          : 'Main';
                  const active = qualPathFilter === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setQualPathFilter(p)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'bg-white text-slate-950'
                          : 'bg-slate-950/60 text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {filteredQualifyingTies.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-300 rounded-xl bg-slate-950/45">
              No summer qualifying rounds available for this competition.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 flex-1 min-h-0 overflow-y-auto pr-1 text-xs">
              {filteredQualifyingTies.map((tie, idx) => {
                const hClub = state.clubs[tie.homeClubId];
                const aClub = state.clubs[tie.awayClubId];
                const hCountry = clubCountryById.get(tie.homeClubId);
                const aCountry = clubCountryById.get(tie.awayClubId);
                const aggHome = tie.leg1HomeGoals + tie.leg2AwayGoals;
                const aggAway = tie.leg1AwayGoals + tie.leg2HomeGoals;
                const pathLabel =
                  tie.path === 'CHAMPIONS'
                    ? 'Champions'
                    : tie.path === 'LEAGUE'
                      ? 'League'
                      : 'Main';
                const dropTarget =
                  tie.loserDropTo ??
                  (compId === 'UCL'
                    ? tie.round === 'Q1'
                      ? 'UECL'
                      : 'UEL'
                    : compId === 'UEL'
                      ? 'UECL'
                      : null);

                return (
                  <div
                    key={`${tie.round}-${tie.homeClubId}-${tie.awayClubId}-${idx}`}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono-num font-extrabold text-white">
                          {tie.round}
                        </span>
                        <span className="font-semibold text-slate-300">{pathLabel}</span>
                        {tie.droppedFrom && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-sky-500/20 border border-sky-400/35 px-1.5 py-0.5 font-bold text-sky-200">
                            <ArrowUpRight className="h-2.5 w-2.5" />
                            from {tie.droppedFrom}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {dropTarget ? (
                          <span
                            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-bold ${
                              dropTarget === 'UEL'
                                ? 'bg-orange-500/20 border border-orange-400/35 text-orange-200'
                                : 'bg-emerald-500/20 border border-emerald-400/35 text-emerald-200'
                            }`}
                          >
                            <ArrowDownRight className="h-2.5 w-2.5" />
                            {dropTarget}
                          </span>
                        ) : (
                          <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-semibold text-rose-300">
                            Eliminated
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                      <span
                        className={`flex items-center gap-1.5 min-w-0 truncate ${
                          tie.homeClubId === userClubId
                            ? 'text-white font-extrabold'
                            : tie.winnerClubId === tie.homeClubId
                              ? 'text-white font-bold'
                              : 'text-slate-300'
                        }`}
                      >
                        <ClubCrest club={hClub} size="xs" />
                        {hCountry && <CountryFlag country={hCountry} size="xs" />}
                        <span className="truncate">{hClub?.shortName ?? hClub?.name ?? tie.homeClubId}</span>
                      </span>

                      <div className="text-center shrink-0">
                        <div className="font-mono-num tabular-nums text-xs font-black text-white">
                          {aggHome} - {aggAway}
                          {aggHome === aggAway && (
                            <span className="ml-1 rounded bg-white/15 px-1 py-0.2 text-[9px] font-bold text-white">
                              Pen
                            </span>
                          )}
                        </div>
                        <div className="font-mono-num tabular-nums text-[10px] text-slate-400">
                          L1: {tie.leg1HomeGoals}-{tie.leg1AwayGoals} • L2: {tie.leg2HomeGoals}-{tie.leg2AwayGoals}
                        </div>
                      </div>

                      <span
                        className={`flex items-center justify-end gap-1.5 min-w-0 truncate ${
                          tie.awayClubId === userClubId
                            ? 'text-white font-extrabold'
                            : tie.winnerClubId === tie.awayClubId
                              ? 'text-white font-bold'
                              : 'text-slate-300'
                        }`}
                      >
                        <span className="truncate">{aClub?.shortName ?? aClub?.name ?? tie.awayClubId}</span>
                        {aCountry && <CountryFlag country={aCountry} size="xs" />}
                        <ClubCrest club={aClub} size="xs" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Fixtures & Schedule */}
      {subTab === 'fixtures' && (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5">
          <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {activeCup.rounds.map((rName, idx) => {
              const hasMatches = activeCup.matches.some((m) => m.roundIndex === idx);
              const isSelected = idx === displayRoundIdx;
              return (
                <button
                  key={`${rName}-${idx}`}
                  type="button"
                  disabled={!hasMatches}
                  onClick={() => setSelectedRoundIdx(idx)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    isSelected
                      ? 'bg-white text-slate-950'
                      : hasMatches
                        ? 'bg-slate-950/60 text-slate-200 hover:bg-slate-900'
                        : 'bg-slate-950/30 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {rName.replace('League Phase ', '')}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 flex-1 min-h-0 overflow-y-auto pr-1 text-xs">
            {roundMatches.map((m) => {
              const hClub = state.clubs[m.homeClubId];
              const aClub = state.clubs[m.awayClubId];
              return (
                <div
                  key={m.id}
                  style={{ '--comp-color': meta.color } as React.CSSProperties}
                  className="pb-cup-match-row grid grid-cols-[1fr_64px_1fr] items-center rounded-xl border px-3 py-2 gap-2"
                >
                  <span
                    className={`flex items-center gap-2 min-w-0 truncate ${
                      m.homeClubId === userClubId ? 'text-white font-extrabold' : 'text-slate-200 font-semibold'
                    }`}
                  >
                    <ClubCrest club={hClub} size="xs" />
                    <span className="truncate">{hClub?.shortName ?? hClub?.name}</span>
                  </span>
                  <span className="text-center font-mono-num font-bold text-slate-200 text-[11px]">
                    {m.played
                      ? `${m.homeGoals} - ${m.awayGoals}${m.penalties ? ` (${m.penalties.home}-${m.penalties.away}p)` : m.wentToExtraTime ? ' AET' : ''}`
                      : m.kickoffCET ?? '21:00'}
                  </span>
                  <span
                    className={`flex items-center justify-end gap-2 min-w-0 truncate ${
                      m.awayClubId === userClubId ? 'text-white font-extrabold' : 'text-slate-200 font-semibold'
                    }`}
                  >
                    <span className="truncate">{aClub?.shortName ?? aClub?.name}</span>
                    <ClubCrest club={aClub} size="xs" />
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Knockout Bracket */}
      {subTab === 'bracket' && (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          {(activeCup.knockoutTies ?? []).length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-300 flex flex-col items-center gap-2">
              <Calendar className="h-6 w-6 text-slate-400" />
              <span>
                Knockout Play-Offs (9–16 vs 17–24) &amp; R16 Bracket unlock after League Phase MD {ruleSet.leaguePhase.matchesPerTeam}.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
              {(['KO_PLAYOFF', 'R16', 'QF', 'SF', 'FINAL'] as const).map((stg) => {
                const ties = (activeCup.knockoutTies ?? []).filter((t) => t.stage === stg);
                return (
                  <div key={stg} className="space-y-2">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
                      {stg === 'KO_PLAYOFF' ? 'KO Play-Offs (A/R)' : stg}
                    </div>
                    {ties.length === 0 ? (
                      <div className="rounded-xl bg-slate-950/40 p-3 text-[11px] text-slate-400">
                        Pending previous stage
                      </div>
                    ) : (
                      ties.map(renderTieCard)
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: UEFA Ranking, Art. 52.04 Discipline & Prize Pool */}
      {subTab === 'rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-0 overflow-y-auto pr-1 text-xs">
          <div className="rounded-xl bg-slate-950/50 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Globe className="h-4 w-4 text-sky-300" />
                5-Year UEFA Association Ranking
              </span>
              <span className="text-[11px] text-white font-semibold">
                EPS (+1 UCL): {uefaCoeff.epsCountries.join(' & ')}
              </span>
            </div>
            <div className="space-y-1">
              {assocRows.map((a, idx) => {
                const q = UEFA_COUNTRY_QUOTAS[a.country];
                const isEps = uefaCoeff.epsCountries.includes(a.country);
                return (
                  <div
                    key={a.country}
                    className="flex items-center justify-between rounded-lg bg-slate-900/60 px-2.5 py-1.5"
                  >
                    <span className="flex items-center gap-2 text-white font-semibold">
                      <span className="font-mono-num w-4 text-slate-400">{idx + 1}</span>
                      <CountryFlag country={a.country} size="xs" />
                      <span>{a.country}</span>
                      {isEps && (
                        <span className="rounded bg-blue-500/25 px-1.5 py-0 text-[10px] font-bold text-blue-200">
                          EPS
                        </span>
                      )}
                    </span>
                    <span className="font-mono-num text-slate-300">
                      {a.rolling5YearScore.toFixed(3)} • {q?.uclDirect ?? 0} UCL
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl bg-slate-950/50 p-3 space-y-1.5">
              <div className="font-bold text-white flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 text-amber-300" />
                Art. 52.04 Discipline &amp; Financial Model
              </div>
              <div className="text-[11px] text-slate-300 space-y-1">
                <div>• Card fines: Disabled (EUR 0 per yellow/red card)</div>
                <div>• Yellow card reset: After Qualifying Play-Offs &amp; Quarter-Finals</div>
                <div>
                  • {activeCup.shortName} Prizes: Base {formatMoney(ruleSet.financialModel.startingFeeEur)} • Win{' '}
                  {formatMoney(ruleSet.financialModel.winBonusEur)} • Draw {formatMoney(ruleSet.financialModel.drawBonusEur)} • Winner{' '}
                  {formatMoney(ruleSet.financialModel.knockoutRoundBonusesEur.WINNER)}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/50 p-3 space-y-1.5">
              <div className="font-bold text-white">Club Disciplinary Watch ({activeCup.shortName})</div>
              {userDisciplineList.length === 0 ? (
                <div className="text-[11px] text-slate-400">
                  No cautioned or suspended players in {activeCup.shortName}.
                </div>
              ) : (
                <div className="space-y-1">
                  {userDisciplineList.slice(0, 6).map((d) => {
                    const p = state.players[d.playerId];
                    return (
                      <div key={d.playerId} className="flex items-center justify-between text-[11px]">
                        <span className="text-white font-semibold">
                          {p?.firstName.charAt(0)}. {p?.lastName}
                        </span>
                        <span className="font-mono-num text-amber-300">
                          {d.yellowCardsActive} YC • {d.pendingSuspensionMatches} Ban
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <UefaRegistrationModal
        open={regModalOpen}
        state={state}
        onClose={() => setRegModalOpen(false)}
        onSubmitRegistration={onSubmitUefaRegistration}
      />
    </div>
  );
};
