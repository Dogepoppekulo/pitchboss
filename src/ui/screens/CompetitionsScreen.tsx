import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Award, ChevronLeft, ChevronRight, ListOrdered, Star, Trophy } from 'lucide-react';
import { sortStandings } from '../../career-engine/career-service';
import { formatShortCalendarDate } from '../../core-domain/calendar';
import { getStandingsQualificationZone, UEFA_COUNTRY_QUOTAS } from '../../core-domain/european-cups';
import { formatCareerSeasonLabel, SeasonDatabaseId } from '../../core-domain/season-database';
import { CareerState, League, Player } from '../../core-domain/types';
import { ClubCrest } from '../components/ClubCrest';
import { CompetitionCenter } from '../components/CompetitionCenter';
import { CountryFlag, LeagueLogoBadge } from '../components/CountryFlag';
import { EuropeanHubPanel } from '../components/EuropeanHubPanel';
import { PlayerAvatar } from '../components/PlayerAvatar';
import type { UefaRegistrationWindow } from '../../core-domain/ffp-agreements';
import { SlidingTabs } from '../components/motion';

type LeaderStatCategory = 'goals' | 'assists' | 'cleanSheets' | 'yellowCards' | 'redCards' | 'avgRating';

const LEADER_CATEGORIES: { id: LeaderStatCategory; label: string; colLabel: string }[] = [
  { id: 'goals', label: 'Top Scorers', colLabel: 'Goals' },
  { id: 'assists', label: 'Assists', colLabel: 'Assists' },
  { id: 'cleanSheets', label: 'Clean Sheets', colLabel: 'Clean Sheets' },
  { id: 'yellowCards', label: 'Yellow Cards', colLabel: 'Yellow Cards' },
  { id: 'redCards', label: 'Red Cards', colLabel: 'Red Cards' },
  { id: 'avgRating', label: 'Avg Rating', colLabel: 'Rating' },
];

function getStandingsSectionLabel(
  league: League,
  rank: number,
  totalTeams: number,
  epsCountries?: string[],
  databaseSeason?: SeasonDatabaseId
): string | null {
  const zone = getStandingsQualificationZone(league, rank, totalTeams, epsCountries, databaseSeason);
  if (league.tier === 1) {
    if (rank === 1) return 'Champion';
    if (zone === 'UCL' || zone === 'UCL_Q') return 'UEFA Champions League';
    if (zone === 'UEL')
      return databaseSeason === '00' || databaseSeason === '05' ? 'UEFA Cup' : 'UEFA Europa League';
    if (zone === 'UECL_Q') return 'UEFA Conference League';
    if (zone === 'RELEG') return 'Relegation';
    return null;
  }
  if (zone === 'PROMO') return 'Promotion';
  if (zone === 'RELEG') return 'Relegation';
  return null;
}

interface CompetitionsScreenProps {
  state: CareerState;
  onInspectPlayer: (player: Player) => void;
  onSubmitUefaRegistration?: (
    listAPlayerIds: string[],
    window: UefaRegistrationWindow
  ) => { ok: boolean; message: string };
}

const TOP_COUNTRY_ORDER = [
  'Italy',
  'England',
  'Spain',
  'Germany',
  'France',
  'Netherlands',
  'Portugal',
  'Belgium',
  'Turkey',
  'Czechia',
  'Greece',
  'Poland',
  'Denmark',
  'Norway',
  'Cyprus',
  'Switzerland',
  'Austria',
  'Scotland',
  'Israel',
  'Sweden',
  'Ireland',
  'Northern Ireland',
  'San Marino',
];

export const CompetitionsScreen: React.FC<CompetitionsScreenProps> = ({
  state,
  onInspectPlayer,
  onSubmitUefaRegistration,
}) => {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues.find((l) => l.id === userClub.leagueId) ?? state.leagues[0];
  const countries = useMemo(() => {
    const present = Array.from(new Set(state.leagues.map((l) => l.country)));
    return present.sort((a, b) => {
      const ra = UEFA_COUNTRY_QUOTAS[a]?.uefaRank ?? 99;
      const rb = UEFA_COUNTRY_QUOTAS[b]?.uefaRank ?? 99;
      if (ra !== rb) return ra - rb;
      const ia = TOP_COUNTRY_ORDER.indexOf(a);
      const ib = TOP_COUNTRY_ORDER.indexOf(b);
      if (ia !== ib) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      return a.localeCompare(b);
    });
  }, [state.leagues]);
  const [selectedCountry, setSelectedCountry] = useState<string>(userLeague.country);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(userClub.leagueId);
  const [view, setView] = useState<'tables' | 'leaders' | 'cups'>('tables');
  const [leaderCategory, setLeaderCategory] = useState<LeaderStatCategory>('goals');
  const [countryScope, setCountryScope] = useState<'playable' | 'all'>('playable');
  const flagRailRef = useRef<HTMLDivElement | null>(null);

  const visibleCountries = useMemo(() => {
    if (countryScope === 'all') return countries;
    const playableSet = new Set(
      state.leagues.filter((l) => l.simulationTier !== 'CPU_BACKGROUND').map((l) => l.country)
    );
    return countries.filter((c) => playableSet.has(c) || c === selectedCountry);
  }, [countries, countryScope, state.leagues, selectedCountry]);

  const countryLeagues = state.leagues.filter((l) => l.country === selectedCountry);
  const league = state.leagues.find((l) => l.id === selectedLeagueId) ?? state.leagues[0];
  const sortedStandings = sortStandings(league.standings);
  const [focusedClubId, setFocusedClubId] = useState<string>(
    league.id === userClub.leagueId ? userClub.id : sortedStandings[0]?.clubId ?? userClub.id
  );

  useEffect(() => {
    if (sortedStandings.some((r) => r.clubId === focusedClubId)) return;
    setFocusedClubId(
      sortedStandings.some((r) => r.clubId === userClub.id)
        ? userClub.id
        : sortedStandings[0]?.clubId ?? userClub.id
    );
  }, [league.id, sortedStandings, focusedClubId, userClub.id]);

  const europeanCups = state.cups.filter((c) => c.scope === 'European');
  const domesticCups = state.cups.filter((c) => c.scope !== 'European');
  const [cupsScope, setCupsScope] = useState<'european' | 'domestic'>('european');
  const [selectedEuroCupId, setSelectedEuroCupId] = useState<string>(
    () =>
      europeanCups.find((c) => c.participatingClubIds.includes(userClub.id))?.id ??
      europeanCups[0]?.id ??
      'cup-ucl'
  );
  const domesticCupCountries = useMemo(() => {
    const present = Array.from(
      new Set(domesticCups.map((c) => c.country).filter((c): c is string => Boolean(c)))
    );
    return present.sort((a, b) => {
      const ra = UEFA_COUNTRY_QUOTAS[a]?.uefaRank ?? 99;
      const rb = UEFA_COUNTRY_QUOTAS[b]?.uefaRank ?? 99;
      if (ra !== rb) return ra - rb;
      return a.localeCompare(b);
    });
  }, [domesticCups]);
  const [selectedDomesticCountry, setSelectedDomesticCountry] = useState<string>(() =>
    domesticCupCountries.includes(userLeague.country)
      ? userLeague.country
      : domesticCupCountries[0] ?? 'Italy'
  );
  const [selectedDomesticCupId, setSelectedDomesticCupId] = useState<string | null>(null);
  const [selectedDomesticRoundIdx, setSelectedDomesticRoundIdx] = useState<number | null>(null);
  const cupFlagRailRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSelectedDomesticCupId(null);
    setSelectedDomesticRoundIdx(null);
  }, [selectedDomesticCountry]);

  const leaguePlayers = useMemo(() => {
    const clubSet = new Set(league.standings.map((r) => r.clubId));
    return Object.values(state.players).filter((p) => clubSet.has(p.clubId));
  }, [state.players, league.standings]);

  const nextOpponentByClubId = useMemo(() => {
    const map = new Map<string, { clubId: string; date: string }>();
    const upcoming = state.fixtures
      .filter((f) => f.competitionType === 'League' && f.competitionId === league.id && !f.played)
      .sort((a, b) => a.matchweek - b.matchweek || a.scheduledDate.localeCompare(b.scheduledDate));
    for (const f of upcoming) {
      if (!map.has(f.homeClubId)) {
        map.set(f.homeClubId, { clubId: f.awayClubId, date: f.scheduledDate });
      }
      if (!map.has(f.awayClubId)) {
        map.set(f.awayClubId, { clubId: f.homeClubId, date: f.scheduledDate });
      }
    }
    return map;
  }, [state.fixtures, league.id]);

  const leaderRows = useMemo(() => {
    const sorted = [...leaguePlayers].sort((a, b) => {
      const aCert = a.isMinimumFallback ? 1 : 0;
      const bCert = b.isMinimumFallback ? 1 : 0;
      switch (leaderCategory) {
        case 'goals':
          return (
            b.seasonStats.goals - a.seasonStats.goals ||
            b.seasonStats.assists - a.seasonStats.assists ||
            aCert - bCert ||
            b.baselineOvr - a.baselineOvr
          );
        case 'assists':
          return (
            b.seasonStats.assists - a.seasonStats.assists ||
            b.seasonStats.goals - a.seasonStats.goals ||
            aCert - bCert ||
            b.baselineOvr - a.baselineOvr
          );
        case 'cleanSheets': {
          const aGk = a.primaryPosition === 'GK' ? 1 : 0;
          const bGk = b.primaryPosition === 'GK' ? 1 : 0;
          return (
            b.seasonStats.cleanSheets - a.seasonStats.cleanSheets ||
            bGk - aGk ||
            b.seasonStats.appearances - a.seasonStats.appearances ||
            aCert - bCert ||
            b.baselineOvr - a.baselineOvr
          );
        }
        case 'yellowCards':
          return (
            b.seasonStats.yellowCards - a.seasonStats.yellowCards ||
            b.seasonStats.appearances - a.seasonStats.appearances ||
            aCert - bCert ||
            b.baselineOvr - a.baselineOvr
          );
        case 'redCards':
          return (
            b.seasonStats.redCards - a.seasonStats.redCards ||
            b.seasonStats.yellowCards - a.seasonStats.yellowCards ||
            aCert - bCert ||
            b.baselineOvr - a.baselineOvr
          );
        case 'avgRating':
          return (
            b.seasonStats.avgRating - a.seasonStats.avgRating ||
            b.seasonStats.appearances - a.seasonStats.appearances ||
            aCert - bCert ||
            b.baselineOvr - a.baselineOvr
          );
      }
    });
    return sorted.slice(0, 20);
  }, [leaguePlayers, leaderCategory]);

  const seasonDisplayLabel = formatCareerSeasonLabel(state.databaseSeason, state.season);
  const leagueInfoTooltip = [
    league.formatSummary,
    league.calendarType === 'SOLAR' ? 'Solar Calendar' : 'Autumn–Spring Calendar',
    league.simulationTier === 'CPU_BACKGROUND' ? 'CPU Automated League' : 'Playable League',
    league.dataStatus
      ? `Data: ${league.dataStatus === 'VERIFIED' ? 'Verified' : league.dataStatus === 'PARTIAL_VERIFIED' ? 'Partial' : 'Pending Verification'}`
      : undefined,
    league.historicalNote,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <div className="flex flex-col gap-2.5 lg:h-full lg:min-h-0">
      <div className="shrink-0 pb-panel p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2.5">
          {view !== 'cups' ? (
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <div className="inline-flex shrink-0 rounded-lg border border-white/15 bg-slate-950/75 p-0.5 mr-1">
                <button
                  type="button"
                  onClick={() => setCountryScope('playable')}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase transition ${
                    countryScope === 'playable'
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Playable ({countries.filter((c) => state.leagues.some((l) => l.country === c && l.simulationTier !== 'CPU_BACKGROUND')).length})
                </button>
                <button
                  type="button"
                  onClick={() => setCountryScope('all')}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase transition ${
                    countryScope === 'all'
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  All UEFA ({countries.length})
                </button>
              </div>
              <select
                aria-label="Select federation"
                value={selectedCountry}
                onChange={(e) => {
                  const country = e.target.value;
                  setSelectedCountry(country);
                  const first = state.leagues.find((l) => l.country === country);
                  if (first) setSelectedLeagueId(first.id);
                }}
                className="shrink-0 h-7 max-w-[140px] rounded-lg border border-white/15 bg-slate-950/85 px-2 text-[11px] font-bold text-white outline-none focus:border-white"
              >
                {visibleCountries.map((country) => (
                  <option key={country} value={country} className="bg-slate-950 text-white">
                    {country}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Scroll federations left"
                onClick={() => flagRailRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                className="shrink-0 h-7 w-7 rounded-lg border border-white/10 bg-slate-900/80 text-slate-300 inline-flex items-center justify-center hover:text-white hover:border-white/30"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <div
                ref={flagRailRef}
                className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1 py-0.5"
              >
                {visibleCountries.map((country) => (
                  <button
                    key={country}
                    type="button"
                    title={country}
                    aria-label={country}
                    onClick={() => {
                      setSelectedCountry(country);
                      const first = state.leagues.find((l) => l.country === country);
                      if (first) setSelectedLeagueId(first.id);
                    }}
                    className={`shrink-0 inline-flex items-center justify-center rounded-lg p-1.5 transition ${
                      selectedCountry === country
                        ? 'bg-white ring-2 ring-white'
                        : 'bg-slate-900 opacity-75 hover:opacity-100 hover:bg-slate-800'
                    }`}
                  >
                    <CountryFlag country={country} size="sm" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-label="Scroll federations right"
                onClick={() => flagRailRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                className="shrink-0 h-7 w-7 rounded-lg border border-white/10 bg-slate-900/80 text-slate-300 inline-flex items-center justify-center hover:text-white hover:border-white/30"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <div className="inline-flex shrink-0 rounded-lg border border-white/15 bg-slate-950/75 p-0.5 mr-1">
                <button
                  type="button"
                  onClick={() => setCupsScope('european')}
                  className={`rounded-md px-2.5 py-0.5 text-[10px] font-extrabold uppercase transition ${
                    cupsScope === 'european'
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  European
                </button>
                <button
                  type="button"
                  onClick={() => setCupsScope('domestic')}
                  className={`rounded-md px-2.5 py-0.5 text-[10px] font-extrabold uppercase transition ${
                    cupsScope === 'domestic'
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Domestic
                </button>
              </div>

              {cupsScope === 'european' ? (
                <div
                  role="tablist"
                  aria-label="UEFA European Competitions"
                  className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1 py-0.5"
                >
                  {europeanCups.map((cup) => {
                    const selected = cup.id === selectedEuroCupId;
                    const userInCup = cup.participatingClubIds.includes(userClub.id);
                    const dotColor =
                      cup.tier === 'UCL'
                        ? '#2563eb'
                        : cup.tier === 'UEL'
                          ? '#f97316'
                          : '#10b981';
                    return (
                      <button
                        key={cup.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setSelectedEuroCupId(cup.id)}
                        className={`shrink-0 inline-flex items-center gap-2 rounded-lg border px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider transition ${
                          selected
                            ? 'border-white bg-white/15 text-white'
                            : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/35 hover:text-white'
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: dotColor }}
                        />
                        <Trophy className="h-3.5 w-3.5 shrink-0" />
                        <span>{cup.name}</span>
                        {userInCup && (
                          <Star className="h-3 w-3 shrink-0 fill-white text-white" aria-label="Participating" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  <select
                    aria-label="Select cup federation"
                    value={selectedDomesticCountry}
                    onChange={(e) => setSelectedDomesticCountry(e.target.value)}
                    className="shrink-0 h-7 max-w-[140px] rounded-lg border border-white/15 bg-slate-950/85 px-2 text-[11px] font-bold text-white outline-none focus:border-white"
                  >
                    {domesticCupCountries.map((country) => (
                      <option key={country} value={country} className="bg-slate-950 text-white">
                        {country}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Scroll cup federations left"
                    onClick={() => cupFlagRailRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                    className="shrink-0 h-7 w-7 rounded-lg border border-white/10 bg-slate-900/80 text-slate-300 inline-flex items-center justify-center hover:text-white hover:border-white/30"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <div
                    ref={cupFlagRailRef}
                    className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1 py-0.5"
                  >
                    {domesticCupCountries.map((country) => (
                      <button
                        key={country}
                        type="button"
                        title={country}
                        aria-label={country}
                        onClick={() => setSelectedDomesticCountry(country)}
                        className={`shrink-0 inline-flex items-center justify-center rounded-lg p-1.5 transition ${
                          selectedDomesticCountry === country
                            ? 'bg-white ring-2 ring-white'
                            : 'bg-slate-900 opacity-75 hover:opacity-100 hover:bg-slate-800'
                        }`}
                      >
                        <CountryFlag country={country} size="sm" />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label="Scroll cup federations right"
                    onClick={() => cupFlagRailRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                    className="shrink-0 h-7 w-7 rounded-lg border border-white/10 bg-slate-900/80 text-slate-300 inline-flex items-center justify-center hover:text-white hover:border-white/30"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          )}

          <SlidingTabs
            ariaLabel="Competitions view"
            size="sm"
            value={view}
            onChange={setView}
            items={[
              { id: 'tables', label: 'Standings', icon: <ListOrdered className="h-3.5 w-3.5" /> },
              { id: 'leaders', label: 'Leaders', icon: <Award className="h-3.5 w-3.5" /> },
              { id: 'cups', label: 'Cups', icon: <Trophy className="h-3.5 w-3.5" /> },
            ]}
          />
        </div>

        {view !== 'cups' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              {countryLeagues.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  title={l.name}
                  aria-label={l.name}
                  onClick={() => setSelectedLeagueId(l.id)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-2 py-1 transition ${
                    selectedLeagueId === l.id
                      ? 'border-white bg-white/15 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300 opacity-80 hover:opacity-100 hover:border-white/35'
                  }`}
                >
                  <LeagueLogoBadge
                    logoUrl={l.logoUrl}
                    name={l.name}
                    shortName={l.shortName}
                    size="sm"
                  />
                  <span className="text-[11px] font-bold whitespace-nowrap">{l.name}</span>
                </button>
              ))}
            </div>

            {view === 'leaders' && (
              <div className="flex flex-wrap items-center gap-4 text-xs">
                {LEADER_CATEGORIES.map((cat) => {
                  const active = leaderCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setLeaderCategory(cat.id)}
                      className={`pb-1 font-bold transition border-b-2 ${
                        active
                          ? 'border-white text-white'
                          : 'border-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {view === 'tables' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,56%)_minmax(0,44%)] gap-3 items-stretch">
          {/* Left Column (~56%): FC 26/27 Standings Table */}
          <div className="min-h-0 pb-panel p-3 flex flex-col">
            <div className="shrink-0 fc-league-header rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 mb-2 border border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <LeagueLogoBadge
                  logoUrl={league.logoUrl}
                  name={league.name}
                  shortName={league.shortName}
                  size="sm"
                />
                <CountryFlag country={league.country} size="sm" />
                <h2 className="font-display text-base sm:text-lg font-extrabold uppercase text-white truncate">
                  {league.name}
                </h2>
                <span className="relative group inline-flex items-center shrink-0">
                  <button
                    type="button"
                    aria-label="League rules & format info"
                    title={leagueInfoTooltip}
                    className="h-5 w-5 rounded-full border border-white/25 bg-white/10 text-white inline-flex items-center justify-center hover:bg-white hover:text-slate-950 transition"
                  >
                    <AlertCircle className="h-3.5 w-3.5" />
                  </button>
                  <span className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute left-0 top-full mt-1.5 z-40 w-64 rounded-lg border border-white/15 bg-slate-950/95 px-2.5 py-2 text-[11px] font-medium text-slate-200 shadow-xl">
                    {leagueInfoTooltip}
                  </span>
                </span>
              </div>
              <span className="font-mono-num text-xs font-medium text-slate-300 shrink-0">
                {seasonDisplayLabel}
              </span>
            </div>

            <div className="table-wrapper flex-1 min-h-0 overflow-y-auto overflow-x-auto">
              <table className="data-table w-full text-xs min-w-[540px]">
                <thead>
                  <tr className="text-left text-[11px] font-medium text-slate-400 border-b border-white/10">
                    <th className="py-1.5 px-2 w-10">Pos</th>
                    <th className="py-1.5 px-2">Club</th>
                    <th className="py-1.5 px-1.5 text-right w-9">P</th>
                    <th className="py-1.5 px-1.5 text-right w-9">W</th>
                    <th className="py-1.5 px-1.5 text-right w-9">D</th>
                    <th className="py-1.5 px-1.5 text-right w-9">L</th>
                    <th className="py-1.5 px-1.5 text-right w-9">GF</th>
                    <th className="py-1.5 px-1.5 text-right w-9">GA</th>
                    <th className="py-1.5 px-1.5 text-right w-10">GD</th>
                    <th className="py-1.5 px-1.5 text-right w-11 text-white font-bold">Pts</th>
                    <th className="py-1.5 px-2 text-center w-12">Next</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    let prevSection: string | null = null;
                    return sortedStandings.map((row, idx) => {
                      const club = state.clubs[row.clubId];
                      const isUser = row.clubId === userClub.id;
                      const isSelected = row.clubId === focusedClubId;
                      const gd = row.goalsFor - row.goalsAgainst;
                      const rank = idx + 1;
                      const zone = getStandingsQualificationZone(
                        league,
                        rank,
                        sortedStandings.length,
                        state.uefaCoefficients?.epsCountries,
                        state.databaseSeason
                      );
                      const sectionLabel = getStandingsSectionLabel(
                        league,
                        rank,
                        sortedStandings.length,
                        state.uefaCoefficients?.epsCountries,
                        state.databaseSeason
                      );
                      const showSectionBand = sectionLabel !== null && sectionLabel !== prevSection;
                      prevSection = sectionLabel;

                      const zoneStripeHex =
                        zone === 'PROMO'
                          ? '#10b981'
                          : zone === 'UCL'
                            ? '#3b82f6'
                            : zone === 'UCL_Q'
                              ? '#38bdf8'
                              : zone === 'UEL'
                                ? '#f97316'
                                : zone === 'UECL_Q'
                                  ? '#10b981'
                                  : zone === 'RELEG'
                                    ? '#ef4444'
                                    : undefined;

                      const nextOppInfo = nextOpponentByClubId.get(row.clubId);
                      const nextOppClub = nextOppInfo ? state.clubs[nextOppInfo.clubId] : undefined;

                      return (
                        <React.Fragment key={row.clubId}>
                          {showSectionBand && (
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
                            role="button"
                            tabIndex={0}
                            aria-selected={isSelected}
                            onClick={() => setFocusedClubId(row.clubId)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setFocusedClubId(row.clubId);
                              }
                            }}
                            style={
                              (zoneStripeHex ? { '--zone-stripe': zoneStripeHex } : undefined) as
                                | React.CSSProperties
                                | undefined
                            }
                            className={`pb-standings-row cursor-pointer border-b border-white/[0.06] ${
                              isSelected
                                ? 'is-selected text-white font-semibold'
                                : isUser
                                  ? 'is-user text-white font-semibold'
                                  : 'text-slate-200'
                            }`}
                          >
                            <td className="py-1.5 px-2 font-mono-num text-slate-300">
                              <span title={zone ?? undefined}>{rank}</span>
                            </td>
                            <th className="py-1.5 px-2 text-left">
                              <div className="flex items-center gap-2 max-w-[200px] xl:max-w-[240px]">
                                <ClubCrest club={club} size="xs" />
                                <span className={`truncate ${isUser || isSelected ? 'font-extrabold text-white' : 'font-semibold'}`}>
                                  {club?.name}
                                </span>
                                {isUser && (
                                  <Star className="h-3 w-3 shrink-0 fill-white text-white" aria-label="Your club" />
                                )}
                              </div>
                            </th>
                            <td className="py-1.5 px-1.5 text-right font-mono-num">{row.played}</td>
                            <td className="py-1.5 px-1.5 text-right font-mono-num">{row.won}</td>
                            <td className="py-1.5 px-1.5 text-right font-mono-num">{row.drawn}</td>
                            <td className="py-1.5 px-1.5 text-right font-mono-num">{row.lost}</td>
                            <td className="py-1.5 px-1.5 text-right font-mono-num">{row.goalsFor}</td>
                            <td className="py-1.5 px-1.5 text-right font-mono-num">{row.goalsAgainst}</td>
                            <td className="py-1.5 px-1.5 text-right font-mono-num">
                              {gd}
                            </td>
                            <td className="py-1.5 px-1.5 text-right font-mono-num font-extrabold text-white">
                              <span className="inline-flex items-center justify-end gap-1">
                                {row.pointsDeduction && row.pointsDeduction < 0 ? (
                                  <span
                                    title={`Pre-season points deduction: ${row.pointsDeduction} pts`}
                                    aria-label={`Pre-season points deduction: ${row.pointsDeduction} pts`}
                                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-300"
                                  >
                                    <AlertCircle className="h-3 w-3 text-white/80" />
                                    <span>({row.pointsDeduction})</span>
                                  </span>
                                ) : null}
                                <span>{row.points}</span>
                              </span>
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              {nextOppClub ? (
                                <span
                                  title={`Next: ${nextOppClub.name} (${formatShortCalendarDate(nextOppInfo!.date)})`}
                                  className="inline-flex items-center justify-center"
                                >
                                  <ClubCrest club={nextOppClub} size="xs" />
                                </span>
                              ) : (
                                <span className="font-mono-num text-[11px] text-slate-500">—</span>
                              )}
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Column (~44%): Dynamic Competition Center */}
          <CompetitionCenter
            state={state}
            league={league}
            sortedStandings={sortedStandings}
            focusedClubId={focusedClubId}
            onSelectClub={setFocusedClubId}
            onInspectPlayer={onInspectPlayer}
          />
        </div>
      )}

      {view === 'leaders' && (() => {
        const activeCat = LEADER_CATEGORIES.find((c) => c.id === leaderCategory) ?? LEADER_CATEGORIES[0];
        return (
          <div className="flex-1 min-h-0 pb-panel p-3.5 flex flex-col overflow-hidden">
            <div className="shrink-0 fc-league-header rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 mb-2.5 border border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <LeagueLogoBadge
                  logoUrl={league.logoUrl}
                  name={league.name}
                  shortName={league.shortName}
                  size="sm"
                />
                <CountryFlag country={league.country} size="sm" />
                <h2 className="font-display text-base sm:text-lg font-extrabold uppercase text-white truncate">
                  {league.name}
                </h2>
                <span className="relative group inline-flex items-center shrink-0">
                  <button
                    type="button"
                    aria-label="League stats info"
                    title={leagueInfoTooltip}
                    className="h-5 w-5 rounded-full border border-white/25 bg-white/10 text-white inline-flex items-center justify-center hover:bg-white hover:text-slate-950 transition"
                  >
                    <AlertCircle className="h-3.5 w-3.5" />
                  </button>
                  <span className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute left-0 top-full mt-1.5 z-40 w-64 rounded-lg border border-white/15 bg-slate-950/95 px-2.5 py-2 text-[11px] font-medium text-slate-200 shadow-xl">
                    {leagueInfoTooltip}
                  </span>
                </span>
              </div>
              <span className="font-mono-num text-xs font-medium text-slate-300 shrink-0">
                {seasonDisplayLabel}
              </span>
            </div>

            <div className="shrink-0 grid grid-cols-[44px_1.5fr_1.1fr_110px_110px] items-center px-3 py-2 text-[11px] font-medium text-slate-400 border-b border-white/10">
              <span>#</span>
              <span>Player</span>
              <span>Current Team</span>
              <span className="text-center font-bold text-white">{activeCat.colLabel}</span>
              <span className="text-center">Appearances</span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06] pr-1">
              {leaderRows.map((p, idx) => {
                const club = state.clubs[p.clubId];
                const isFirst = idx === 0;
                const statVal =
                  leaderCategory === 'goals'
                    ? p.seasonStats.goals
                    : leaderCategory === 'assists'
                      ? p.seasonStats.assists
                      : leaderCategory === 'cleanSheets'
                        ? p.seasonStats.cleanSheets
                        : leaderCategory === 'yellowCards'
                          ? p.seasonStats.yellowCards
                          : leaderCategory === 'redCards'
                            ? p.seasonStats.redCards
                            : p.seasonStats.avgRating.toFixed(2);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onInspectPlayer(p)}
                    className={`w-full grid grid-cols-[44px_1.5fr_1.1fr_110px_110px] items-center px-3 py-2 text-left transition ${
                      isFirst ? 'bg-white/[0.07] hover:bg-white/[0.12]' : 'hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="inline-flex items-center justify-start">
                      <span
                        className={`h-6 w-6 rounded-full inline-flex items-center justify-center text-[11px] font-mono-num font-extrabold ${
                          isFirst ? 'bg-white text-slate-950' : 'text-slate-400'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    </span>
                    <div className="flex items-center gap-3 min-w-0 pr-2">
                      <PlayerAvatar player={p} size="md" variant="cutout" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 truncate">
                          {p.firstName}
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <CountryFlag country={p.nationality} size="xs" />
                          <span className={`text-sm uppercase truncate ${isFirst ? 'font-black text-white' : 'font-bold text-slate-100'}`}>
                            {p.lastName}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <ClubCrest club={club} size="sm" />
                      <span className={`text-xs truncate ${isFirst ? 'font-bold text-white' : 'font-medium text-slate-300'}`}>
                        {club?.name}
                      </span>
                    </div>
                    <span className={`text-center font-mono-num ${isFirst ? 'text-base font-black text-white' : 'text-sm font-semibold text-slate-200'}`}>
                      {statVal}
                    </span>
                    <span className={`text-center font-mono-num ${isFirst ? 'text-base font-bold text-white' : 'text-sm text-slate-300'}`}>
                      {p.seasonStats.appearances}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {view === 'cups' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {cupsScope === 'european' ? (
            europeanCups.length > 0 && (
              <EuropeanHubPanel
                state={state}
                europeanCups={europeanCups}
                selectedCupId={selectedEuroCupId}
                onSelectCupId={setSelectedEuroCupId}
                onSubmitUefaRegistration={onSubmitUefaRegistration}
              />
            )
          ) : (() => {
            const countryDomesticCups = domesticCups.filter(
              (c) => c.country === selectedDomesticCountry
            );
            const activeDomesticCup =
              countryDomesticCups.find((c) => c.id === selectedDomesticCupId) ??
              countryDomesticCups[0] ??
              domesticCups[0];
            if (!activeDomesticCup) {
              return (
                <div className="flex-1 min-h-0 pb-panel p-6 flex items-center justify-center text-xs text-slate-400">
                  No domestic cup available.
                </div>
              );
            }
            const displayRoundIdx =
              selectedDomesticRoundIdx !== null &&
              selectedDomesticRoundIdx < activeDomesticCup.rounds.length
                ? selectedDomesticRoundIdx
                : activeDomesticCup.currentRoundIndex;
            const roundDate = activeDomesticCup.roundDates?.[displayRoundIdx];
            const roundMatches = activeDomesticCup.matches.filter(
              (m) => m.roundIndex === displayRoundIdx
            );
            const domesticInfoTooltip =
              activeDomesticCup.historicalFormatNote ??
              `Single-Elimination Knockout • ${activeDomesticCup.participatingClubIds.length} clubs • ${activeDomesticCup.country ?? ''}`;
            return (
              <div className="flex-1 min-h-0 pb-panel p-3.5 flex flex-col overflow-hidden">
                <div className="shrink-0 fc-league-header rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 mb-2.5 border border-white/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {activeDomesticCup.country && (
                      <CountryFlag country={activeDomesticCup.country} size="sm" />
                    )}
                    <Trophy className="h-4 w-4 text-white shrink-0" />
                    <h2 className="font-display text-base sm:text-lg font-extrabold uppercase text-white truncate">
                      {activeDomesticCup.name}
                    </h2>
                    {countryDomesticCups.length > 1 && (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-950/75 p-0.5 ml-1">
                        {countryDomesticCups.map((dc) => (
                          <button
                            key={dc.id}
                            type="button"
                            onClick={() => {
                              setSelectedDomesticCupId(dc.id);
                              setSelectedDomesticRoundIdx(null);
                            }}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                              dc.id === activeDomesticCup.id
                                ? 'bg-white text-slate-950'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {dc.shortName}
                          </button>
                        ))}
                      </div>
                    )}
                    <span className="relative group inline-flex items-center shrink-0">
                      <button
                        type="button"
                        aria-label="Cup format info"
                        title={domesticInfoTooltip}
                        className="h-5 w-5 rounded-full border border-white/25 bg-white/10 text-white inline-flex items-center justify-center hover:bg-white hover:text-slate-950 transition"
                      >
                        <AlertCircle className="h-3.5 w-3.5" />
                      </button>
                      <span className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute left-0 top-full mt-1.5 z-40 w-64 rounded-lg border border-white/15 bg-slate-950/95 px-2.5 py-2 text-[11px] font-medium text-slate-200 shadow-xl">
                        {domesticInfoTooltip}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs font-mono-num text-slate-300">
                    <span>
                      {activeDomesticCup.championClubId
                        ? `Winner: ${state.clubs[activeDomesticCup.championClubId]?.name}`
                        : `${activeDomesticCup.rounds[displayRoundIdx]}${roundDate ? ` • ${formatShortCalendarDate(roundDate)}` : ''}`}
                    </span>
                    <span className="text-slate-400">
                      {seasonDisplayLabel}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto pb-2 mb-2 border-b border-white/10 no-scrollbar">
                  {activeDomesticCup.rounds.map((rName, idx) => {
                    const hasMatches = activeDomesticCup.matches.some((m) => m.roundIndex === idx);
                    const active = idx === displayRoundIdx;
                    return (
                      <button
                        key={`${rName}-${idx}`}
                        type="button"
                        disabled={!hasMatches}
                        onClick={() => setSelectedDomesticRoundIdx(idx)}
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                          active
                            ? 'bg-white text-slate-950'
                            : hasMatches
                              ? 'bg-slate-950/60 text-slate-200 hover:bg-slate-900'
                              : 'bg-slate-950/30 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {rName}
                      </button>
                    );
                  })}
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                  {roundMatches.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      Round draw pending.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                      {roundMatches.map((m) => {
                        const home = state.clubs[m.homeClubId];
                        const away = state.clubs[m.awayClubId];
                        const isUserHome = m.homeClubId === userClub.id;
                        const isUserAway = m.awayClubId === userClub.id;
                        return (
                          <div
                            key={m.id}
                            className={`grid grid-cols-[1fr_72px_1fr] items-center rounded-xl border px-3.5 py-2.5 gap-2 transition ${
                              isUserHome || isUserAway
                                ? 'border-white/30 bg-white/[0.08]'
                                : 'border-white/[0.07] bg-white/[0.04] hover:bg-white/[0.08]'
                            }`}
                          >
                            <span
                              className={`flex items-center gap-2 min-w-0 truncate ${
                                isUserHome ? 'text-white font-extrabold' : 'text-slate-200 font-semibold'
                              }`}
                            >
                              <ClubCrest club={home} size="xs" />
                              <span className="truncate">{home?.name ?? m.homeClubId}</span>
                              {isUserHome && (
                                <Star className="h-3 w-3 shrink-0 fill-white text-white" aria-label="Your club" />
                              )}
                            </span>
                            <span className="text-center font-mono-num font-bold text-slate-200">
                              {m.played
                                ? `${m.homeGoals} - ${m.awayGoals}${m.penalties ? ` (${m.penalties.home}-${m.penalties.away}p)` : m.wentToExtraTime ? ' AET' : ''}`
                                : 'vs'}
                            </span>
                            <span
                              className={`flex items-center justify-end gap-2 min-w-0 truncate ${
                                isUserAway ? 'text-white font-extrabold' : 'text-slate-200 font-semibold'
                              }`}
                            >
                              {isUserAway && (
                                <Star className="h-3 w-3 shrink-0 fill-white text-white" aria-label="Your club" />
                              )}
                              <span className="truncate">{away?.name ?? m.awayClubId}</span>
                              <ClubCrest club={away} size="xs" />
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
