import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudRain,
  CloudSnow,
  FastForward,
  Layers,
  Pause,
  Play,
  RefreshCw,
  SkipForward,
  Sun,
  User,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatCalendarDate } from '../../core-domain/calendar';
import {
  getDatapackFatigueSummary,
  getDatapackMatchIntensity,
  suggestLiveMatchSubstitutions,
} from '../../core-domain/datapack-ui-bridge';
import { ensureClubSchemes } from '../../core-domain/schemes';
import {
  CareerState,
  MatchSummary,
  Mentality,
  PressingStyle,
  QuickTacticId,
  SmartTacticShift,
} from '../../core-domain/types';
import { LiveMatchSnapshot, LiveMatchStepper, createLiveMatchStepper } from '../../match-engine/engine';
import { ClubCrest } from '../components/ClubCrest';
import { LiveMatchCanvas } from '../components/LiveMatchCanvas';
import { AnimatedNumber, AuraButton, AuraCard, FcViewTransition, ScrambleText } from '../components/motion';
import { playGoalFanfare, playWhistle } from '../utils/sound-engine';

interface MatchdayScreenProps {
  state: CareerState;
  onCompleteMatch: (fixtureId: string, summary: MatchSummary) => void;
  onSelectScheme?: (schemeId: string) => void;
  onBackToHub: () => void;
}

export const MatchdayScreen: React.FC<MatchdayScreenProps> = ({
  state,
  onCompleteMatch,
  onSelectScheme,
  onBackToHub,
}) => {
  const userClub = state.clubs[state.userClubId];
  const userSquad = useMemo(
    () => Object.values(state.players).filter((p) => p.clubId === userClub.id),
    [state.players, userClub.id]
  );
  const { schemes, activeSchemeId } = useMemo(
    () => ensureClubSchemes(userClub, userSquad),
    [userClub, userSquad]
  );
  const nextScheduled = state.fixtures
    .filter(
      (f) =>
        !f.played &&
        (!f.friendlySquad || f.friendlySquad === 'FIRST_TEAM') &&
        (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
    )
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
  const fixture = nextScheduled && nextScheduled.scheduledDate <= state.currentDate ? nextScheduled : undefined;

  const [matchStarted, setMatchStarted] = useState(false);

  const stepper = useMemo<LiveMatchStepper | null>(() => {
    if (!fixture) return null;
    const homeClub = state.clubs[fixture.homeClubId];
    const awayClub = state.clubs[fixture.awayClubId];
    const homePlayers = Object.values(state.players).filter((p) => p.clubId === homeClub.id);
    const awayPlayers = Object.values(state.players).filter((p) => p.clubId === awayClub.id);
    const referee = state.referees[fixture.refereeId];
    return createLiveMatchStepper({
      fixtureId: fixture.id,
      seed: state.seed + state.season * 9001 + state.matchweek * 73,
      homeClub,
      awayClub,
      homePlayers,
      awayPlayers,
      referee,
      weather: fixture.weather,
      isRivalMatch: homeClub.rivalClubIds.includes(awayClub.id),
      userSide: fixture.homeClubId === userClub.id ? 'home' : 'away',
    });
  }, [fixture?.id, matchStarted ? 'locked' : activeSchemeId]); // allow scheme switch strictly pre-kickoff

  const [snapshot, setSnapshot] = useState<LiveMatchSnapshot | null>(() =>
    stepper ? stepper.getSnapshot() : null
  );

  useEffect(() => {
    if (stepper && !matchStarted) {
      setSnapshot(stepper.getSnapshot());
    }
  }, [stepper, matchStarted]);
  const [summary, setSummary] = useState<MatchSummary | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState<number>(280);
  const [subOutId, setSubOutId] = useState<string>('');
  const [subInId, setSubInId] = useState<string>('');
  const [isHalfTimePause, setIsHalfTimePause] = useState(false);
  const halfTimeDoneRef = useRef(false);
  const [injuryAlert, setInjuryAlert] = useState<string | null>(null);
  const [rightPanelTab, setRightPanelTab] = useState<'feed' | 'subs'>('feed');
  const prevGoalsRef = useRef<number>(0);
  const prevEventsLenRef = useRef<number>(0);

  useEffect(() => {
    setIsHalfTimePause(false);
    halfTimeDoneRef.current = false;
    setInjuryAlert(null);
    setRightPanelTab('feed');
    setSubOutId('');
    setSubInId('');
    prevGoalsRef.current = 0;
    prevEventsLenRef.current = 0;
  }, [fixture?.id]);

  useEffect(() => {
    if (!stepper || !isPlaying || snapshot?.finished) return;
    const timer = window.setInterval(() => {
      const next = stepper.stepMinute();
      setSnapshot(next);
      const totalGoals = next.homeScore + next.awayScore;
      if (totalGoals > prevGoalsRef.current) {
        prevGoalsRef.current = totalGoals;
        playGoalFanfare();
      }
      const newEvents = next.events.slice(prevEventsLenRef.current);
      prevEventsLenRef.current = next.events.length;
      const userInjuryEv = newEvents.find(
        (ev) => ev.type === 'injury' && ev.clubId === userClub.id
      );
      if (userInjuryEv) {
        setIsPlaying(false);
        setInjuryAlert(userInjuryEv.text);
        setRightPanelTab('subs');
        playWhistle();
      } else if (next.minute === 45 && !next.finished && !halfTimeDoneRef.current) {
        setIsPlaying(false);
        setIsHalfTimePause(true);
        setRightPanelTab('subs');
        playWhistle();
      }
      if (next.finished) {
        setIsPlaying(false);
        setIsHalfTimePause(false);
        setSummary(stepper.getSummary());
        playWhistle();
      }
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [stepper, isPlaying, speedMs, snapshot?.finished, userClub.id]);

  if (!fixture || !stepper || !snapshot) {
    return (
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center pb-panel p-6 text-center space-y-4">
        <h2 className="font-display text-2xl font-bold uppercase text-white">
          {nextScheduled ? 'Upcoming Matchday' : 'No Fixture Scheduled'}
        </h2>
        <p className="text-sm text-slate-400">
          {nextScheduled
            ? `Your next match is scheduled for ${formatCalendarDate(nextScheduled.scheduledDate)}. Advance the daily calendar from the Club Hub.`
            : 'Return to the Club Hub to advance or start the next season.'}
        </p>
        <button
          type="button"
          onClick={onBackToHub}
          className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-slate-950"
        >
          Back to Club Hub
        </button>
      </div>
    );
  }

  const homeClub = state.clubs[fixture.homeClubId];
  const awayClub = state.clubs[fixture.awayClubId];
  const userIsHome = homeClub.id === userClub.id;
  const activeMentality = userIsHome ? snapshot.homeMentality : snapshot.awayMentality;
  const activePressing = userIsHome ? snapshot.homePressing : snapshot.awayPressing;
  const activeLineup = userIsHome ? snapshot.homeLineup : snapshot.awayLineup;
  const activeBench = userIsHome ? snapshot.homeBench : snapshot.awayBench;
  const subsRemaining = userIsHome ? snapshot.subsRemainingHome : snapshot.subsRemainingAway;
  const userScoreDiff = userIsHome
    ? snapshot.homeScore - snapshot.awayScore
    : snapshot.awayScore - snapshot.homeScore;
  const matchIntensity = getDatapackMatchIntensity(snapshot.minute, userScoreDiff);
  const subSuggestions = useMemo(
    () =>
      suggestLiveMatchSubstitutions({
        minute: snapshot.minute,
        scoreDiff: userScoreDiff,
        subsRemaining,
        pressingStyle: activePressing,
        lineup: activeLineup,
        bench: activeBench,
        maxSuggestions: 2,
      }),
    [snapshot.minute, userScoreDiff, subsRemaining, activePressing, activeLineup, activeBench]
  );

  const handleInstantSim = () => {
    setMatchStarted(true);
    setIsPlaying(false);
    const res = stepper.finishAll();
    setSnapshot(stepper.getSnapshot());
    setSummary(res);
  };

  const handleTouchlineChange = (mentality: Mentality, pressing: PressingStyle) => {
    if (userIsHome) {
      stepper.applyHomeTacticalChange(mentality, pressing);
    } else {
      stepper.applyAwayTacticalChange(mentality, pressing);
    }
    setSnapshot(stepper.getSnapshot());
  };

  const handleMakeSub = (outId = subOutId, inId = subInId) => {
    if (!outId || !inId) return;
    const ok = userIsHome
      ? stepper.makeHomeSubstitution(outId, inId)
      : stepper.makeAwaySubstitution(outId, inId);
    if (ok) {
      setSubOutId('');
      setSubInId('');
      setInjuryAlert(null);
      setSnapshot(stepper.getSnapshot());
    }
  };

  const handleResumePlay = () => {
    if (isHalfTimePause) {
      halfTimeDoneRef.current = true;
      setIsHalfTimePause(false);
      setInjuryAlert(null);
      playWhistle();
      setMatchStarted(true);
      setIsPlaying(true);
      return;
    }
    if (snapshot.minute === 0 && !isPlaying) {
      playWhistle();
    }
    setInjuryAlert(null);
    setMatchStarted(true);
    setIsPlaying((p) => !p);
  };

  const selectedOutPlayer = activeLineup.find((p) => p.playerId === subOutId);
  const selectedInPlayer = activeBench.find((b) => b.id === subInId);

  return (
    <div className="flex flex-col gap-2.5 lg:h-full lg:min-h-0">
      {/* Broadcast Scoreboard */}
      <AuraCard
        delayIndex={0}
        dualTone
        breathing
        auraColor="rgba(59, 130, 246, 0.26)"
        auraSecondary="rgba(45, 212, 191, 0.26)"
        className="shrink-0 pb-panel-hero p-3.5 relative overflow-hidden"
      >
        <div
          className="pointer-events-none absolute top-0 left-0 right-0 h-0.5 opacity-85"
          style={{
            background: 'linear-gradient(90deg, #3b82f6, #2dd4bf, #38bdf8)',
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 mb-2">
          <span className="inline-flex items-center gap-2">
            <span>{fixture.roundName ?? `MW ${fixture.matchweek}`}</span>
            <span>•</span>
            <span>{homeClub.stadiumName}</span>
            <span title={fixture.weather}>
              {fixture.weather === 'Clear' ? (
                <Sun className="h-3.5 w-3.5 text-white" />
              ) : fixture.weather === 'Snow' ? (
                <CloudSnow className="h-3.5 w-3.5 text-cyan-200" />
              ) : (
                <CloudRain className="h-3.5 w-3.5 text-white" />
              )}
            </span>
          </span>
          {snapshot.minute === 0 && !snapshot.finished && onSelectScheme && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-slate-400 mr-1">
                <Layers className="h-3 w-3 text-white" />
                Scheme:
              </span>
              {schemes.map((sc) => {
                const isActive = sc.id === activeSchemeId;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => onSelectScheme(sc.id)}
                    className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold transition ${
                      isActive
                        ? 'bg-white text-slate-950'
                        : 'bg-slate-900/80 border border-white/10 text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    {sc.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 items-center gap-4">
          <div className="flex items-center justify-end gap-3 text-right">
            <div>
              <div className="font-display text-xl sm:text-2xl font-extrabold uppercase text-white">
                {homeClub.name}
              </div>
              <div className="text-[11px] text-cyan-300 inline-flex items-center justify-end gap-1">
                <User className="h-3 w-3" />
                {homeClub.manager.name}
              </div>
              <div className="font-mono-num text-xs text-slate-400">
                xG <AnimatedNumber value={snapshot.stats.homeXG.toFixed(2)} mode="subtle" /> •{' '}
                <AnimatedNumber value={`${snapshot.stats.homePossession}%`} mode="subtle" />
              </div>
            </div>
            <ClubCrest club={homeClub} size="lg" />
          </div>

          <div className="text-center">
            <div className="font-mono-num text-4xl sm:text-5xl font-extrabold text-white tracking-tight inline-flex items-baseline gap-2">
              <AnimatedNumber value={snapshot.homeScore} mode="pop" />
              <span className="text-slate-600">:</span>
              <AnimatedNumber value={snapshot.awayScore} mode="pop" />
            </div>
            <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 font-mono-num text-xs font-bold text-white">
              <ScrambleText
                text={snapshot.finished ? 'FT' : isHalfTimePause ? "HT 45'" : `${snapshot.minute}'`}
                durationMs={160}
              />
            </div>
            {!snapshot.finished && (
              <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                <span>
                  {snapshot.playState.replace('_', ' ')} • {snapshot.currentZone}
                </span>
                <span
                  className={`rounded-md border px-1.5 py-0.2 font-mono-num text-[9.5px] font-bold backdrop-blur-sm ${
                    matchIntensity.tone === 'peak'
                      ? 'border-rose-400/60 bg-slate-950/80 text-rose-200'
                      : matchIntensity.tone === 'high'
                        ? 'border-amber-400/60 bg-slate-950/80 text-amber-200'
                        : matchIntensity.tone === 'low'
                          ? 'border-emerald-400/50 bg-slate-950/80 text-emerald-200'
                          : 'border-cyan-400/45 bg-slate-950/80 text-cyan-200'
                  }`}
                >
                  INT {matchIntensity.level >= 0 ? `+${matchIntensity.level}` : matchIntensity.level} • {matchIntensity.label}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 text-left">
            <ClubCrest club={awayClub} size="lg" />
            <div>
              <div className="font-display text-xl sm:text-2xl font-extrabold uppercase text-white">
                {awayClub.name}
              </div>
              <div className="text-[11px] text-cyan-300 inline-flex items-center gap-1">
                <User className="h-3 w-3" />
                {awayClub.manager.name}
              </div>
              <div className="font-mono-num text-xs text-slate-400">
                xG <AnimatedNumber value={snapshot.stats.awayXG.toFixed(2)} mode="subtle" /> •{' '}
                <AnimatedNumber value={`${snapshot.stats.awayPossession}%`} mode="subtle" />
              </div>
            </div>
          </div>
        </div>

        {/* Half-Time / Injury Auto-Pause Banner */}
        <AnimatePresence>
          {(isHalfTimePause || injuryAlert) && !snapshot.finished && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className={`mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ${
                injuryAlert
                  ? 'bg-rose-500/15 text-rose-100'
                  : 'bg-teal-500/15 text-teal-100'
              }`}
            >
              <span className="font-semibold">
                {injuryAlert
                  ? `Infortunio in campo — ${injuryAlert}`
                  : 'Intervallo (45\') — Controlla statistiche, modifica tattiche ed effettua sostituzioni prima del 2° tempo.'}
              </span>
              <button
                type="button"
                onClick={() => setRightPanelTab('subs')}
                className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20 transition"
              >
                Panchina &amp; Cambi ({subsRemaining})
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Simulation Playback Controls */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 pt-2.5 border-t border-slate-800/80">
          {!snapshot.finished ? (
            <>
              <AuraButton
                onClick={handleResumePlay}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold uppercase text-slate-950 hover:bg-[#d8ff66]"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                {isPlaying
                  ? 'Pause'
                  : isHalfTimePause
                    ? 'Riprendi 2° Tempo'
                    : snapshot.minute === 0
                      ? 'Kick Off'
                      : 'Resume'}
              </AuraButton>
              <button
                type="button"
                onClick={() => setSpeedMs((s) => (s === 280 ? 80 : 280))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <FastForward className="h-4 w-4 text-white" />
                {speedMs === 80 ? '4x' : '1x'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMatchStarted(true);
                  setInjuryAlert(null);
                  const shouldStopHT = !halfTimeDoneRef.current && snapshot.minute < 45;
                  if (isHalfTimePause) {
                    halfTimeDoneRef.current = true;
                    setIsHalfTimePause(false);
                  }
                  const next = stepper.stepMany(15, { stopAtHalfTime: shouldStopHT });
                  prevEventsLenRef.current = next.events.length;
                  setSnapshot(next);
                  if (next.minute === 45 && !next.finished && !halfTimeDoneRef.current) {
                    setIsPlaying(false);
                    setIsHalfTimePause(true);
                    setRightPanelTab('subs');
                    playWhistle();
                  }
                  if (next.finished) {
                    setIsPlaying(false);
                    setIsHalfTimePause(false);
                    setSummary(stepper.getSummary());
                    playWhistle();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                +15&apos;
              </button>
              <button
                type="button"
                onClick={handleInstantSim}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                <SkipForward className="h-4 w-4" />
                Instant Result
              </button>
            </>
          ) : (
            <AuraButton
              onClick={() => summary && onCompleteMatch(fixture.id, summary)}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-extrabold uppercase text-slate-950 hover:bg-[#d8ff66]"
            >
              Confirm Result &amp; Advance Matchweek
            </AuraButton>
          )}
        </div>
      </AuraCard>

      {/* 2D Visualizer + Live Feed + Touchline Controls */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-7 flex flex-col gap-2.5 min-h-0">
          {/* 2D Live Canvas Pitch */}
          <LiveMatchCanvas
            ballX={snapshot.ballX}
            ballY={snapshot.ballY}
            events={snapshot.events}
            homeShortName={homeClub.shortName}
            awayShortName={awayClub.shortName}
            homeColor={homeClub.primaryColor}
            awayColor={awayClub.primaryColor}
          />

          {/* Match Stats Comparison */}
          <div className="shrink-0 pb-panel p-3 space-y-1.5 text-xs">
            {(
              [
                ['Possession', `${snapshot.stats.homePossession}%`, `${snapshot.stats.awayPossession}%`],
                ['Expected Goals (xG)', snapshot.stats.homeXG.toFixed(2), snapshot.stats.awayXG.toFixed(2)],
                ['Shots (On Target)', `${snapshot.stats.homeShots} (${snapshot.stats.homeShotsOnTarget})`, `${snapshot.stats.awayShots} (${snapshot.stats.awayShotsOnTarget})`],
                ['Fouls / Corners', `${snapshot.stats.homeFouls} / ${snapshot.stats.homeCorners}`, `${snapshot.stats.awayFouls} / ${snapshot.stats.awayCorners}`],
                ['Cards (Y / R)', `${snapshot.stats.homeYellowCards} / ${snapshot.stats.homeRedCards}`, `${snapshot.stats.awayYellowCards} / ${snapshot.stats.awayRedCards}`],
              ] as const
            ).map(([label, hVal, aVal]) => (
              <div key={label} className="flex items-center justify-between border-b border-slate-800/60 pb-1.5">
                <span className="font-mono-num font-bold text-white w-24">{hVal}</span>
                <span className="text-slate-400 uppercase tracking-wider text-[11px]">{label}</span>
                <span className="font-mono-num font-bold text-white w-24 text-right">{aVal}</span>
              </div>
            ))}
          </div>

          {/* Touchline Controls (Home & Away matches) */}
          {!snapshot.finished && (
            <div className="shrink-0 pb-panel p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-white inline-flex items-center gap-1.5">
                  <RefreshCw className="h-3.5 w-3.5 text-white" />
                  Live Touchline Controls ({subsRemaining} subs left)
                </span>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-lg bg-slate-950/75 p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        stepper.setUserAutoSubs(false);
                        setSnapshot(stepper.getSnapshot());
                      }}
                      className={`rounded-md px-2 py-0.5 transition ${
                        !snapshot.userAutoSubs
                          ? 'bg-white text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Manuali
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stepper.setUserAutoSubs(true);
                        setSnapshot(stepper.getSnapshot());
                      }}
                      className={`rounded-md px-2 py-0.5 transition ${
                        snapshot.userAutoSubs
                          ? 'bg-cyan-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Auto IA
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRightPanelTab('subs')}
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-bold transition ${
                      rightPanelTab === 'subs'
                        ? 'bg-teal-400/25 text-teal-200'
                        : 'bg-slate-900/80 text-slate-300 hover:text-white'
                    }`}
                  >
                    Gestisci Cambi ({subsRemaining})
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  aria-label="Live Mentality"
                  value={activeMentality}
                  onChange={(e) => handleTouchlineChange(e.target.value as Mentality, activePressing)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
                >
                  {(['Ultra Defensive', 'Defensive', 'Balanced', 'Attacking', 'All-Out Attack'] as Mentality[]).map((m) => (
                    <option key={m} value={m}>Mentality: {m}</option>
                  ))}
                </select>
                <select
                  aria-label="Live Pressing"
                  value={activePressing}
                  onChange={(e) => handleTouchlineChange(activeMentality, e.target.value as PressingStyle)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
                >
                  {(['Low Block', 'Balanced', 'High Press', 'Gegenpress'] as PressingStyle[]).map((p) => (
                    <option key={p} value={p}>Press: {p}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  aria-label="Sub Out"
                  value={subOutId}
                  onChange={(e) => setSubOutId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs text-white"
                >
                  <option value="">Sub Off...</option>
                  {activeLineup
                    .filter((p) => !p.redCarded)
                    .map((p) => {
                      const fMeta = getDatapackFatigueSummary(p.fitness);
                      return (
                        <option key={p.playerId} value={p.playerId}>
                          {p.pos} {p.name} ({p.fitness}% • {fMeta.label} {fMeta.eventPct}%)
                        </option>
                      );
                    })}
                </select>
                <select
                  aria-label="Sub In"
                  value={subInId}
                  onChange={(e) => setSubInId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs text-white"
                >
                  <option value="">Sub On...</option>
                  {activeBench.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.pos} {b.name} (OVR {b.ovr})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!subOutId || !subInId || subsRemaining === 0}
                  onClick={() => handleMakeSub()}
                  className="rounded-lg bg-cyan-500/20 border border-cyan-500/40 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-40"
                >
                  Make Sub
                </button>
              </div>
              {subSuggestions.length > 0 && subsRemaining > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1.5 mt-0.5 rounded-lg bg-slate-950/75 px-2.5 py-1.5 border border-white/15">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-white mr-1">
                    AI Sub Advice:
                  </span>
                  {subSuggestions.map((sug) => (
                    <button
                      key={`${sug.outPlayerId}-${sug.inPlayerId}`}
                      type="button"
                      onClick={() => {
                        const ok = userIsHome
                          ? stepper.makeHomeSubstitution(sug.outPlayerId, sug.inPlayerId)
                          : stepper.makeAwaySubstitution(sug.outPlayerId, sug.inPlayerId);
                        if (ok) {
                          setSnapshot(stepper.getSnapshot());
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 bg-white/10 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-white/20 transition"
                      title={`Reason: ${sug.reason} • Priority ${sug.priority}`}
                    >
                      <span className="text-rose-300 font-mono-num">
                        {sug.outName} ({sug.outFitness}%)
                      </span>
                      <span className="text-slate-400">→</span>
                      <span className="text-emerald-300 font-mono-num">
                        {sug.inName} ({sug.inOvr})
                      </span>
                      <span className="rounded bg-white/10 px-1 text-[9px] text-amber-200">
                        {sug.reason}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {/* FC IQ Smart Tactics & Quick Tactics Live Touchline Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                    Smart:
                  </span>
                  {(['DEFENDING', 'NEUTRAL', 'ATTACKING'] as SmartTacticShift[]).map((shift) => {
                    const active = snapshot.homeSmartShift === shift && userIsHome || snapshot.awaySmartShift === shift && !userIsHome;
                    return (
                      <button
                        key={shift}
                        type="button"
                        onClick={() => {
                          if (userIsHome) stepper.applyHomeSmartTactic(shift);
                          else stepper.applyAwaySmartTactic(shift);
                          setSnapshot(stepper.getSnapshot());
                        }}
                        className={`rounded px-2 py-1 text-[10px] font-bold uppercase transition ${
                          active
                            ? 'bg-white text-slate-950'
                            : 'bg-slate-900 border border-white/10 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {shift === 'DEFENDING' ? 'Def' : shift === 'ATTACKING' ? 'Atk' : 'Neu'}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'OFFSIDE_TRAP', label: 'Offside' },
                      { id: 'TEAM_PRESS', label: 'Team Press' },
                      { id: 'OVERLOAD_SET_PIECES', label: 'Set Pieces' },
                      { id: 'GET_IN_BOX', label: 'Get In Box' },
                    ] as { id: QuickTacticId; label: string }[]
                  ).map((qt) => {
                    const activeList = userIsHome ? snapshot.homeQuickTactics : snapshot.awayQuickTactics;
                    const active = activeList.includes(qt.id);
                    return (
                      <button
                        key={qt.id}
                        type="button"
                        onClick={() => {
                          if (userIsHome) stepper.toggleHomeQuickTactic(qt.id);
                          else stepper.toggleAwayQuickTactic(qt.id);
                          setSnapshot(stepper.getSnapshot());
                        }}
                        className={`rounded border px-2 py-1 text-[10px] font-bold transition ${
                          active
                            ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                            : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {qt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Live Commentary Feed / Pitch & Bench Substitution Panel + Post-Match Ratings */}
        <div className="lg:col-span-5 flex flex-col gap-2.5 min-h-0">
          <div className="flex-1 min-h-0 pb-panel p-3.5 flex flex-col">
            <div className="shrink-0 flex items-center justify-between gap-2 mb-2.5">
              <div className="inline-flex rounded-xl bg-slate-950/75 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setRightPanelTab('feed')}
                  className={`rounded-lg px-3 py-1 transition ${
                    rightPanelTab === 'feed'
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Cronaca Live
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelTab('subs')}
                  className={`rounded-lg px-3 py-1 transition ${
                    rightPanelTab === 'subs'
                      ? 'bg-teal-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Formazione &amp; Cambi ({subsRemaining}/5)
                </button>
              </div>
              {rightPanelTab === 'subs' && !snapshot.finished && (
                <span className="text-[10.5px] font-semibold text-slate-400">
                  {snapshot.userAutoSubs ? 'Auto IA attiva' : 'Autonomia totale'}
                </span>
              )}
            </div>

            <FcViewTransition
              viewKey={rightPanelTab}
              direction={rightPanelTab === 'subs' ? 'slide-right' : 'slide-left'}
              className="flex-1 min-h-0 flex flex-col"
            >
              {rightPanelTab === 'feed' ? (
                <div className="flex-1 min-h-0 space-y-2 overflow-y-auto pr-1">
                  <AnimatePresence initial={false}>
                    {[...snapshot.events].reverse().map((ev, idx) => (
                      <motion.div
                        key={`${ev.minute}-${ev.type}-${ev.text.slice(0, 18)}-${snapshot.events.length - idx}`}
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className={`rounded-lg p-2.5 text-xs ${
                          ev.type === 'goal'
                            ? 'bg-white/12 text-white font-semibold'
                            : ev.type === 'halftime'
                              ? 'bg-teal-500/15 text-teal-100 font-semibold'
                              : ev.type === 'tactical_urgency'
                                ? 'bg-amber-500/12 text-amber-200'
                                : ev.type === 'red_card' || ev.type === 'injury'
                                  ? 'bg-rose-500/15 text-rose-200'
                                  : 'bg-slate-900/60 text-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num font-bold text-white">
                            {ev.type === 'halftime' ? 'HT' : `${ev.minute}'`}
                          </span>
                          {ev.playStyleTriggered && (
                            <span className="inline-flex items-center gap-1 rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                              <Zap className="h-3 w-3" />
                              {ev.playStyleTriggered}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5">{ev.text}</p>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              ) : (
                <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                  {/* Selected Swap Preview & Confirm Bar */}
                  <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/75 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-rose-300 font-semibold truncate">
                        {selectedOutPlayer ? `OUT: ${selectedOutPlayer.pos} ${selectedOutPlayer.name}` : '1. Seleziona chi esce'}
                      </span>
                      <span className="text-slate-500">→</span>
                      <span className="text-emerald-300 font-semibold truncate">
                        {selectedInPlayer ? `IN: ${selectedInPlayer.pos} ${selectedInPlayer.name}` : '2. Seleziona chi entra'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(subOutId || subInId) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSubOutId('');
                            setSubInId('');
                          }}
                          className="rounded-lg bg-white/5 px-2 py-1 text-[10.5px] font-semibold text-slate-300 hover:bg-white/10"
                        >
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!subOutId || !subInId || subsRemaining === 0 || snapshot.finished}
                        onClick={() => handleMakeSub()}
                        className="rounded-lg bg-white px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-[#d8ff66] disabled:opacity-40 transition"
                      >
                        Conferma Cambio
                      </button>
                    </div>
                  </div>

                  {/* Two Scrollable Lists: Pitch (11) & Bench (up to 12) */}
                  <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="min-h-0 flex flex-col rounded-xl bg-slate-950/45 p-2">
                      <div className="shrink-0 text-[10.5px] font-bold uppercase tracking-wider text-slate-400 px-1 pb-1.5">
                        In Campo ({activeLineup.length})
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
                        {activeLineup.map((p) => {
                          const isSelected = subOutId === p.playerId;
                          const fitColor =
                            p.fitness >= 72
                              ? 'bg-emerald-400'
                              : p.fitness >= 55
                                ? 'bg-amber-400'
                                : 'bg-rose-400';
                          return (
                            <button
                              key={p.playerId}
                              type="button"
                              disabled={p.redCarded || snapshot.finished}
                              onClick={() => setSubOutId(isSelected ? '' : p.playerId)}
                              className={`w-full text-left rounded-lg px-2 py-1.5 text-xs transition flex items-center justify-between gap-2 ${
                                isSelected
                                  ? 'bg-rose-500/20 text-white ring-1 ring-rose-400/70'
                                  : p.redCarded
                                    ? 'opacity-40 bg-slate-900/40 text-slate-500'
                                    : 'bg-slate-900/60 text-slate-200 hover:bg-slate-800/80'
                              }`}
                            >
                              <div className="min-w-0 flex items-center gap-1.5">
                                <span className="rounded bg-white/10 px-1 py-0.5 font-mono-num text-[9.5px] font-bold text-slate-300">
                                  {p.pos}
                                </span>
                                <span className="truncate font-semibold">{p.name}</span>
                                {p.injured && <span className="text-[10px] text-rose-400 font-bold">INJ</span>}
                                {p.yellowCards > 0 && !p.redCarded && (
                                  <span className="inline-block h-2.5 w-1.5 rounded-[1px] bg-amber-400" title="Ammonito" />
                                )}
                              </div>
                              <div className="shrink-0 flex items-center gap-1.5">
                                <div className="w-10 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                  <div className={`h-full ${fitColor}`} style={{ width: `${p.fitness}%` }} />
                                </div>
                                <span className="font-mono-num text-[10px] font-bold w-7 text-right">
                                  {p.fitness}%
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="min-h-0 flex flex-col rounded-xl bg-slate-950/45 p-2">
                      <div className="shrink-0 text-[10.5px] font-bold uppercase tracking-wider text-slate-400 px-1 pb-1.5">
                        Panchina ({activeBench.length})
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
                        {activeBench.map((b) => {
                          const isSelected = subInId === b.id;
                          const isNaturalFit =
                            selectedOutPlayer &&
                            (b.pos === selectedOutPlayer.pos ||
                              b.secondaryPositions?.includes(selectedOutPlayer.pos));
                          return (
                            <button
                              key={b.id}
                              type="button"
                              disabled={snapshot.finished}
                              onClick={() => setSubInId(isSelected ? '' : b.id)}
                              onDoubleClick={() => {
                                if (subOutId && subsRemaining > 0 && !snapshot.finished) {
                                  handleMakeSub(subOutId, b.id);
                                }
                              }}
                              title={subOutId ? 'Click per selezionare, doppio click per sostituire subito' : undefined}
                              className={`w-full text-left rounded-lg px-2 py-1.5 text-xs transition flex items-center justify-between gap-2 ${
                                isSelected
                                  ? 'bg-emerald-500/20 text-white ring-1 ring-emerald-400/70'
                                  : 'bg-slate-900/60 text-slate-200 hover:bg-slate-800/80'
                              }`}
                            >
                              <div className="min-w-0 flex items-center gap-1.5">
                                <span className="rounded bg-white/10 px-1 py-0.5 font-mono-num text-[9.5px] font-bold text-cyan-300">
                                  {b.pos}
                                </span>
                                <span className="truncate font-semibold">{b.name}</span>
                                {isNaturalFit && (
                                  <span className="rounded bg-emerald-500/20 px-1 py-0 text-[9px] font-bold text-emerald-300">
                                    Naturale
                                  </span>
                                )}
                              </div>
                              <div className="shrink-0 flex items-center gap-2 font-mono-num text-[10.5px]">
                                <span className="font-bold text-white">{b.ovr}</span>
                                <span className="text-slate-400">{b.fitness}%</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </FcViewTransition>
          </div>

          {summary && (
            <div className="shrink-0 pb-panel p-3.5">
              <h3 className="font-display text-base font-bold uppercase text-white mb-1.5">
                {userClub.shortName} Player Ratings
              </h3>
              <div className="space-y-1 max-h-[160px] overflow-y-auto pr-1 text-xs">
                {summary.performances
                  .filter((p) => p.clubId === userClub.id)
                  .sort((a, b) => b.rating - a.rating)
                  .map((perf) => {
                    const pl = state.players[perf.playerId];
                    return (
                      <div
                        key={perf.playerId}
                        className="flex items-center justify-between rounded-lg bg-slate-900/70 px-3 py-1.5"
                      >
                        <span className="text-white font-medium">
                          {pl?.firstName[0]}. {pl?.lastName}{' '}
                          <span className="text-slate-400">({perf.minutesPlayed}&apos;)</span>
                          {perf.goals > 0 && <span className="ml-1.5 text-white">⚽×{perf.goals}</span>}
                          {perf.assists > 0 && <span className="ml-1 text-cyan-300">🅰×{perf.assists}</span>}
                        </span>
                        <span
                          className={`font-mono-num rounded px-2 py-0.5 font-bold ${
                            perf.rating >= 8.0
                              ? 'bg-white/20 text-white'
                              : perf.rating >= 7.0
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          {perf.rating.toFixed(1)}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
