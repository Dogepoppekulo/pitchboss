import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'motion/react';
import {
  acceptJobOffer,
  advanceToNextSeason,
  arrangePreSeasonFriendly,
  completeUserMatch,
  createUserGentlemanAgreement,
  createUserReserveTeam,
  demoteFirstTeamPlayerToReserve,
  exerciseLoanBuyOption,
  expandCoachingSlots,
  fireYouthScout,
  hireCoach,
  hireYouthScout,
  injectUserClubEquity,
  joinPreSeasonTournament,
  loanOutUserPlayer,
  markInboxRead,
  negotiateIncomingOffer,
  playYouthRushTournament,
  promoteReservePlayerToFirstTeam,
  promoteYouthProspect,
  recallLoanedPlayer,
  releaseCoach,
  releaseYouthProspect,
  renameUserTacticalScheme,
  respondToIncomingOffer,
  saveUserTacticalScheme,
  scheduleFriendlyMatch,
  selectUserTacticalScheme,
  setDepartmentHeadCoach,
  setUserTicketPrice,
  signSponsorContract,
  startPlayerTechnicalStarTraining,
  submitUserLoanOffer,
  submitUserTransferBid,
  submitUserUefaRegistration,
  togglePlayerU21Reserve,
  toggleShortlist,
  updateClubTrainingConfig,
  updatePlayerDevelopmentPlan,
  updatePlayerTrainingFocus,
  updateUserTactics,
  updateYouthScoutAssignment,
  upgradeUserFacility,
} from './career-engine/career-service';
import { createInitialCoachingStaff, generateWeeklyCoachMarket, syncDerivedCoachVision } from './core-domain/coaching-staff';
import { createRng } from './match-engine/prng';
import { linkExistingReserveClubs } from './core-domain/b-teams';
import { formatCalendarDate } from './core-domain/calendar';
import type { AdvanceMode } from './core-domain/calendar-sim';
import { CareerState, DataPack, Player } from './core-domain/types';
import { applyDataPackToCareerState } from './data-loader/datapack-loader';
import {
  clearSavedCareer,
  loadCareerFromStorage,
  saveCareerToStorage,
} from './data-loader/persistence';
import { ToastBanner } from './ui/components/motion';
import { PlayerDetailModal } from './ui/components/PlayerDetailModal';
import { ScreenErrorBoundary } from './ui/components/ScreenErrorBoundary';
import { advanceCareerCalendarAsync, disposeCareerWorker } from './ui/utils/career-worker-client';
import { isSfxMuted, playAlertPing, playUiTick, toggleSfxMuted } from './ui/utils/sound-engine';
import type { OfficeSection } from './ui/screens/OfficeScreen';

const StartScreen = lazy(() => import('./ui/screens/StartScreen').then((m) => ({ default: m.StartScreen })));
const DashboardScreen = lazy(() => import('./ui/screens/DashboardScreen').then((m) => ({ default: m.DashboardScreen })));
const SquadTacticsScreen = lazy(() => import('./ui/screens/SquadTacticsScreen').then((m) => ({ default: m.SquadTacticsScreen })));
const TransferHubScreen = lazy(() => import('./ui/screens/TransferHubScreen').then((m) => ({ default: m.TransferHubScreen })));
const AcademyScreen = lazy(() => import('./ui/screens/AcademyScreen').then((m) => ({ default: m.AcademyScreen })));
const OfficeScreen = lazy(() => import('./ui/screens/OfficeScreen').then((m) => ({ default: m.OfficeScreen })));
const NotificationsScreen = lazy(() => import('./ui/screens/NotificationsScreen').then((m) => ({ default: m.NotificationsScreen })));
const CustomiseScreen = lazy(() => import('./ui/screens/CustomiseScreen').then((m) => ({ default: m.CustomiseScreen })));
const MatchdayScreen = lazy(() => import('./ui/screens/MatchdayScreen').then((m) => ({ default: m.MatchdayScreen })));

type NavTab =
  | 'dashboard'
  | 'inbox'
  | 'squad'
  | 'transfers'
  | 'academy'
  | 'office'
  | 'customise'
  | 'matchday';

export function App() {
  const [career, setCareer] = useState<CareerState | null>(null);
  const careerRef = useRef<CareerState | null>(null);
  const [hasSavedCareer, setHasSavedCareer] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [officeSection, setOfficeSection] = useState<OfficeSection>('menu');
  const [navResetNonce, setNavResetNonce] = useState<number>(0);
  const [inspectedPlayer, setInspectedPlayer] = useState<Player | null>(null);
  const [isAdvancingDays, setIsAdvancingDays] = useState<boolean>(false);
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => isSfxMuted());
  const [toast, setToast] = useState<{ open: boolean; message: string }>({
    open: false,
    message: '',
  });
  const toastTimerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const cursorRafRef = useRef<number | null>(null);

  const handleCanvasPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const x = e.clientX;
    const y = e.clientY;
    if (cursorRafRef.current !== null) return;
    cursorRafRef.current = window.requestAnimationFrame(() => {
      cursorRafRef.current = null;
      const el = canvasRef.current;
      if (!el) return;
      el.style.setProperty('--cursor-x', `${x.toFixed(0)}px`);
      el.style.setProperty('--cursor-y', `${y.toFixed(0)}px`);
      el.setAttribute('data-cursor-active', 'true');
    });
  }, []);

  const handleCanvasPointerLeave = useCallback(() => {
    const el = canvasRef.current;
    if (!el) return;
    el.removeAttribute('data-cursor-active');
  }, []);

  useEffect(() => {
    return () => {
      if (cursorRafRef.current !== null) window.cancelAnimationFrame(cursorRafRef.current);
    };
  }, []);

  useEffect(() => {
    careerRef.current = career;
  }, [career]);

  const showToast = useCallback((message: string) => {
    setToast({ open: true, message });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, open: false }));
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      disposeCareerWorker();
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadCareerFromStorage().then((saved) => {
      if (!active) return;
      if (saved) {
        const patchedClubs = linkExistingReserveClubs(saved.clubs);
        const uClub = patchedClubs[saved.userClubId];
        if (uClub && !uClub.coachingStaff) {
          patchedClubs[saved.userClubId] = {
            ...uClub,
            tactics: syncDerivedCoachVision(uClub.tactics),
            coachingStaff: createInitialCoachingStaff(
              uClub,
              createRng((saved.seed ?? 1001) + 707).nextFloat
            ),
          };
        }
        const uLeague = saved.leagues.find((l) => l.id === uClub?.leagueId);
        setHasSavedCareer(true);
        setCareer({
          ...saved,
          clubs: patchedClubs,
          sentOffers: saved.sentOffers ?? [],
          coachMarket:
            saved.coachMarket ??
            generateWeeklyCoachMarket(
              uClub?.prestige ?? 75,
              uLeague?.prestige ?? 75,
              saved.currentDate,
              createRng((saved.seed ?? 1001) + 808).nextFloat
            ),
          coachMarketWeek: saved.coachMarketWeek ?? saved.currentDate,
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (career) {
      setHasSavedCareer(true);
      void saveCareerToStorage(career);
    }
  }, [career]);

  useEffect(() => {
    if (!isAdvancingDays) return;
    let cancelled = false;
    let timerId: number | null = null;

    const runStep = async () => {
      if (cancelled) return;
      const current = careerRef.current;
      if (!current) {
        setIsAdvancingDays(false);
        return;
      }
      const res = await advanceCareerCalendarAsync(current, '1_DAY');
      if (cancelled) return;
      careerRef.current = res.state;
      setCareer(res.state);
      if (res.stopReason !== null) {
        setIsAdvancingDays(false);
        playAlertPing();
        showToast(
          res.stopEvent
            ? `${res.stopEvent.title}: ${res.stopEvent.summary}`
            : 'Calendar paused'
        );
        return;
      }
      timerId = window.setTimeout(() => {
        void runStep();
      }, 130);
    };

    timerId = window.setTimeout(() => {
      void runStep();
    }, 130);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [isAdvancingDays, showToast]);

  const handleAdvanceDeadlineHours = useCallback(
    (mode: Extract<AdvanceMode, 'DEADLINE_HOUR' | 'DEADLINE_2H'>) => {
      const current = careerRef.current;
      if (!current) return;
      setIsAdvancingDays(false);
      void advanceCareerCalendarAsync(current, mode).then((res) => {
        careerRef.current = res.state;
        setCareer(res.state);
        if (res.stopReason !== null) {
          playAlertPing();
          showToast(
            res.stopEvent
              ? `${res.stopEvent.title}: ${res.stopEvent.summary}`
              : 'Deadline Day event'
          );
        }
      });
    },
    [showToast]
  );

  const handleToggleAdvanceDays = useCallback(() => {
    if (isAdvancingDays) {
      setIsAdvancingDays(false);
      showToast('Calendar paused manually');
      return;
    }
    const current = careerRef.current;
    if (!current) return;
    void advanceCareerCalendarAsync(current, '1_DAY').then((immediate) => {
      careerRef.current = immediate.state;
      setCareer(immediate.state);
      if (immediate.stopReason !== null) {
        playAlertPing();
        showToast(
          immediate.stopEvent
            ? `${immediate.stopEvent.title}: ${immediate.stopEvent.summary}`
            : 'Calendar event'
        );
      } else {
        setIsAdvancingDays(true);
      }
    });
  }, [isAdvancingDays, showToast]);

  const userClub = career?.clubs[career.userClubId];

  if (!career || !userClub) {
    return (
      <MotionConfig reducedMotion="user">
        <Suspense
          fallback={
            <div className="min-h-dvh flex items-center justify-center bg-[#070a0f] text-xs font-bold uppercase tracking-wider text-slate-400">
              Caricamento database club...
            </div>
          }
        >
          <StartScreen
            hasSavedCareer={hasSavedCareer}
            onResumeCareer={() => {
              void loadCareerFromStorage().then((saved) => {
                if (saved) {
                  const patchedClubs = linkExistingReserveClubs(saved.clubs);
                  setCareer({
                    ...saved,
                    clubs: patchedClubs,
                    sentOffers: saved.sentOffers ?? [],
                  });
                  showToast(`Resumed ${patchedClubs[saved.userClubId]?.name ?? 'saved'} career`);
                }
              });
            }}
            onStartCareer={(clubId, managerName, managerNationality, managerAge, dataPack, databaseSeason) => {
              const seed = Date.now();
              void Promise.all([
                import('./career-engine/career-bootstrap'),
                import('./data-loader/world-loader-async').then((m) =>
                  m.loadRealWorldAsync(seed, databaseSeason)
                ),
              ]).then(([{ createNewCareerFromWorld }, world]) => {
                const next = createNewCareerFromWorld(
                  world,
                  clubId,
                  managerName,
                  seed,
                  dataPack,
                  managerNationality,
                  managerAge,
                  databaseSeason
                );
                setCareer(next);
                setActiveTab('dashboard');
                showToast(`Appointed at ${next.clubs[clubId]?.name ?? 'Club'}`);
              });
            }}
          />
        </Suspense>
        <ToastBanner
          open={toast.open}
          message={toast.message}
          onDismiss={() => setToast((prev) => ({ ...prev, open: false }))}
        />
      </MotionConfig>
    );
  }

  const unreadCount = career.inbox.filter((m) => !m.read).length;

  const navItems: { id: NavTab; label: string; hasDot?: boolean }[] = [
    { id: 'dashboard', label: 'Central' },
    { id: 'inbox', label: 'Notifications', hasDot: unreadCount > 0 },
    { id: 'squad', label: 'Squad' },
    { id: 'transfers', label: 'Transfers' },
    { id: 'academy', label: 'Academy' },
    { id: 'office', label: 'Office' },
    { id: 'customise', label: 'Customise' },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={canvasRef}
        onPointerMove={handleCanvasPointerMove}
        onPointerLeave={handleCanvasPointerLeave}
        className="pb-club-canvas min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col"
      >
        {/* Centered Floating Glowing Menu Labels (No Top Bar Chrome) */}
        <nav
          aria-label="Primary Navigation"
          className="relative z-20 shrink-0 pt-5 pb-1.5 px-6 flex items-center justify-center"
        >
          <LayoutGroup id="fc-top-nav">
            <div className="flex items-center justify-center gap-4 lg:gap-7 overflow-x-auto py-1 scrollbar-none">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setIsAdvancingDays(false);
                      playUiTick();
                      if (item.id === 'office') {
                        setOfficeSection('menu');
                      }
                      setActiveTab(item.id);
                      setNavResetNonce((n) => n + 1);
                    }}
                    className={`relative shrink-0 inline-flex items-center gap-1.5 px-1.5 py-1 text-xs sm:text-sm tracking-tight transition whitespace-nowrap ${
                      active
                        ? 'text-white font-bold drop-shadow-[0_0_12px_rgba(45,212,191,0.95)]'
                        : 'text-slate-400 font-semibold hover:text-white'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.hasDot && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.9)]"
                        aria-hidden="true"
                      />
                    )}
                    {active && (
                      <motion.span
                        layoutId="fc-top-nav-underline"
                        transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.75 }}
                        className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-teal-300 shadow-[0_0_10px_rgba(45,212,191,0.95)]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </LayoutGroup>

          <button
            type="button"
            aria-label={sfxMuted ? 'Unmute SFX' : 'Mute SFX'}
            onClick={() => setSfxMuted(toggleSfxMuted())}
            className="hidden sm:inline-flex absolute right-6 top-4 h-7 w-7 items-center justify-center text-white/75 hover:text-white transition"
            title={sfxMuted ? 'Unmute Audio SFX' : 'Mute Audio SFX'}
          >
            {sfxMuted ? <VolumeX className="h-4 w-4 text-white" /> : <Volume2 className="h-4 w-4 text-white" />}
          </button>
        </nav>

        {/* Main Content */}
        <main className="relative z-10 flex-1 min-w-0 min-h-0 flex flex-col px-4 py-3 lg:px-6 lg:py-3 max-w-[1680px] w-full mx-auto overflow-y-auto lg:overflow-hidden">
          <ScreenErrorBoundary
            resetKey={activeTab}
            onRecoverDashboard={() => setActiveTab('dashboard')}
          >
            <Suspense
              fallback={
                <div className="flex-1 min-h-0 flex items-center justify-center pb-panel text-xs font-bold uppercase tracking-wider text-slate-400">
                  Caricamento schermata...
                </div>
              }
            >
              <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10, scale: 0.994 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.996 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 min-h-0 flex flex-col"
            >
              {activeTab === 'dashboard' && (
                <DashboardScreen
                  state={career}
                  isAdvancingDays={isAdvancingDays}
                  onToggleAdvanceDays={handleToggleAdvanceDays}
                  onAdvanceDeadlineHours={handleAdvanceDeadlineHours}
                  onGoMatchday={() => {
                    setIsAdvancingDays(false);
                    setActiveTab('matchday');
                  }}
                  onAdvanceSeason={() => {
                    setIsAdvancingDays(false);
                    setCareer((prev) => (prev ? advanceToNextSeason(prev) : prev));
                    showToast(`Started Season ${career.season + 1} (1 July)`);
                  }}
                  onArrangeFriendly={(opponentClubId, date) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = arrangePreSeasonFriendly(career, opponentClubId, date);
                    setCareer(res.state);
                    showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onJoinPreSeasonTournament={(tournamentId) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = joinPreSeasonTournament(career, tournamentId);
                    setCareer(res.state);
                    showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onSubmitUefaRegistration={(listAIds, windowMode) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = submitUserUefaRegistration(career, listAIds, windowMode);
                    setCareer(res.state);
                    showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onNavigate={(t) => {
                    setIsAdvancingDays(false);
                    if (t === 'competitions') {
                      setOfficeSection('standings');
                      setActiveTab('office');
                    } else if (t === 'calendar') {
                      setOfficeSection('calendar');
                      setActiveTab('office');
                    } else if (t === 'finances') {
                      setOfficeSection('finances');
                      setActiveTab('office');
                    } else {
                      setActiveTab(t);
                    }
                    setNavResetNonce((n) => n + 1);
                  }}
                />
              )}

              {activeTab === 'squad' && (
                <SquadTacticsScreen
                  key={`squad-${navResetNonce}`}
                  state={career}
                  onUpdateTactics={(tactics) =>
                    setCareer((prev) => (prev ? updateUserTactics(prev, tactics) : prev))
                  }
                  onSelectScheme={(schemeId) =>
                    setCareer((prev) => (prev ? selectUserTacticalScheme(prev, schemeId) : prev))
                  }
                  onSaveScheme={(schemeId, tactics) =>
                    setCareer((prev) =>
                      prev ? saveUserTacticalScheme(prev, schemeId, tactics) : prev
                    )
                  }
                  onRenameScheme={(schemeId, name) =>
                    setCareer((prev) =>
                      prev ? renameUserTacticalScheme(prev, schemeId, name) : prev
                    )
                  }
                  onCreateReserveTeam={() => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = createUserReserveTeam(career);
                    setCareer(res.state);
                    showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onPromoteReservePlayer={(playerId) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = promoteReservePlayerToFirstTeam(career, playerId);
                    setCareer(res.state);
                    showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onDemoteToReserve={(playerId) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = demoteFirstTeamPlayerToReserve(career, playerId);
                    setCareer(res.state);
                    showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onUpdateTrainingConfig={(patch) =>
                    setCareer((prev) => (prev ? updateClubTrainingConfig(prev, patch) : prev))
                  }
                  onUpdatePlayerTrainingFocus={(playerId, patch) =>
                    setCareer((prev) =>
                      prev ? updatePlayerTrainingFocus(prev, playerId, patch) : prev
                    )
                  }
                  onToggleU21Reserve={(playerId) =>
                    setCareer((prev) => (prev ? togglePlayerU21Reserve(prev, playerId) : prev))
                  }
                  onHireCoach={(coachId) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = hireCoach(career, coachId);
                    setCareer(res.state);
                    return { ok: res.ok, message: res.message };
                  }}
                  onReleaseCoach={(coachId) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = releaseCoach(career, coachId);
                    setCareer(res.state);
                    return { ok: res.ok, message: res.message };
                  }}
                  onSetDepartmentHeadCoach={(coachId) =>
                    setCareer((prev) => (prev ? setDepartmentHeadCoach(prev, coachId) : prev))
                  }
                  onExpandCoachingSlots={() => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = expandCoachingSlots(career);
                    setCareer(res.state);
                    return { ok: res.ok, message: res.message };
                  }}
                  onUpdateDevelopmentPlan={(playerId, planId) =>
                    setCareer((prev) =>
                      prev ? updatePlayerDevelopmentPlan(prev, playerId, planId) : prev
                    )
                  }
                  onStartTechnicalStarTraining={(playerId, target) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = startPlayerTechnicalStarTraining(career, playerId, target);
                    setCareer(res.state);
                    return { ok: res.ok, message: res.message };
                  }}
                  onInspectPlayer={setInspectedPlayer}
                  onNotify={showToast}
                  onSubmitUefaRegistration={(listAIds, windowMode) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = submitUserUefaRegistration(career, listAIds, windowMode);
                    setCareer(res.state);
                    showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                />
              )}

              {activeTab === 'matchday' && (
                <MatchdayScreen
                  state={career}
                  onSelectScheme={(schemeId) =>
                    setCareer((prev) => (prev ? selectUserTacticalScheme(prev, schemeId) : prev))
                  }
                  onCompleteMatch={(fixtureId, summary) => {
                    setIsAdvancingDays(false);
                    setCareer((prev) => (prev ? completeUserMatch(prev, fixtureId, summary) : prev));
                    setActiveTab('dashboard');
                    showToast(`Match completed (${formatCalendarDate(career.currentDate)})`);
                  }}
                  onBackToHub={() => setActiveTab('dashboard')}
                />
              )}

              {activeTab === 'transfers' && (
                <TransferHubScreen
                  key={`transfers-${navResetNonce}`}
                  state={career}
                  initialView="menu"
                  onInspectPlayer={setInspectedPlayer}
                  onToggleShortlist={(pid) =>
                    setCareer((prev) => (prev ? toggleShortlist(prev, pid) : prev))
                  }
                  onSubmitTransferBid={(playerId, fee, sellOnPct, terms, targetSquad) => {
                    if (!career) {
                      return { status: 'Rejected' as const, message: 'No active career.' };
                    }
                    const res = submitUserTransferBid(
                      career,
                      playerId,
                      fee,
                      sellOnPct,
                      terms,
                      targetSquad
                    );
                    setCareer(res.state);
                    return res;
                  }}
                  onSubmitLoanOffer={(playerId, minMinutesPct, wageSplitPct, loanClause, targetSquad) => {
                    if (!career) return { accepted: false, message: 'No active career.' };
                    const res = submitUserLoanOffer(
                      career,
                      playerId,
                      minMinutesPct,
                      wageSplitPct,
                      loanClause,
                      targetSquad
                    );
                    setCareer(res.state);
                    return res;
                  }}
                  onLoanOutPlayer={(playerId, destClubId, minMinutesPct, loanClause) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = loanOutUserPlayer(
                      career,
                      playerId,
                      destClubId,
                      minMinutesPct,
                      loanClause
                    );
                    setCareer(res.state);
                    if (res.ok) showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onRecallLoan={(playerId) => {
                    if (!career) return;
                    const res = recallLoanedPlayer(career, playerId);
                    setCareer(res.state);
                    showToast(res.message);
                  }}
                  onExerciseLoanOption={(playerId) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = exerciseLoanBuyOption(career, playerId);
                    setCareer(res.state);
                    if (res.ok) showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onRespondIncoming={(offerId, accept) => {
                    setCareer((prev) => (prev ? respondToIncomingOffer(prev, offerId, accept) : prev));
                    showToast(accept ? 'Incoming offer accepted' : 'Incoming offer declined');
                  }}
                  onNegotiateIncoming={(offerId, counterFee, counterSellOnPct, counterLoanBack) => {
                    if (!career) {
                      return { status: 'WalkedAway' as const, message: 'No active career.' };
                    }
                    const res = negotiateIncomingOffer(
                      career,
                      offerId,
                      counterFee,
                      counterSellOnPct,
                      counterLoanBack
                    );
                    setCareer(res.state);
                    if (res.status === 'Accepted') showToast(res.message);
                    return { status: res.status, message: res.message, offer: res.offer };
                  }}
                  onUpdateScout={(scoutId, patch) =>
                    setCareer((prev) => (prev ? updateYouthScoutAssignment(prev, scoutId, patch) : prev))
                  }
                />
              )}

              {activeTab === 'academy' && (
                <AcademyScreen
                  key={`academy-${navResetNonce}`}
                  state={career}
                  initialSection="menu"
                  onInspectPlayer={setInspectedPlayer}
                  onUpdateScout={(scoutId, patch) =>
                    setCareer((prev) => (prev ? updateYouthScoutAssignment(prev, scoutId, patch) : prev))
                  }
                  onHireScout={(candId) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = hireYouthScout(career, candId);
                    setCareer(res.state);
                    if (res.ok) showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onFireScout={(scoutId) => {
                    setCareer((prev) => (prev ? fireYouthScout(prev, scoutId) : prev));
                    showToast('Youth scout released');
                  }}
                  onPlayRushTournament={() => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = playYouthRushTournament(career);
                    setCareer(res.state);
                    if (res.ok) showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onPromoteProspect={(prospectId) => {
                    setCareer((prev) => (prev ? promoteYouthProspect(prev, prospectId) : prev));
                    showToast('Youth prospect updated');
                  }}
                  onReleaseProspect={(prospectId) => {
                    setCareer((prev) => (prev ? releaseYouthProspect(prev, prospectId) : prev));
                    showToast('Prospect released from academy');
                  }}
                  onUpdateDevelopmentPlan={(playerId, planId) =>
                    setCareer((prev) =>
                      prev ? updatePlayerDevelopmentPlan(prev, playerId, planId) : prev
                    )
                  }
                />
              )}

              {activeTab === 'office' && (
                <OfficeScreen
                  key={`office-${navResetNonce}-${officeSection}`}
                  state={career}
                  initialSection={officeSection}
                  onInspectPlayer={setInspectedPlayer}
                  onScheduleFriendly={(opponentClubId, targetDate, squadType) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = scheduleFriendlyMatch(career, opponentClubId, targetDate, squadType);
                    setCareer(res.state);
                    showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onGoMatchday={() => {
                    setIsAdvancingDays(false);
                    setActiveTab('matchday');
                  }}
                  onSetTicketPrice={(price) =>
                    setCareer((prev) => (prev ? setUserTicketPrice(prev, price) : prev))
                  }
                  onUpgradeFacility={(key) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = upgradeUserFacility(career, key);
                    setCareer(res.state);
                    if (res.ok) showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onSignSponsor={(contract) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = signSponsorContract(career, contract);
                    setCareer(res.state);
                    if (res.ok) showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onCreateAgreement={(input) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = createUserGentlemanAgreement(career, input);
                    setCareer(res.state);
                    if (res.ok) showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onInjectEquity={(amountEur) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = injectUserClubEquity(career, amountEur);
                    setCareer(res.state);
                    if (res.ok) showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                  onSubmitUefaRegistration={(listAIds, windowMode) => {
                    if (!career) return { ok: false, message: 'No active career.' };
                    const res = submitUserUefaRegistration(career, listAIds, windowMode);
                    setCareer(res.state);
                    showToast(res.message);
                    return { ok: res.ok, message: res.message };
                  }}
                />
              )}

              {activeTab === 'inbox' && (
                <NotificationsScreen
                  key={`inbox-${navResetNonce}`}
                  state={career}
                  initialSection="menu"
                  onAcceptJobOffer={(jobId) => {
                    setCareer((prev) => (prev ? acceptJobOffer(prev, jobId) : prev));
                    setActiveTab('dashboard');
                    showToast('Signed with your new club');
                  }}
                  onMarkRead={(msgId) =>
                    setCareer((prev) => (prev ? markInboxRead(prev, msgId) : prev))
                  }
                  onNavigateAction={(target) => {
                    setIsAdvancingDays(false);
                    if (target === 'notifications') {
                      setActiveTab('inbox');
                    } else if (target === 'office') {
                      setOfficeSection('menu');
                      setActiveTab('office');
                    } else {
                      setActiveTab(target);
                    }
                    setNavResetNonce((n) => n + 1);
                  }}
                />
              )}

              {activeTab === 'customise' && (
                <CustomiseScreen
                  key={`customise-${navResetNonce}`}
                  state={career}
                  initialSection="menu"
                  onApplyDataPack={(pack: DataPack) => {
                    if (!career) return 'No active career.';
                    const res = applyDataPackToCareerState(career, pack);
                    setCareer(res.state);
                    const msg = `Applied "${pack.name}": ${res.summary.leaguesUpdated} leagues, ${res.summary.clubsUpdated} clubs, ${res.summary.playersUpdated} players updated.`;
                    showToast(`Applied Data Pack "${pack.name}"`);
                    return msg;
                  }}
                  onLoadCareerState={(nextState, label) => {
                    const patchedClubs = linkExistingReserveClubs(nextState.clubs);
                    setCareer({
                      ...nextState,
                      clubs: patchedClubs,
                      sentOffers: nextState.sentOffers ?? [],
                    });
                    setActiveTab('dashboard');
                    showToast(label ?? 'Carriera caricata');
                  }}
                  onResetCareer={() => {
                    void clearSavedCareer();
                    setHasSavedCareer(false);
                    setCareer(null);
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
            </Suspense>
          </ScreenErrorBoundary>
        </main>

        <PlayerDetailModal
          player={inspectedPlayer ? career.players[inspectedPlayer.id] ?? inspectedPlayer : null}
          club={inspectedPlayer ? career.clubs[inspectedPlayer.clubId] : undefined}
          onClose={() => setInspectedPlayer(null)}
        />
        <ToastBanner
          open={toast.open}
          message={toast.message}
          onDismiss={() => setToast((prev) => ({ ...prev, open: false }))}
        />
      </div>
    </MotionConfig>
  );
}

export default App;
