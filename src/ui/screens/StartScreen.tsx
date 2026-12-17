import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Database,
  FolderOpen,
  Globe,
  History,
  Minus,
  Play,
  Plus,
  Search,
  Shield,
  Star,
  Target,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import { getSeasonStartDate } from '../../core-domain/calendar';
import { UEFA_COUNTRY_QUOTAS } from '../../core-domain/european-cups';
import {
  DEFAULT_SEASON_DATABASE_ID,
  getSeasonDatabaseMeta,
  getSeasonStartYear,
} from '../../core-domain/season-database';
import { Club, DataPack, League, SeasonDatabaseId } from '../../core-domain/types';
import { applyDataPackToCareerState, validateDataPack } from '../../data-loader/datapack-loader';
import type { ProceduralWorld } from '../../data-loader/procedural-generator';
import { loadRealWorldAsync } from '../../data-loader/world-loader-async';
import { ClubCrest } from '../components/ClubCrest';
import { CountryFlag, LeagueLogoBadge } from '../components/CountryFlag';
import {
  AnimatedNumber,
  AuraButton,
  AuraCard,
  KineticGridBg,
  ScrambleText,
  SlidingTabs,
  TiltCard,
} from '../components/motion';
import { NativeDialog } from '../components/NativeDialog';
import { RemakeHistoryModal } from '../components/RemakeHistoryModal';
import { formatMoney } from '../utils/format';

interface StartScreenProps {
  hasSavedCareer: boolean;
  onResumeCareer: () => void;
  onStartCareer: (
    clubId: string,
    managerName: string,
    managerNationality: string,
    managerAge: number,
    dataPack: DataPack | null,
    databaseSeason?: SeasonDatabaseId
  ) => void;
}

const SAMPLE_PACK: DataPack = {
  packId: 'custom-legends-pack-v1',
  name: 'Custom Club & Manager Tweaks (Sample Pack)',
  version: '1.0.0',
  author: 'PITCHBOSS User',
  leagues: [{ id: 'league-serie-a', name: 'Serie A Enilive', shortName: 'SA' }],
  clubs: [
    {
      id: 'real-club-44',
      name: 'FC Internazionale Milano',
      shortName: 'INT',
      stadiumName: 'Stadio Giuseppe Meazza',
      primaryColor: '#00529f',
      secondaryColor: '#0b0e14',
    },
    {
      id: 'real-club-47',
      name: 'AC Milan',
      shortName: 'ACM',
      stadiumName: 'Stadio San Siro',
    },
  ],
};

const COUNTRIES = [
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
  'Switzerland',
  'Austria',
  'Scotland',
  'Sweden',
  'Ireland',
  'Northern Ireland',
  'San Marino',
] as const;

const NATIONALITIES = [
  ...Array.from(
    new Set([
      ...Object.keys(UEFA_COUNTRY_QUOTAS),
      'Argentina',
      'Australia',
      'Brazil',
      'Cameroon',
      'Canada',
      'Chile',
      'Colombia',
      'Ivory Coast',
      'Japan',
      'Mexico',
      'Morocco',
      'Nigeria',
      'Senegal',
      'South Korea',
      'United States',
      'Uruguay',
    ])
  ).sort((a, b) => a.localeCompare(b)),
];

const EMPTY_WORLD: ProceduralWorld = {
  leagues: [],
  cups: [],
  clubs: {},
  players: {},
  referees: {},
  fixtures: [],
  totalMatchweeks: 38,
};

function getClubStarRating(prestige: number): number {
  return Math.max(1, Math.min(5, Math.round((prestige / 100) * 5 * 2) / 2));
}

export const StartScreen: React.FC<StartScreenProps> = ({
  hasSavedCareer,
  onResumeCareer,
  onStartCareer,
}) => {
  const [databaseSeason, setDatabaseSeason] = useState<SeasonDatabaseId>(DEFAULT_SEASON_DATABASE_ID);
  const [remakeHistoryOpen, setRemakeHistoryOpen] = useState<boolean>(false);
  const [isSwitchingSeason, setIsSwitchingSeason] = useState<boolean>(false);
  const [loadedWorld, setLoadedWorld] = useState<ProceduralWorld | null>(null);
  useEffect(() => {
    let active = true;
    setIsSwitchingSeason(true);
    void loadRealWorldAsync(202701, databaseSeason).then((w) => {
      if (active) {
        setLoadedWorld(w);
        setIsSwitchingSeason(false);
      }
    });
    return () => {
      active = false;
    };
  }, [databaseSeason]);
  const activeSeasonMeta = useMemo(() => getSeasonDatabaseMeta(databaseSeason), [databaseSeason]);
  const baseWorld = loadedWorld ?? EMPTY_WORLD;
  const isLoadingWorld = loadedWorld === null;
  const [dataPack, setDataPack] = useState<DataPack | null>(null);
  const [packStatus, setPackStatus] = useState<string>('');
  const [packError, setPackError] = useState<boolean>(false);
  const [packModalOpen, setPackModalOpen] = useState<boolean>(false);

  const [selectedCountry, setSelectedCountry] = useState<string>('Italy');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('league-serie-a');
  const [selectedClubId, setSelectedClubId] = useState<string>('real-club-44');

  // 1b: Choice between creating custom manager or selecting existing real manager
  const [managerMode, setManagerMode] = useState<'create' | 'existing'>('existing');
  const [firstName, setFirstName] = useState<string>('Cristian');
  const [lastName, setLastName] = useState<string>('Chivu');
  const [managerAge, setManagerAge] = useState<number>(46);
  const [managerNationality, setManagerNationality] = useState<string>('Romania');
  const [existingManagerClubOrigin, setExistingManagerClubOrigin] = useState<string>('Inter');

  const [managerModalOpen, setManagerModalOpen] = useState<boolean>(false);
  const [managerCountryFilter, setManagerCountryFilter] = useState<string>('All');
  const [managerQuery, setManagerQuery] = useState<string>('');

  const previewWorld = useMemo(() => {
    if (!dataPack) return baseWorld;
    const baseStartYear = getSeasonStartYear(databaseSeason);
    const dummyState = {
      version: 1,
      seed: 202701,
      season: 1,
      databaseSeason,
      matchweek: 1,
      totalMatchweeks: baseWorld.totalMatchweeks,
      currentDate: getSeasonStartDate(1, baseStartYear),
      lastDevelopmentMonth: `${baseStartYear}-07`,
      lastCalendarAlert: null,
      userClubId: 'real-club-44',
      managerName: 'Preview',
      managerReputation: 60,
      activeDataPackName: null,
      leagues: baseWorld.leagues,
      cups: baseWorld.cups,
      clubs: baseWorld.clubs,
      players: baseWorld.players,
      referees: baseWorld.referees,
      fixtures: baseWorld.fixtures,
      shortlistPlayerIds: [],
      incomingOffers: [],
      transferHistory: [],
      inbox: [],
      jobOffers: [],
    };
    return applyDataPackToCareerState(dummyState, dataPack).state;
  }, [baseWorld, dataPack, databaseSeason]);

  const playableCountries = useMemo(() => {
    const present = Array.from(
      new Set(
        previewWorld.leagues
          .filter((l) => l.simulationTier !== 'CPU_BACKGROUND')
          .map((l) => l.country)
      )
    );
    const list = present.length > 0 ? present : [...COUNTRIES];
    return list.sort(
      (a, b) =>
        (UEFA_COUNTRY_QUOTAS[a]?.uefaRank ?? 99) - (UEFA_COUNTRY_QUOTAS[b]?.uefaRank ?? 99)
    );
  }, [previewWorld.leagues]);

  const countryLeagues = useMemo(
    () =>
      previewWorld.leagues.filter(
        (l) => l.country === selectedCountry && l.simulationTier !== 'CPU_BACKGROUND'
      ),
    [previewWorld.leagues, selectedCountry]
  );

  const selectedLeague = useMemo(
    () => previewWorld.leagues.find((l) => l.id === selectedLeagueId) ?? countryLeagues[0],
    [previewWorld.leagues, selectedLeagueId, countryLeagues]
  );

  useEffect(() => {
    if (selectedLeague && selectedLeague.id !== selectedLeagueId) {
      setSelectedLeagueId(selectedLeague.id);
    }
  }, [selectedLeague, selectedLeagueId]);

  const leagueClubs = useMemo(
    () =>
      Object.values(previewWorld.clubs)
        .filter((c) => c.leagueId === (selectedLeague?.id ?? selectedLeagueId))
        .sort((a, b) => b.prestige - a.prestige),
    [previewWorld.clubs, selectedLeague?.id, selectedLeagueId]
  );

  const wheelIdx = useMemo(() => {
    const idx = leagueClubs.findIndex((c) => c.id === selectedClubId);
    return idx >= 0 ? idx : 0;
  }, [leagueClubs, selectedClubId]);

  const selectedClub = leagueClubs[wheelIdx] ?? leagueClubs[0];

  useEffect(() => {
    if (selectedClub && selectedClub.id !== selectedClubId) {
      setSelectedClubId(selectedClub.id);
    }
  }, [selectedClub, selectedClubId]);

  const clubAvgOvr = useMemo(() => {
    if (!selectedClub) return 70;
    const starters = selectedClub.tactics.slots
      .map((s) => (s.playerId ? previewWorld.players[s.playerId]?.baselineOvr : undefined))
      .filter((v): v is number => typeof v === 'number');
    if (starters.length === 0) return 70;
    return Math.round(starters.reduce((sum, v) => sum + v, 0) / starters.length);
  }, [selectedClub, previewWorld.players]);

  const allManagersGrouped = useMemo(() => {
    const q = managerQuery.trim().toLowerCase();
    const groups: { country: string; league: League; entries: Club[] }[] = [];

    for (const league of previewWorld.leagues) {
      if (league.simulationTier === 'CPU_BACKGROUND') continue;
      if (managerCountryFilter !== 'All' && league.country !== managerCountryFilter) continue;
      const matchingClubs = Object.values(previewWorld.clubs)
        .filter((c) => c.leagueId === league.id)
        .filter((c) => {
          if (!q) return true;
          return (
            c.manager.name.toLowerCase().includes(q) ||
            c.name.toLowerCase().includes(q) ||
            league.name.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => a.manager.name.localeCompare(b.manager.name));

      if (matchingClubs.length > 0) {
        groups.push({ country: league.country, league, entries: matchingClubs });
      }
    }
    return groups;
  }, [previewWorld.leagues, previewWorld.clubs, managerCountryFilter, managerQuery]);

  const applyManagerFromClub = (club: Club) => {
    const parts = club.manager.name.trim().split(/\s+/);
    setFirstName(parts[0] ?? 'Alex');
    setLastName(parts.slice(1).join(' ') || 'Mercer');
    setManagerAge(club.manager.age ?? 45);
    setManagerNationality(club.manager.nationality);
    setExistingManagerClubOrigin(club.name);
  };

  const handleSelectClub = (clubId: string) => {
    setSelectedClubId(clubId);
    const club = previewWorld.clubs[clubId];
    if (club && managerMode === 'existing') {
      applyManagerFromClub(club);
    }
  };

  const handleStepWheel = (delta: number) => {
    if (leagueClubs.length === 0) return;
    const nextIdx = Math.max(0, Math.min(leagueClubs.length - 1, wheelIdx + delta));
    handleSelectClub(leagueClubs[nextIdx].id);
  };

  const handleSelectCountry = (country: string) => {
    setSelectedCountry(country);
    const firstLeague = previewWorld.leagues.find((l) => l.country === country);
    if (firstLeague) {
      setSelectedLeagueId(firstLeague.id);
      const firstClub = Object.values(previewWorld.clubs)
        .filter((c) => c.leagueId === firstLeague.id)
        .sort((a, b) => b.prestige - a.prestige)[0];
      if (firstClub) handleSelectClub(firstClub.id);
    }
  };

  const handlePickExistingManager = (club: Club) => {
    setManagerMode('existing');
    applyManagerFromClub(club);
    setManagerModalOpen(false);
  };

  const handleSwitchMode = (mode: 'create' | 'existing') => {
    setManagerMode(mode);
    if (mode === 'existing') {
      setManagerModalOpen(true);
    } else if (!firstName.trim() || !lastName.trim()) {
      setFirstName('Alex');
      setLastName('Mercer');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = validateDataPack(parsed);
      if (!result.valid || !result.pack) {
        setPackError(true);
        setPackStatus(`Invalid Data Pack: ${result.errors.join(' ')}`);
        return;
      }
      setPackError(false);
      setDataPack(result.pack);
      setPackStatus(`Loaded "${result.pack.name}" v${result.pack.version}`);
    } catch {
      setPackError(true);
      setPackStatus('Failed to parse JSON Data Pack file.');
    }
  };

  const resolvedManagerName =
    `${firstName.trim()} ${lastName.trim()}`.replace(/\s+/g, ' ').trim() || 'Alex Mercer';

  const selectedCountryIdx = useMemo(() => {
    const idx = playableCountries.indexOf(selectedCountry);
    return idx >= 0 ? idx : 0;
  }, [playableCountries, selectedCountry]);

  const handleStepCountry = (delta: number) => {
    const nextIdx = (selectedCountryIdx + delta + playableCountries.length) % playableCountries.length;
    handleSelectCountry(playableCountries[nextIdx]);
  };

  return (
    <KineticGridBg
      contentClassName="flex-1 min-h-0 flex flex-col"
      className="pb-club-canvas min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col overflow-x-hidden"
    >
      <div className="relative flex-1 min-h-0 mx-auto w-full max-w-[1440px] p-4 sm:p-5 flex flex-col gap-3">
        {/* Compact Top Bar: Brand + Inline Manager Identity + Packs/Resume */}
        <header className="shrink-0 relative z-30 pb-panel px-4 py-2 flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white uppercase leading-none">
                PITCHBOSS
              </h1>

              <span className="hidden sm:inline-block h-5 w-px bg-white/15" aria-hidden="true" />

              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <User className="h-4 w-4 text-white shrink-0" />
                <span className="font-display text-base sm:text-lg font-bold uppercase tracking-wide text-white truncate">
                  {resolvedManagerName}
                </span>
                <CountryFlag country={managerNationality} size="xs" />
                {managerMode === 'existing' && (
                  <>
                    <span className="font-mono-num text-[11px] text-slate-400">{managerAge}y</span>
                    <span className="hidden md:inline-block rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200">
                      {existingManagerClubOrigin}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-900/90 p-0.5">
                <Database
                  className={`h-3.5 w-3.5 ml-1.5 mr-0.5 shrink-0 ${
                    isSwitchingSeason ? 'text-white/50 animate-pulse' : 'text-white'
                  }`}
                />
                <button
                  type="button"
                  aria-pressed={databaseSeason === DEFAULT_SEASON_DATABASE_ID}
                  onClick={() => setDatabaseSeason(DEFAULT_SEASON_DATABASE_ID)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-mono-num transition ${
                    databaseSeason === DEFAULT_SEASON_DATABASE_ID
                      ? 'bg-white text-slate-950 font-extrabold shadow-sm'
                      : 'text-slate-300 hover:text-white font-bold'
                  }`}
                >
                  26/27
                </button>
                <button
                  type="button"
                  aria-pressed={databaseSeason !== DEFAULT_SEASON_DATABASE_ID}
                  onClick={() => setRemakeHistoryOpen(true)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] transition ${
                    databaseSeason !== DEFAULT_SEASON_DATABASE_ID
                      ? 'bg-white text-slate-950 font-extrabold shadow-sm'
                      : 'text-slate-300 hover:text-white font-bold'
                  }`}
                >
                  <History className="h-3 w-3 shrink-0" />
                  <span>
                    {databaseSeason !== DEFAULT_SEASON_DATABASE_ID
                      ? `Remake History • ${activeSeasonMeta.label}`
                      : 'Remake History'}
                  </span>
                </button>
                <div className="group relative flex items-center pr-0.5">
                  <button
                    type="button"
                    aria-label="Season database info"
                    title={`${activeSeasonMeta.fullLabel}: ${activeSeasonMeta.description}`}
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/35 bg-white/10 text-[10px] font-extrabold text-white hover:bg-white hover:text-slate-950 transition"
                  >
                    !
                  </button>
                  <div className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute right-0 top-full mt-2 z-50 w-72 rounded-xl border border-white/20 bg-slate-950/95 p-2.5 text-left text-[11px] leading-snug text-slate-200 shadow-2xl space-y-1.5">
                    <div className="font-bold text-white">{activeSeasonMeta.fullLabel}</div>
                    <div>{activeSeasonMeta.description}</div>
                    {activeSeasonMeta.reigningChampions && activeSeasonMeta.reigningChampions.length > 0 && (
                      <div className="border-t border-white/10 pt-1 text-[10px] text-slate-300">
                        <span className="font-bold text-white">Defending Champions: </span>
                        {activeSeasonMeta.reigningChampions.map((rc) => `${rc.competition}: ${rc.club}`).join(' • ')}
                      </div>
                    )}
                    {activeSeasonMeta.eraStorylines && activeSeasonMeta.eraStorylines.length > 0 && (
                      <div className="border-t border-white/10 pt-1 text-[10px] text-slate-300 space-y-0.5">
                        {activeSeasonMeta.eraStorylines.map((line) => (
                          <div key={line}>• {line}</div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <SlidingTabs
                ariaLabel="Manager profile mode"
                size="sm"
                value={managerMode}
                onChange={handleSwitchMode}
                items={[
                  {
                    id: 'create',
                    label: 'Create',
                    icon: <UserPlus className="h-3.5 w-3.5" />,
                  },
                  {
                    id: 'existing',
                    label: 'Existing',
                    icon: <UserCheck className="h-3.5 w-3.5" />,
                  },
                ]}
              />

              {managerMode === 'existing' && (
                <button
                  type="button"
                  onClick={() => setManagerModalOpen(true)}
                  aria-label="Browse existing managers"
                  title="Browse Managers"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/50 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 transition"
                >
                  <Search className="h-3.5 w-3.5" />
                  Browse
                </button>
              )}

              <button
                type="button"
                onClick={() => setPackModalOpen(true)}
                title="Data Packs"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-white/60 hover:text-white transition"
              >
                <Shield className="h-3.5 w-3.5 text-white" />
                {dataPack ? dataPack.name : 'Packs'}
              </button>

              {hasSavedCareer && (
                <button
                  type="button"
                  onClick={onResumeCareer}
                  title="Resume Saved Career"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/50 bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 transition"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Resume
                </button>
              )}
            </div>
          </div>

          {managerMode === 'create' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pt-1 border-t border-white/10 items-center">
              <div className="lg:col-span-3">
                <input
                  type="text"
                  aria-label="First Name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  maxLength={24}
                  placeholder="First Name"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-white outline-none focus:border-white"
                />
              </div>

              <div className="lg:col-span-3">
                <input
                  type="text"
                  aria-label="Last Name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  maxLength={24}
                  placeholder="Last Name"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-white outline-none focus:border-white"
                />
              </div>

              <div className="lg:col-span-3">
                <select
                  aria-label="Nationality"
                  value={NATIONALITIES.includes(managerNationality) ? managerNationality : 'Other'}
                  onChange={(e) => {
                    if (e.target.value !== 'Other') setManagerNationality(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white outline-none focus:border-white"
                >
                  {NATIONALITIES.map((nat) => (
                    <option key={nat} value={nat}>
                      {nat}
                    </option>
                  ))}
                  {!NATIONALITIES.includes(managerNationality) && (
                    <option value="Other">{managerNationality}</option>
                  )}
                </select>
              </div>

              <div className="lg:col-span-3">
                <div className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setManagerAge((a) => Math.max(26, a - 1))}
                    className="h-6 w-6 rounded bg-slate-800 text-slate-200 flex items-center justify-center hover:bg-slate-700"
                    aria-label="Decrease age"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <input
                    type="range"
                    aria-label="Manager Age"
                    min={26}
                    max={74}
                    value={managerAge}
                    onChange={(e) => setManagerAge(Number(e.target.value))}
                    className="w-full"
                  />
                  <button
                    type="button"
                    onClick={() => setManagerAge((a) => Math.min(74, a + 1))}
                    className="h-6 w-6 rounded bg-slate-800 text-slate-200 flex items-center justify-center hover:bg-slate-700"
                    aria-label="Increase age"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <span className="font-mono-num text-xs font-extrabold text-white w-6 text-right">
                    {managerAge}
                  </span>
                </div>
              </div>
            </div>
          )}
        </header>

        {/* Middle Stage: Floating Country Flags + Logo-Only Leagues + Borderless 3D Club Wheel */}
        <section className="flex-1 min-h-0 flex flex-col gap-2">
          {/* Circular Rotating Flag Carousel (Flags only, zero country text) */}
          <div
            role="region"
            aria-label="Country selector"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                handleStepCountry(-1);
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                handleStepCountry(1);
              }
            }}
            className="shrink-0 relative z-30 pb-preserve-dark rounded-2xl border border-white/10 bg-black/35 px-12 py-0.5 backdrop-blur-sm outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <button
              type="button"
              onClick={() => handleStepCountry(-1)}
              aria-label="Previous country"
              className="ie-wh-arr left-2.5 !h-8 !w-8"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="ie-flag-stage">
              <div className="ie-flag-wheel">
                {[-3, -2, -1, 0, 1, 2, 3].map((offset) => {
                  const cIdx = (selectedCountryIdx + offset + playableCountries.length) % playableCountries.length;
                  const country = playableCountries[cIdx];
                  const isCenter = offset === 0;
                  const abs = Math.abs(offset);
                  return (
                    <motion.button
                      key={country}
                      type="button"
                      onClick={() => !isCenter && handleSelectCountry(country)}
                      title={country}
                      aria-label={country}
                      aria-pressed={isCenter}
                      initial={false}
                      animate={{
                        x: offset * 68,
                        scale: Math.max(0.66, 1.12 - abs * 0.15),
                        rotateY: -offset * 18,
                        opacity: isCenter ? 1 : Math.max(0.28, 0.9 - abs * 0.2),
                      }}
                      transition={{ type: 'spring', stiffness: 340, damping: 28 }}
                      style={{ zIndex: 10 - abs }}
                      className={`ie-flag-item ${isCenter ? 'is-center' : ''}`}
                    >
                      <CountryFlag country={country} size="md" />
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleStepCountry(1)}
              aria-label="Next country"
              className="ie-wh-arr right-2.5 !h-8 !w-8"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Logo-Only Division Selector */}
          <div className="shrink-0 relative z-30 flex flex-wrap items-center justify-center gap-2.5">
            {countryLeagues.map((league) => {
              const active = league.id === selectedLeague?.id;
              return (
                <button
                  key={league.id}
                  type="button"
                  title={
                    league.dataStatus
                      ? `${league.name} (${league.dataStatus === 'VERIFIED' ? 'Verified' : league.dataStatus === 'PARTIAL_VERIFIED' ? 'Partial' : 'Pending Verification'})`
                      : league.name
                  }
                  aria-label={league.name}
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedLeagueId(league.id);
                    const first = Object.values(previewWorld.clubs)
                      .filter((c) => c.leagueId === league.id)
                      .sort((a, b) => b.prestige - a.prestige)[0];
                    if (first) handleSelectClub(first.id);
                  }}
                  className={`pb-preserve-dark rounded-xl border p-1 transition-all ${
                    active
                      ? 'border-white bg-white/20 scale-105 shadow-[0_0_18px_-4px_rgba(255, 255, 255,0.55)]'
                      : 'border-white/10 bg-black/30 opacity-65 hover:opacity-100 hover:border-white/35'
                  }`}
                >
                  <LeagueLogoBadge
                    logoUrl={league.logoUrl}
                    name={league.name}
                    shortName={league.shortName}
                    size="md"
                  />
                </button>
              );
            })}
          </div>

          {/* IE Manager Borderless 3D Perspective Club Wheel */}
          <div className="flex-1 min-h-0 relative z-10 ie-wheel-stage">
            <button
              type="button"
              className="ie-wh-arr left-1 sm:left-3"
              disabled={wheelIdx <= 0}
              onClick={() => handleStepWheel(-1)}
              aria-label="Previous club"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="ie-wheel">
              {leagueClubs.map((club, idx) => {
                const d = idx - wheelIdx;
                if (Math.abs(d) > 3) return null;
                const isCenter = d === 0;
                const scale = Math.max(0.58, 1 - Math.abs(d) * 0.17);
                const translateX = d * 268;
                const rotateY = Math.max(-44, Math.min(44, -d * 26));
                const opacity = isCenter ? 1 : Math.max(0.24, 1 - Math.abs(d) * 0.28);
                const stars = getClubStarRating(club.prestige);
                const fullStars = Math.floor(stars);

                const cardVars = {
                  '--tc-accent': '#2dd4bf',
                  '--tc-glow': 'rgba(45, 212, 191, 0.34)',
                  zIndex: 20 - Math.abs(d),
                } as React.CSSProperties;

                const cardInner = (
                  <div className="relative flex-1 flex flex-col items-center justify-between text-center h-full">
                    {/* Top Standard Arena Accent Bar */}
                    <div
                      className="pointer-events-none absolute -top-4 -left-4 -right-4 h-1.5"
                      style={{
                        background: 'linear-gradient(90deg, #3b82f6, #2dd4bf)',
                      }}
                    />
                    {/* Poster Watermark */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none select-none absolute top-3 inset-x-0 font-display text-6xl xl:text-7xl font-black uppercase tracking-tighter text-white/[0.045] leading-none"
                    >
                      {club.shortName}
                    </div>

                    <div className="relative z-10 flex-1 flex items-center justify-center py-2 w-full">
                      <ClubCrest
                        club={club}
                        size="3xl"
                        className="!h-[clamp(124px,20dvh,216px)] !w-[clamp(124px,20dvh,216px)] drop-shadow-[0_14px_24px_rgba(0,0,0,0.65)]"
                      />
                    </div>

                    <div className="relative z-10 w-full space-y-1.5 pt-1">
                      <div>
                        <h3 className="font-display text-xl xl:text-2xl font-black uppercase tracking-wide text-white truncate max-w-full leading-tight">
                          {club.name}
                        </h3>
                        <p className="text-[11px] text-slate-400 truncate max-w-full">
                          {club.stadiumName}
                        </p>
                      </div>

                      <div className="flex items-center justify-center gap-0.5 text-amber-400" aria-label={`Prestige ${stars} out of 5`}>
                        {Array.from({ length: 5 }).map((_, sIdx) => (
                          <Star
                            key={sIdx}
                            className={`h-3.5 w-3.5 ${
                              sIdx < fullStars ? 'fill-amber-400 text-amber-400' : 'text-slate-700'
                            }`}
                          />
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 w-full">
                        <div
                          title="Transfer Budget"
                          className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-slate-950/85 px-2.5 py-1.5 text-left"
                        >
                          <Wallet className="h-3.5 w-3.5 shrink-0 text-white" />
                          <span className="font-mono-num text-xs font-bold text-white truncate">
                            {formatMoney(club.finances.transferBudget)}
                          </span>
                        </div>
                        <div
                          title="Board Objective"
                          className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-slate-950/85 px-2.5 py-1.5 text-left"
                        >
                          <Target className="h-3.5 w-3.5 shrink-0 text-white" />
                          <span className="text-[11px] font-bold text-white truncate">
                            {club.boardObjective}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-200 font-semibold truncate max-w-full">
                        <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{club.manager.name}</span>
                      </div>
                    </div>
                  </div>
                );

                return (
                  <motion.div
                    key={club.id}
                    role="button"
                    tabIndex={0}
                    initial={false}
                    animate={{ x: translateX, y: 0, scale, rotateY, opacity }}
                    transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                    onClick={() => !isCenter && handleSelectClub(club.id)}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && !isCenter) {
                        e.preventDefault();
                        handleSelectClub(club.id);
                      }
                    }}
                    style={cardVars}
                    className={`ie-tcard ${isCenter ? 'is-center' : ''}`}
                  >
                    {isCenter ? (
                      <TiltCard maxTilt={8} className="flex-1 h-full flex flex-col" cardClassName="flex-1 h-full flex flex-col rounded-2xl">
                        {cardInner}
                      </TiltCard>
                    ) : (
                      cardInner
                    )}
                  </motion.div>
                );
              })}
            </div>

            <button
              type="button"
              className="ie-wh-arr right-1 sm:right-3"
              disabled={wheelIdx >= leagueClubs.length - 1}
              onClick={() => handleStepWheel(1)}
              aria-label="Next club"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </section>

        {/* Bottom Selected Club Characteristics & Launch Bar */}
        {isLoadingWorld && (
          <div className="shrink-0 relative z-30 pb-panel-hero flex items-center justify-center rounded-2xl px-4 py-4 text-xs font-bold uppercase tracking-wider text-slate-300">
            Loading 53-Nation Football Database…
          </div>
        )}
        {selectedClub && (
          <AuraCard
            as="div"
            animateEnter={false}
            breathing
            auraColor="rgba(255, 255, 255, 0.16)"
            borderColor="rgba(255, 255, 255, 0.35)"
            className="shrink-0 relative z-30 pb-panel-hero flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-2.5"
          >
            <div className="flex items-center gap-3 min-w-0">
              <ClubCrest club={selectedClub} size="lg" />
              {selectedLeague && (
                <LeagueLogoBadge
                  logoUrl={selectedLeague.logoUrl}
                  name={selectedLeague.name}
                  shortName={selectedLeague.shortName}
                  size="sm"
                />
              )}
              <div className="min-w-0">
                <div className="font-display text-xl sm:text-2xl font-extrabold uppercase text-white truncate leading-tight">
                  <ScrambleText text={selectedClub.name} />{' '}
                  <span className="text-white">
                    • <AnimatedNumber value={clubAvgOvr} mode="pop" />
                  </span>
                </div>
                <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                  <span className="inline-flex items-center gap-1" title="Manager">
                    <User className="h-3 w-3 text-slate-400" />
                    <span className="font-bold text-white">{resolvedManagerName}</span>
                    <CountryFlag country={managerNationality} size="xs" />
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-num font-bold text-white" title="Transfer Budget">
                    <Wallet className="h-3 w-3" />
                    {formatMoney(selectedClub.finances.transferBudget)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-cyan-300" title="Board Objective">
                    <Target className="h-3 w-3" />
                    {selectedClub.boardObjective}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-num font-bold text-amber-300" title="Club Prestige">
                    <Star className="h-3 w-3 fill-amber-300" />
                    {selectedClub.prestige}
                  </span>
                </div>
              </div>
            </div>

            <AuraButton
              onClick={() =>
                onStartCareer(
                  selectedClub.id,
                  resolvedManagerName,
                  managerNationality,
                  managerAge,
                  dataPack,
                  databaseSeason
                )
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-2.5 text-sm font-extrabold uppercase tracking-wider text-slate-950 shadow-lg hover:bg-slate-200 shrink-0"
            >
              <Play className="h-4 w-4 fill-current" />
              Start Career
            </AuraButton>
          </AuraCard>
        )}
      </div>

      <RemakeHistoryModal
        open={remakeHistoryOpen}
        selectedSeason={databaseSeason}
        onSelect={(seasonId) => {
          setDatabaseSeason(seasonId);
          setRemakeHistoryOpen(false);
        }}
        onClose={() => setRemakeHistoryOpen(false)}
      />

      {/* Existing Real Manager Picker Modal (grouped by country flag & league logo) */}
      <NativeDialog
        open={managerModalOpen}
        onClose={() => setManagerModalOpen(false)}
        title="Existing Managers"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={managerQuery}
                onChange={(e) => setManagerQuery(e.target.value)}
                placeholder="Search manager or club..."
                className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-white"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                title="All"
                aria-label="All countries"
                onClick={() => setManagerCountryFilter('All')}
                className={`inline-flex items-center justify-center rounded-lg px-2.5 py-1.5 transition ${
                  managerCountryFilter === 'All'
                    ? 'bg-white text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Globe className="h-4 w-4" />
              </button>
              {playableCountries.map((c) => (
                <button
                  key={c}
                  type="button"
                  title={c}
                  aria-label={c}
                  onClick={() => setManagerCountryFilter(c)}
                  className={`inline-flex items-center justify-center rounded-lg p-1.5 transition ${
                    managerCountryFilter === c
                      ? 'bg-white ring-2 ring-white'
                      : 'bg-slate-800 hover:bg-slate-700 opacity-75 hover:opacity-100'
                  }`}
                >
                  <CountryFlag country={c} size="xs" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 max-h-[55vh] overflow-y-auto pr-1">
            {allManagersGrouped.map((group) => (
              <div key={group.league.id} className="space-y-2">
                <div className="sticky top-0 z-10 flex items-center gap-2 rounded-lg bg-[#121a28] px-3 py-1.5 border border-slate-800">
                  <CountryFlag country={group.country} size="xs" />
                  <LeagueLogoBadge
                    logoUrl={group.league.logoUrl}
                    name={group.league.name}
                    shortName={group.league.shortName}
                    size="sm"
                  />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200">
                    {group.league.name}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {group.entries.map((club) => (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => handlePickExistingManager(club)}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2.5 text-left hover:border-white hover:bg-slate-800/80 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClubCrest club={club} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {club.manager.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate flex items-center gap-1.5">
                            <span className="truncate">{club.name}</span>
                            <CountryFlag country={club.manager.nationality} size="xs" />
                            <span>{club.manager.age}y</span>
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {allManagersGrouped.length === 0 && (
              <p className="text-center text-xs text-slate-400 py-8">
                No results for &ldquo;{managerQuery}&rdquo;.
              </p>
            )}
          </div>
        </div>
      </NativeDialog>

      {/* Data Packs Modal */}
      <NativeDialog
        open={packModalOpen}
        onClose={() => setPackModalOpen(false)}
        title="Custom Data Packs"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-300">
            Load a local <code className="text-white">.datapack.json</code> file or apply the built-in sample pack.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-white transition">
              <Upload className="h-4 w-4 text-white" />
              <span>Upload .datapack.json</span>
              <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
            </label>

            <button
              type="button"
              onClick={() => {
                setDataPack(SAMPLE_PACK);
                setPackError(false);
                setPackStatus(`Loaded sample pack "${SAMPLE_PACK.name}".`);
              }}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
            >
              Load Sample Pack
            </button>

            {dataPack && (
              <button
                type="button"
                onClick={() => {
                  setDataPack(null);
                  setPackError(false);
                  setPackStatus('Data Pack cleared.');
                }}
                className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition"
              >
                Clear Pack
              </button>
            )}
          </div>

          {packStatus && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                packError
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              {packStatus}
            </div>
          )}
        </div>
      </NativeDialog>
    </KineticGridBg>
  );
};
