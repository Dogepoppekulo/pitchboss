import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Crosshair,
  Edit3,
  HeartPulse,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Wand2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { canCreateReserveTeam, RESERVE_TEAM_CREATION_COST } from '../../core-domain/b-teams';
import { addDays } from '../../core-domain/calendar';
import {
  CONCRETE_TACTICAL_VISIONS,
  TACTICAL_VISIONS_META,
  applyTacticalVisionPreset,
  computeCoachTacticalEffects,
  computeDepartmentHeadCoachEstimate,
  defensiveApproachToLineHeight,
  deriveCoachMatchVision,
  getBoardStaffExpansionInfo,
  inferBuildUpStyle,
  inferDefensiveApproach,
  inferLineHeight,
  lineHeightToDefensiveApproach,
  syncDerivedCoachVision,
} from '../../core-domain/coaching-staff';
import {
  getDatapackFatigueSummary,
  getDatapackRoleFamiliarityMeta,
  getDatapackStarRating,
  getRoleWorkloadSummary,
} from '../../core-domain/datapack-ui-bridge';
import {
  getDevelopmentPlanForPlayer,
  getDevelopmentPlansForPosition,
  TECHNICAL_STAR_UPGRADE_CONFIG,
} from '../../core-domain/development-plans';
import { computeDynamicOvrBreakdown } from '../../core-domain/growth';
import { ensureClubSchemes } from '../../core-domain/schemes';
import { validateClubSquadRegistration } from '../../core-domain/squad-rules';
import {
  FORMATION_PRESETS,
  FormationBackGroup,
  ROLE_OPTIONS_BY_GROUP,
  autoPickBestLineup,
  derivePositionLabelFromCoords,
  evaluateTeamStrengths,
  findFormationPreset,
  getRecommendedEffortForSlot,
  getRecommendedRoleForPlayer,
} from '../../core-domain/tactics';
import {
  createDefaultClubTrainingConfig,
  createInitialPlayerTrainingFocus,
  createInitialPlayerWorkload,
  resolveCollectiveSchedule,
} from '../../core-domain/training-workload';
import {
  AcwrZone,
  AutoIntensityMatrix,
  AutoIntensityTier,
  BuildUpStyle,
  CareerState,
  ClubTrainingConfig,
  CoachDepartment,
  CollectiveScheduleMode,
  CompetitionPriority,
  DefensiveApproach,
  DefensiveLineHeight,
  Mentality,
  Player,
  PlayerEffort,
  PlayerRole,
  PlayerTrainingFocus,
  Position,
  PressingStyle,
  RoleFocus,
  TacticalSlot,
  TacticalVision,
  TeamTactics,
  TempoStyle,
  WidthStyle,
  getPositionGroup,
} from '../../core-domain/types';
import { ClubCrest } from '../components/ClubCrest';
import { FcHubCardItem, FcHubMenuCarousel } from '../components/FcHubMenuCarousel';
import { FcPlayerInspectorPanel } from '../components/FcPlayerInspectorPanel';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { UefaRegistrationModal } from '../components/UefaRegistrationModal';
import type { UefaRegistrationWindow } from '../../core-domain/ffp-agreements';
import { AnimatedNumber } from '../components/motion';
import { formatMoney, getPositionBadgeClasses } from '../utils/format';

type SquadSubTab =
  | 'hub'
  | 'squad'
  | 'tactics'
  | 'assignments'
  | 'team-hub'
  | 'training-plans'
  | 'development-plans'
  | 'staff'
  | 'reserve';
type PitchPhaseView = 'without-ball' | 'with-ball';
type BenchTrayMode = 'subs' | 'out';

interface SquadTacticsScreenProps {
  state: CareerState;
  onUpdateTactics: (tactics: TeamTactics) => void;
  onSelectScheme?: (schemeId: string) => void;
  onSaveScheme?: (schemeId: string, tactics?: TeamTactics) => void;
  onRenameScheme?: (schemeId: string, name: string) => void;
  onCreateReserveTeam?: () => { ok: boolean; message: string };
  onPromoteReservePlayer?: (playerId: string) => { ok: boolean; message: string };
  onDemoteToReserve?: (playerId: string) => { ok: boolean; message: string };
  onUpdateTrainingConfig?: (patch: Partial<ClubTrainingConfig>) => void;
  onUpdatePlayerTrainingFocus?: (playerId: string, patch: Partial<PlayerTrainingFocus>) => void;
  onToggleU21Reserve?: (playerId: string) => void;
  onHireCoach?: (coachId: string) => { ok: boolean; message: string };
  onReleaseCoach?: (coachId: string) => { ok: boolean; message: string };
  onSetDepartmentHeadCoach?: (coachId: string) => void;
  onExpandCoachingSlots?: () => { ok: boolean; message: string };
  onUpdateDevelopmentPlan?: (playerId: string, planId: string) => void;
  onStartTechnicalStarTraining?: (
    playerId: string,
    target: 'WEAK_FOOT' | 'SKILL_MOVES' | null
  ) => { ok: boolean; message: string };
  onInspectPlayer: (player: Player) => void;
  onNotify?: (message: string) => void;
  onSubmitUefaRegistration?: (
    listAPlayerIds: string[],
    window: UefaRegistrationWindow
  ) => { ok: boolean; message: string };
}

const COLLECTIVE_MODES: { id: CollectiveScheduleMode; label: string }[] = [
  { id: 'AUTO', label: 'Auto (Calendar)' },
  { id: 'ZERO_MATCH_WEEK', label: '0-Match Heavy' },
  { id: 'ONE_MATCH_WEEK', label: '1-Match Standard' },
  { id: 'TWO_MATCH_WEEK', label: '2-Match Recovery' },
];

const INTENSITY_TIERS: { id: AutoIntensityTier; label: string }[] = [
  { id: 'NO_PITCH_GYM', label: 'No Pitch/Gym' },
  { id: 'RECOVERY', label: 'Recovery (0.5x)' },
  { id: 'HALF', label: 'Half (0.7x)' },
  { id: 'NORMAL', label: 'Normal (1.0x)' },
  { id: 'DOUBLE', label: 'Double (1.45x)' },
];

const TRAINABLE_POSITIONS: Position[] = [
  'CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST',
];

function getAcwrBadgeClasses(zone: AcwrZone): string {
  switch (zone) {
    case 'SWEET_SPOT':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    case 'CAUTION':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    case 'DANGER_ZONE':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    case 'UNDERTRAINING':
      return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
  }
}

function getAcwrLabel(zone: AcwrZone): string {
  switch (zone) {
    case 'SWEET_SPOT':
      return 'Sweet Spot';
    case 'CAUTION':
      return 'Caution';
    case 'DANGER_ZONE':
      return 'Danger';
    case 'UNDERTRAINING':
      return 'Under';
  }
}

const EFFORT_META: Record<
  PlayerEffort,
  { short: string; label: string; arrow: string; pillCls: string; cornerCls: string }
> = {
  Defensive: {
    short: 'D',
    label: 'Defensive',
    arrow: '▼',
    pillCls: 'border-sky-400/60 bg-sky-500/20 text-sky-300',
    cornerCls: 'text-sky-400',
  },
  Balanced: {
    short: 'B',
    label: 'Balanced',
    arrow: '●',
    pillCls: 'border-slate-500/60 bg-slate-700/40 text-slate-200',
    cornerCls: 'text-slate-300',
  },
  Offensive: {
    short: 'O',
    label: 'Offensive',
    arrow: '▲',
    pillCls: 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300',
    cornerCls: 'text-emerald-400',
  },
};

function getFitnessBarColor(fitness: number): string {
  if (fitness >= 80) return 'bg-[#22e564]';
  if (fitness >= 60) return 'bg-amber-400';
  return 'bg-rose-500';
}

const PITCH_W = 1000;
const PITCH_H = 620;

function projectPitchPoint(u: number, v: number): { sx: number; sy: number } {
  const clampedV = Math.max(0, Math.min(1, v));
  const clampedU = Math.max(0, Math.min(1, u));
  const t = Math.pow(clampedV, 1.12);
  const sy = 16 + 576 * t;
  const halfW = 355 + 125 * t;
  const sx = 500 + (clampedU - 0.5) * 2 * halfW;
  return { sx, sy };
}

function projectPolyPoints(coords: [number, number][]): string {
  return coords
    .map(([u, v]) => {
      const { sx, sy } = projectPitchPoint(u, v);
      return `${sx.toFixed(1)},${sy.toFixed(1)}`;
    })
    .join(' ');
}

function buildProjectedArc(
  cu: number,
  cv: number,
  ru: number,
  rv: number,
  startDeg: number,
  endDeg: number,
  steps = 20
): string {
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const rad = ((startDeg + ((endDeg - startDeg) * i) / steps) * Math.PI) / 180;
    const { sx, sy } = projectPitchPoint(cu + ru * Math.cos(rad), cv + rv * Math.sin(rad));
    pts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)},${sy.toFixed(1)}`);
  }
  return pts.join(' ');
}

function slotToPitchPercent(
  slot: TacticalSlot,
  idx: number,
  phaseView: PitchPhaseView
): { leftPct: number; topPct: number } {
  const visualX =
    phaseView === 'with-ball' && idx > 0 ? Math.min(89, slot.x + 4.5) : slot.x;
  const visualY =
    phaseView === 'with-ball' && idx > 0
      ? Math.max(10, Math.min(90, 50 + (slot.y - 50) * 1.04))
      : slot.y;

  const v =
    idx === 0
      ? 0.895
      : Math.max(0.115, Math.min(0.755, 0.76 - (visualX - 18) * 0.0097));
  const u = Math.max(0.11, Math.min(0.89, visualY / 100));
  const { sx, sy } = projectPitchPoint(u, v);

  return {
    leftPct: (sx / PITCH_W) * 100,
    topPct: (sy / PITCH_H) * 100,
  };
}

function unprojectPitchPoint(leftPct: number, topPct: number): { x: number; y: number } {
  const sx = (leftPct / 100) * PITCH_W;
  const sy = (topPct / 100) * PITCH_H;
  const rawT = Math.max(0.02, Math.min(0.98, (sy - 16) / 576));
  const v = Math.pow(rawT, 1 / 1.12);
  const halfW = 355 + 125 * rawT;
  const u = Math.max(0.11, Math.min(0.89, 0.5 + (sx - 500) / (2 * halfW)));
  return {
    x: Math.max(18, Math.min(88, Math.round(18 + (0.76 - v) / 0.0097))),
    y: Math.max(11, Math.min(89, Math.round(u * 100))),
  };
}

const PITCH_GRASS_BANDS = Array.from({ length: 10 }, (_, i) => {
  const v0 = i * 0.1;
  const v1 = (i + 1) * 0.1;
  return {
    points: projectPolyPoints([
      [0, v0],
      [1, v0],
      [1, v1],
      [0, v1],
    ]),
    fill: i % 2 === 0 ? '#1c7c42' : '#176b38',
  };
});

const PITCH_LINES = {
  outerBoundary: projectPolyPoints([
    [0.022, 0.022],
    [0.978, 0.022],
    [0.978, 0.978],
    [0.022, 0.978],
  ]),
  halfwayStart: projectPitchPoint(0.022, 0.5),
  halfwayEnd: projectPitchPoint(0.978, 0.5),
  centerCircle: `${buildProjectedArc(0.5, 0.5, 0.125, 0.095, 0, 360, 36)} Z`,
  centerSpot: projectPitchPoint(0.5, 0.5),
  topBox: projectPolyPoints([
    [0.22, 0.022],
    [0.78, 0.022],
    [0.78, 0.195],
    [0.22, 0.195],
  ]),
  topSixYard: projectPolyPoints([
    [0.375, 0.022],
    [0.625, 0.022],
    [0.625, 0.082],
    [0.375, 0.082],
  ]),
  topPenaltyArc: buildProjectedArc(0.5, 0.132, 0.115, 0.092, 43, 137, 16),
  bottomBox: projectPolyPoints([
    [0.22, 0.805],
    [0.78, 0.805],
    [0.78, 0.978],
    [0.22, 0.978],
  ]),
  bottomSixYard: projectPolyPoints([
    [0.375, 0.918],
    [0.625, 0.918],
    [0.625, 0.978],
    [0.375, 0.978],
  ]),
  bottomPenaltyArc: buildProjectedArc(0.5, 0.868, 0.115, 0.092, 223, 317, 16),
  cornerTL: buildProjectedArc(0.022, 0.022, 0.026, 0.02, 0, 90, 8),
  cornerTR: buildProjectedArc(0.978, 0.022, 0.026, 0.02, 90, 180, 8),
  cornerBR: buildProjectedArc(0.978, 0.978, 0.026, 0.02, 180, 270, 8),
  cornerBL: buildProjectedArc(0.022, 0.978, 0.026, 0.02, 270, 360, 8),
};

const MiniFormationSvg: React.FC<{ slots: TacticalSlot[] }> = ({ slots }) => (
  <svg viewBox="0 0 68 88" className="h-14 w-11 rounded-md bg-emerald-950/90 border border-emerald-500/30 p-0.5">
    <rect x="3" y="3" width="62" height="82" rx="4" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
    <line x1="3" y1="44" x2="65" y2="44" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
    <circle cx="34" cy="44" r="8" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
    {slots.map((s, idx) => {
      const cx = (s.y / 100) * 62 + 3;
      const cy = ((100 - s.x) / 100) * 82 + 3;
      return (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r={idx === 0 ? 3.1 : 3.4}
          fill={idx === 0 ? '#f59e0b' : '#ffffff'}
          stroke="#07110d"
          strokeWidth="0.9"
        />
      );
    })}
  </svg>
);

export const SquadTacticsScreen: React.FC<SquadTacticsScreenProps> = ({
  state,
  onUpdateTactics,
  onSelectScheme,
  onSaveScheme,
  onRenameScheme,
  onCreateReserveTeam,
  onPromoteReservePlayer,
  onDemoteToReserve,
  onUpdateTrainingConfig,
  onUpdatePlayerTrainingFocus,
  onToggleU21Reserve,
  onHireCoach,
  onReleaseCoach,
  onSetDepartmentHeadCoach,
  onExpandCoachingSlots,
  onUpdateDevelopmentPlan,
  onStartTechnicalStarTraining,
  onInspectPlayer,
  onNotify,
  onSubmitUefaRegistration,
}) => {
  const club = state.clubs[state.userClubId];
  const tactics = club.tactics;

  const clubPlayers = useMemo(
    () =>
      Object.values(state.players)
        .filter((p) => p.clubId === club.id)
        .sort((a, b) => b.baselineOvr - a.baselineOvr),
    [state.players, club.id]
  );
  const userLeague = state.leagues.find((l) => l.id === club.leagueId);
  const nationalSquadCheck = useMemo(
    () => (userLeague ? validateClubSquadRegistration(userLeague, club, clubPlayers) : null),
    [userLeague, club, clubPlayers]
  );
  const [squadRulesOpen, setSquadRulesOpen] = useState(false);

  const [activeSubTab, setActiveSubTab] = useState<SquadSubTab>('hub');
  const [staffDeptFilter, setStaffDeptFilter] = useState<'ALL' | CoachDepartment>('ALL');
  const [pitchPhaseView, setPitchPhaseView] = useState<PitchPhaseView>('without-ball');
  const [benchTrayMode, setBenchTrayMode] = useState<BenchTrayMode>('subs');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(Math.min(10, tactics.slots.length - 1));
  const [inspectedBenchPlayerId, setInspectedBenchPlayerId] = useState<string | null>(null);
  const [swapSourcePlayerId, setSwapSourcePlayerId] = useState<string | null>(null);
  const [activeDrag, setActiveDrag] = useState<{
    sourceType: 'slot' | 'bench';
    sourceSlotIdx?: number;
    playerId: string;
  } | null>(null);
  const [hoverTarget, setHoverTarget] = useState<
    { type: 'slot'; slotIdx: number } | { type: 'bench'; playerId: string } | null
  >(null);
  const [draggingPitchSlotIdx, setDraggingPitchSlotIdx] = useState<number | null>(null);
  const [formationMenuState, setFormationMenuState] = useState<'closed' | 'open' | 'closing'>('closed');
  const formationMenuOpen = formationMenuState === 'open';
  const [formationGroupFilter, setFormationGroupFilter] = useState<'All' | FormationBackGroup>('All');
  const [dragCoordsMoved, setDragCoordsMoved] = useState<boolean>(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');
  const [uefaRegOpen, setUefaRegOpen] = useState<boolean>(false);

  const pitchRef = useRef<HTMLDivElement>(null);
  const formationAnchorRef = useRef<HTMLDivElement>(null);
  const dropdownTimerRef = useRef<number | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const ghostPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragPendingRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    sourceType: 'slot' | 'bench';
    sourceSlotIdx?: number;
    playerId: string;
  } | null>(null);
  const activeDragRef = useRef<{
    sourceType: 'slot' | 'bench';
    sourceSlotIdx?: number;
    playerId: string;
  } | null>(null);
  const suppressClickRef = useRef<boolean>(false);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const latestTacticsRef = useRef<TeamTactics>(tactics);
  const latestPlayersRef = useRef<Record<string, Player>>(state.players);
  const latestBenchIdsRef = useRef<string[]>([]);

  latestTacticsRef.current = tactics;
  latestPlayersRef.current = state.players;

  const openFormationMenu = () => {
    if (dropdownTimerRef.current) window.clearTimeout(dropdownTimerRef.current);
    setFormationMenuState('open');
  };

  const closeFormationMenu = () => {
    if (formationMenuState !== 'open') return;
    if (dropdownTimerRef.current) window.clearTimeout(dropdownTimerRef.current);
    setFormationMenuState('closing');
    const closeMs =
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dropdown-close-dur')) || 150;
    dropdownTimerRef.current = window.setTimeout(() => {
      setFormationMenuState('closed');
    }, closeMs);
  };

  useEffect(() => {
    if (formationMenuState !== 'open') return;
    const handleOutside = (e: PointerEvent) => {
      if (formationAnchorRef.current && !formationAnchorRef.current.contains(e.target as Node)) {
        closeFormationMenu();
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  });

  useEffect(() => {
    return () => {
      if (dropdownTimerRef.current) window.clearTimeout(dropdownTimerRef.current);
      dragCleanupRef.current?.();
    };
  }, []);

  const strengths = evaluateTeamStrengths(club, state.players);
  const starterIds = new Set(tactics.slots.map((s) => s.playerId).filter(Boolean));

  const benchIdsClean = tactics.benchPlayerIds.filter(
    (id) => !starterIds.has(id) && state.players[id]?.clubId === club.id
  );
  const benchSet = new Set(benchIdsClean);
  const missingPlayers = clubPlayers.filter((p) => !starterIds.has(p.id) && !benchSet.has(p.id));
  const fullBenchList = [...benchIdsClean.map((id) => state.players[id]).filter(Boolean), ...missingPlayers];

  const availableBench = fullBenchList.filter(
    (p) => p.injuredWeeks === 0 && p.suspendedMatches === 0
  );
  const unavailablePlayers = fullBenchList.filter(
    (p) => p.injuredWeeks > 0 || p.suspendedMatches > 0
  );
  latestBenchIdsRef.current = [
    ...availableBench.map((p) => p.id),
    ...unavailablePlayers.map((p) => p.id),
  ];

  const captainPlayerId = useMemo(() => {
    let bestId: string | null = null;
    let bestScore = -1;
    tactics.slots.forEach((s, idx) => {
      if (!s.playerId) return;
      const p = state.players[s.playerId];
      if (!p) return;
      const score = p.baselineOvr + (p.age >= 24 ? 4 : 0) + (idx > 0 ? 1.5 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestId = p.id;
      }
    });
    return bestId;
  }, [tactics.slots, state.players]);

  const selectedSlot = tactics.slots[selectedSlotIdx] ?? tactics.slots[0];
  const selectedSlotPlayer = selectedSlot?.playerId ? state.players[selectedSlot.playerId] : null;
  const inspectedBenchPlayer = inspectedBenchPlayerId ? state.players[inspectedBenchPlayerId] ?? null : null;
  const inspectorPlayer = inspectedBenchPlayer ?? selectedSlotPlayer ?? null;
  const inspectorSlot = inspectedBenchPlayer ? null : selectedSlot;

  const applyFormation = (formationName: string) => {
    const preset = findFormationPreset(formationName);
    const updated: TeamTactics = {
      ...tactics,
      formationName: preset.name,
      slots: preset.slots.map((s, i) => ({
        ...s,
        playerId: tactics.slots[i]?.playerId ?? null,
      })),
    };
    onUpdateTactics(autoPickBestLineup(clubPlayers, updated));
    setSelectedSlotIdx((prev) => Math.min(prev, preset.slots.length - 1));
    setSwapSourcePlayerId(null);
    setActiveDrag(null);
    setHoverTarget(null);
    closeFormationMenu();
    onNotify?.(`Formation switched to ${preset.name}`);
  };

  /** Preserve exact bench index when inserting an outgoing starter back onto the bench */
  const replaceBenchMemberAtSlot = (
    benchList: string[],
    incomingPlayerId: string,
    outgoingStarterId: string | null
  ): string[] => {
    const clean = benchList.filter((id) => id !== incomingPlayerId && id !== outgoingStarterId);
    if (!outgoingStarterId) return clean;
    const origIdx = benchList.indexOf(incomingPlayerId);
    if (origIdx >= 0 && origIdx <= clean.length) {
      return [...clean.slice(0, origIdx), outgoingStarterId, ...clean.slice(origIdx)];
    }
    return [outgoingStarterId, ...clean];
  };

  /** Swap any two players (starter<->starter, bench->starter, starter->bench, or bench<->bench) */
  const swapTwoPlayers = (sourcePlayerId: string, targetSlotIdx: number) => {
    const curTactics = latestTacticsRef.current;
    const sourceSlotIdx = curTactics.slots.findIndex((s) => s.playerId === sourcePlayerId);
    const targetPlayerId = curTactics.slots[targetSlotIdx]?.playerId ?? null;
    if (sourceSlotIdx === targetSlotIdx) return;

    const nextSlots = curTactics.slots.map((s, idx) => {
      if (idx === targetSlotIdx) return { ...s, playerId: sourcePlayerId };
      if (sourceSlotIdx >= 0 && idx === sourceSlotIdx) return { ...s, playerId: targetPlayerId };
      return s;
    });

    const baseBench =
      curTactics.benchPlayerIds.length > 0 ? curTactics.benchPlayerIds : latestBenchIdsRef.current;
    const nextBench =
      sourceSlotIdx < 0
        ? replaceBenchMemberAtSlot(baseBench, sourcePlayerId, targetPlayerId)
        : baseBench.filter((id) => id !== sourcePlayerId);

    onUpdateTactics({ ...curTactics, slots: nextSlots, benchPlayerIds: nextBench });
    setSelectedSlotIdx(targetSlotIdx);
    setInspectedBenchPlayerId(null);
    setSwapSourcePlayerId(null);
    const movedPlayer = latestPlayersRef.current[sourcePlayerId];
    const targetSlot = nextSlots[targetSlotIdx];
    if (movedPlayer && targetSlot) {
      setLiveAnnouncement(`${movedPlayer.lastName} moved to ${targetSlot.positionLabel}`);
    }
  };

  const swapWithBenchPlayer = (sourcePlayerId: string, targetBenchPlayerId: string) => {
    if (sourcePlayerId === targetBenchPlayerId) return;
    const curTactics = latestTacticsRef.current;
    const sourceSlotIdx = curTactics.slots.findIndex((s) => s.playerId === sourcePlayerId);
    const baseBench = [
      ...(curTactics.benchPlayerIds.length > 0 ? curTactics.benchPlayerIds : latestBenchIdsRef.current),
    ];

    if (sourceSlotIdx >= 0) {
      const nextSlots = curTactics.slots.map((s, idx) =>
        idx === sourceSlotIdx ? { ...s, playerId: targetBenchPlayerId } : s
      );
      const nextBench = replaceBenchMemberAtSlot(baseBench, targetBenchPlayerId, sourcePlayerId);
      onUpdateTactics({ ...curTactics, slots: nextSlots, benchPlayerIds: nextBench });
      setSelectedSlotIdx(sourceSlotIdx);
      setInspectedBenchPlayerId(null);
      setSwapSourcePlayerId(null);
      const inP = latestPlayersRef.current[targetBenchPlayerId];
      if (inP) {
        setLiveAnnouncement(`${inP.lastName} moved to starting XI (${nextSlots[sourceSlotIdx].positionLabel})`);
      }
      return;
    }

    // Bench <-> Bench swap
    const clean = latestBenchIdsRef.current.filter((id) => id);
    const idxA = clean.indexOf(sourcePlayerId);
    const idxB = clean.indexOf(targetBenchPlayerId);
    if (idxA >= 0 && idxB >= 0) {
      [clean[idxA], clean[idxB]] = [clean[idxB], clean[idxA]];
      onUpdateTactics({ ...curTactics, benchPlayerIds: clean });
      setInspectedBenchPlayerId(sourcePlayerId);
      setSwapSourcePlayerId(null);
      const movedPlayer = latestPlayersRef.current[sourcePlayerId];
      if (movedPlayer) {
        setLiveAnnouncement(`${movedPlayer.lastName} reordered on bench`);
      }
    }
  };

  const findDropTarget = (
    clientX: number,
    clientY: number
  ): { type: 'slot'; slotIdx: number } | { type: 'bench'; playerId: string } | null => {
    const stack = document.elementsFromPoint(clientX, clientY);
    for (const el of stack) {
      const slotEl = el.closest?.('[data-drop-slot]') as HTMLElement | null;
      if (slotEl) {
        const idx = Number(slotEl.dataset.dropSlot);
        if (!Number.isNaN(idx)) return { type: 'slot', slotIdx: idx };
      }
      const benchEl = el.closest?.('[data-drop-bench]') as HTMLElement | null;
      if (benchEl && benchEl.dataset.dropBench) {
        return { type: 'bench', playerId: benchEl.dataset.dropBench };
      }
    }

    // Magnetic snap to nearest pitch node within 54px while pointer is inside pitch stage
    if (pitchRef.current) {
      const pRect = pitchRef.current.getBoundingClientRect();
      if (
        clientX >= pRect.left - 16 &&
        clientX <= pRect.right + 16 &&
        clientY >= pRect.top - 16 &&
        clientY <= pRect.bottom + 16
      ) {
        const nodes = pitchRef.current.querySelectorAll<HTMLElement>('[data-drop-slot]');
        let bestIdx = -1;
        let bestDist = 54;
        nodes.forEach((node) => {
          const r = node.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const d = Math.hypot(clientX - cx, clientY - cy);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = Number(node.dataset.dropSlot);
          }
        });
        if (bestIdx >= 0) return { type: 'slot', slotIdx: bestIdx };
      }
    }

    return null;
  };

  const beginPointerDrag = (
    e: React.PointerEvent<HTMLElement>,
    sourceType: 'slot' | 'bench',
    sourceSlotIdx: number | undefined,
    playerId: string
  ) => {
    if (e.button !== 0 || activeSubTab !== 'squad') return;
    dragCleanupRef.current?.();

    dragPendingRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      sourceType,
      sourceSlotIdx,
      playerId,
    };
    ghostPosRef.current = { x: e.clientX, y: e.clientY };

    const cleanup = () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinCancel);
      dragCleanupRef.current = null;
    };

    const onWinMove = (ev: PointerEvent) => {
      const pending = dragPendingRef.current;
      if (!pending || ev.pointerId !== pending.pointerId) return;

      ghostPosRef.current = { x: ev.clientX, y: ev.clientY };

      if (!activeDragRef.current) {
        if (Math.hypot(ev.clientX - pending.startX, ev.clientY - pending.startY) < 5) {
          return;
        }
        const dragState = {
          sourceType: pending.sourceType,
          sourceSlotIdx: pending.sourceSlotIdx,
          playerId: pending.playerId,
        };
        activeDragRef.current = dragState;
        setSwapSourcePlayerId(null);
        setActiveDrag(dragState);
      }

      if (ghostRef.current) {
        ghostRef.current.style.transform = `translate3d(${ev.clientX - 52}px, ${ev.clientY - 40}px, 0)`;
      }

      const nextTarget = findDropTarget(ev.clientX, ev.clientY);
      setHoverTarget((prev) => {
        if (prev === null && nextTarget === null) return prev;
        if (
          prev &&
          nextTarget &&
          prev.type === nextTarget.type &&
          ((prev.type === 'slot' && nextTarget.type === 'slot' && prev.slotIdx === nextTarget.slotIdx) ||
            (prev.type === 'bench' && nextTarget.type === 'bench' && prev.playerId === nextTarget.playerId))
        ) {
          return prev;
        }
        return nextTarget;
      });
    };

    const finishDrag = (ev: PointerEvent, commitDrop: boolean) => {
      const drag = activeDragRef.current;
      dragPendingRef.current = null;
      activeDragRef.current = null;
      cleanup();
      setActiveDrag(null);
      setHoverTarget(null);

      if (!drag) return;
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);

      if (!commitDrop) return;
      const target = findDropTarget(ev.clientX, ev.clientY);
      if (!target) return;

      if (target.type === 'slot') {
        if (drag.sourceType === 'slot' && drag.sourceSlotIdx === target.slotIdx) return;
        swapTwoPlayers(drag.playerId, target.slotIdx);
      } else {
        swapWithBenchPlayer(drag.playerId, target.playerId);
      }
    };

    const onWinUp = (ev: PointerEvent) => {
      if (dragPendingRef.current && ev.pointerId === dragPendingRef.current.pointerId) {
        finishDrag(ev, true);
      }
    };

    const onWinCancel = (ev: PointerEvent) => {
      if (dragPendingRef.current && ev.pointerId === dragPendingRef.current.pointerId) {
        finishDrag(ev, false);
      }
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinCancel);
  };

  const handlePitchCardClick = (slotIdx: number) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (dragCoordsMoved) {
      setDragCoordsMoved(false);
      return;
    }
    setSelectedSlotIdx(slotIdx);
    setInspectedBenchPlayerId(null);

    if (activeSubTab !== 'squad') return;

    const targetPlayerId = tactics.slots[slotIdx]?.playerId;
    if (swapSourcePlayerId) {
      if (swapSourcePlayerId === targetPlayerId) {
        setSwapSourcePlayerId(null);
        return;
      }
      swapTwoPlayers(swapSourcePlayerId, slotIdx);
    } else if (targetPlayerId) {
      setSwapSourcePlayerId(targetPlayerId);
    }
  };

  const handleSubCardClick = (player: Player) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setInspectedBenchPlayerId(player.id);
    if (player.injuredWeeks > 0 || player.suspendedMatches > 0) {
      return;
    }
    if (swapSourcePlayerId === player.id) {
      setSwapSourcePlayerId(null);
      return;
    }
    if (swapSourcePlayerId) {
      swapWithBenchPlayer(swapSourcePlayerId, player.id);
      return;
    }
    setSwapSourcePlayerId(player.id);
  };

  const handleMoveBench = (playerId: string, direction: -1 | 1) => {
    const clean = availableBench.map((p) => p.id);
    const idx = clean.indexOf(playerId);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= clean.length) return;
    [clean[idx], clean[target]] = [clean[target], clean[idx]];
    const unavailableIds = unavailablePlayers.map((p) => p.id);
    onUpdateTactics({ ...tactics, benchPlayerIds: [...clean, ...unavailableIds] });
  };

  /** Reposition a slot freely on the perspective pitch via Shift + pointer drag */
  const handlePitchPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPitchSlotIdx === null || !pitchRef.current || activeSubTab !== 'squad') return;
    const rect = pitchRef.current.getBoundingClientRect();
    const cursorLeftPct = ((e.clientX - rect.left) / rect.width) * 100;
    const cursorTopPct = ((e.clientY - rect.top) / rect.height) * 100;
    const { x: unprojectedX, y: unprojectedY } = unprojectPitchPoint(cursorLeftPct, cursorTopPct);

    const current = tactics.slots[draggingPitchSlotIdx];
    const clampedX = draggingPitchSlotIdx === 0 ? current.x : unprojectedX;
    const clampedY =
      draggingPitchSlotIdx === 0 ? Math.max(38, Math.min(62, unprojectedY)) : unprojectedY;

    if (Math.abs(current.x - clampedX) > 1 || Math.abs(current.y - clampedY) > 1) {
      setDragCoordsMoved(true);
    }

    const updatedSlots = tactics.slots.map((s, idx) =>
      idx === draggingPitchSlotIdx
        ? {
            ...s,
            x: clampedX,
            y: clampedY,
            positionLabel:
              idx === 0
                ? s.positionLabel
                : derivePositionLabelFromCoords(clampedX, clampedY, s.positionLabel),
          }
        : s
    );
    onUpdateTactics({ ...tactics, slots: updatedSlots });
  };

  const presetForShape = findFormationPreset(tactics.formationName);
  const hasCustomShape = tactics.slots.some((s, i) => {
    const ps = presetForShape.slots[i];
    return Boolean(ps && (Math.abs(s.x - ps.x) > 1 || Math.abs(s.y - ps.y) > 1));
  });

  const handleResetFormationShape = () => {
    const nextSlots = tactics.slots.map((s, i) => {
      const ps = presetForShape.slots[i];
      if (!ps) return s;
      return { ...s, x: ps.x, y: ps.y, positionLabel: ps.positionLabel };
    });
    onUpdateTactics({ ...tactics, slots: nextSlots });
    onNotify?.(`Reset ${presetForShape.name} coordinates`);
  };

  const handleUpdateSlotField = (
    slotIdx: number,
    patch: Partial<Pick<TacticalSlot, 'role' | 'focus' | 'effort'>>
  ) => {
    const nextSlots = tactics.slots.map((s, idx) => (idx === slotIdx ? { ...s, ...patch } : s));
    onUpdateTactics({ ...tactics, slots: nextSlots });
  };

  const handleApplyRecommendedAssignments = () => {
    const nextSlots = tactics.slots.map((s) => {
      const player = s.playerId ? state.players[s.playerId] ?? null : null;
      const role = getRecommendedRoleForPlayer(player, s.positionLabel);
      const effort = getRecommendedEffortForSlot({ positionLabel: s.positionLabel, role });
      return { ...s, role, effort };
    });
    onUpdateTactics({ ...tactics, slots: nextSlots });
    onNotify?.('Applied recommended roles and efforts');
  };

  const handleResetBalancedEffort = () => {
    const nextSlots = tactics.slots.map((s) => ({ ...s, effort: 'Balanced' as const }));
    onUpdateTactics({ ...tactics, slots: nextSlots });
    onNotify?.('Reset all starter efforts to Balanced');
  };

  /** Shared EA FC 26/27 perspective pitch used across Squad, Tactics, and Assignments */
  const renderPerspectivePitch = (interactiveMode: 'full' | 'assignments' | 'preview') => {
    const isFull = interactiveMode === 'full';

    return (
      <div className="space-y-2">
        <div
          ref={isFull ? pitchRef : undefined}
          onPointerMove={isFull ? handlePitchPointerMove : undefined}
          onPointerUp={isFull ? () => setDraggingPitchSlotIdx(null) : undefined}
          onPointerLeave={isFull ? () => setDraggingPitchSlotIdx(null) : undefined}
          className="fc-pitch-stage pb-preserve-dark"
        >
          {/* Reference-Faithful Projective SVG Trapezoid Pitch */}
          <svg
            viewBox={`0 0 ${PITCH_W} ${PITCH_H}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_18px_28px_rgba(0,0,0,0.48)]"
          >
            <defs>
              <clipPath id="fc-turf-trapezoid">
                <polygon points="145,16 855,16 980,592 20,592" />
              </clipPath>
              <radialGradient id="fc-turf-glow" cx="50%" cy="46%" r="58%">
                <stop offset="0%" stopColor="rgba(74, 214, 118, 0.22)" />
                <stop offset="68%" stopColor="rgba(22, 108, 56, 0.06)" />
                <stop offset="100%" stopColor="rgba(0, 0, 0, 0.26)" />
              </radialGradient>
              <linearGradient id="fc-turf-depth" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="rgba(4, 20, 10, 0.3)" />
                <stop offset="35%" stopColor="rgba(0, 0, 0, 0)" />
                <stop offset="100%" stopColor="rgba(4, 20, 10, 0.22)" />
              </linearGradient>
            </defs>

            {/* 3D Front Turf Edge Lip */}
            <polygon points="20,592 980,592 980,602 20,602" fill="#0d4222" />

            {/* Mowed Alternating Turf Bands Clipped to Perspective Trapezoid */}
            <g clipPath="url(#fc-turf-trapezoid)">
              {PITCH_GRASS_BANDS.map((band, bi) => (
                <polygon key={bi} points={band.points} fill={band.fill} />
              ))}
              <rect x="0" y="0" width={PITCH_W} height={PITCH_H} fill="url(#fc-turf-glow)" />
              <rect x="0" y="0" width={PITCH_W} height={PITCH_H} fill="url(#fc-turf-depth)" />
            </g>

            {/* Outer Turf Rim Highlight */}
            <polygon
              points="145,16 855,16 980,592 20,592"
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1.2"
            />

            {/* Projected Chalk Markings */}
            <g fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.7" strokeLinejoin="round">
              <polygon points={PITCH_LINES.outerBoundary} />
              <line
                x1={PITCH_LINES.halfwayStart.sx}
                y1={PITCH_LINES.halfwayStart.sy}
                x2={PITCH_LINES.halfwayEnd.sx}
                y2={PITCH_LINES.halfwayEnd.sy}
              />
              <path d={PITCH_LINES.centerCircle} />
              <circle
                cx={PITCH_LINES.centerSpot.sx}
                cy={PITCH_LINES.centerSpot.sy}
                r="2.8"
                fill="rgba(255,255,255,0.45)"
                stroke="none"
              />
              <polygon points={PITCH_LINES.topBox} />
              <polygon points={PITCH_LINES.topSixYard} />
              <path d={PITCH_LINES.topPenaltyArc} />
              <polygon points={PITCH_LINES.bottomBox} />
              <polygon points={PITCH_LINES.bottomSixYard} />
              <path d={PITCH_LINES.bottomPenaltyArc} />
              <path d={PITCH_LINES.cornerTL} />
              <path d={PITCH_LINES.cornerTR} />
              <path d={PITCH_LINES.cornerBR} />
              <path d={PITCH_LINES.cornerBL} />
            </g>
          </svg>

          {/* 11 Borderless Floating Player Nodes (No layout animation, no CSS transform conflict) */}
          {tactics.slots.map((slot, idx) => {
            const player = slot.playerId ? state.players[slot.playerId] : null;
            const isSelected = idx === selectedSlotIdx && inspectedBenchPlayerId === null;
            const isSwapSource = Boolean(player && swapSourcePlayerId === player.id);
            const isDragOrigin = Boolean(
              activeDrag && activeDrag.sourceType === 'slot' && activeDrag.sourceSlotIdx === idx
            );
            const isDropTarget = Boolean(
              activeDrag &&
                hoverTarget?.type === 'slot' &&
                hoverTarget.slotIdx === idx &&
                !isDragOrigin
            );
            const isCaptain = Boolean(player && player.id === captainPlayerId);
            const effort = slot.effort ?? 'Balanced';
            const eMeta = EFFORT_META[effort];

            const { leftPct, topPct } = slotToPitchPercent(slot, idx, pitchPhaseView);

            const slotAffinity =
              player?.preferredRoles.find((r) => r.role === slot.role)?.affinity ??
              (player &&
              (player.primaryPosition === slot.positionLabel ||
                player.secondaryPositions.includes(slot.positionLabel))
                ? 'Familiar'
                : 'Base');

            const isInjured = Boolean(player && (player.injuredWeeks > 0 || (player.injuredDays ?? 0) > 0));

            return (
              <motion.div
                key={slot.slotIndex}
                initial={false}
                animate={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  x: '-50%',
                  y: '-50%',
                }}
                transition={
                  draggingPitchSlotIdx === idx
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 420, damping: 34, mass: 0.7 }
                }
                data-drop-slot={idx}
                className={`fc-node-shell ${isSelected ? 'is-selected' : ''} ${
                  draggingPitchSlotIdx === idx ? 'is-repositioning' : ''
                } ${isSwapSource ? 'is-swap-source' : ''} ${
                  isDragOrigin ? 'is-drag-origin' : ''
                } ${isDropTarget ? 'is-drop-target' : ''}`}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    if (isFull && e.shiftKey) {
                      setDraggingPitchSlotIdx(idx);
                      setSelectedSlotIdx(idx);
                      setInspectedBenchPlayerId(null);
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    } else if (isFull && player) {
                      beginPointerDrag(e, 'slot', idx, player.id);
                    } else {
                      setSelectedSlotIdx(idx);
                      setInspectedBenchPlayerId(null);
                    }
                  }}
                  onClick={() => handlePitchCardClick(idx)}
                  onDoubleClick={() => player && onInspectPlayer(player)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handlePitchCardClick(idx);
                    }
                  }}
                  title={
                    player
                      ? `${player.firstName} ${player.lastName} • OVR ${player.baselineOvr} • ${slot.role} (${slotAffinity}) • Fit ${Math.round(player.fitness)}%`
                      : `${slot.positionLabel} (Empty)`
                  }
                  className="cursor-grab active:cursor-grabbing"
                >
                  {/* Floating Portrait with Flanking Position (Left) & OVR Diamond (Right) */}
                  <div className="relative flex h-[50px] sm:h-[56px] items-end justify-center">
                    {/* Left Flank: Position + Injury/Assignment */}
                    <div className="absolute left-0.5 bottom-1 z-10 flex flex-col items-start gap-0.5">
                      {isInjured && (
                        <span
                          className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm bg-white text-rose-600 shadow"
                          title="Injured"
                        >
                          <Plus className="h-2.5 w-2.5 stroke-[3.5]" />
                        </span>
                      )}
                      <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-tight text-white leading-none [text-shadow:0_1px_4px_rgba(0,0,0,0.92)]">
                        {slot.positionLabel}
                      </span>
                    </div>

                    {/* Center: Transparent Face Cutout */}
                    {player ? (
                      <PlayerAvatar player={player} variant="cutout" size="card" />
                    ) : (
                      <span className="pb-2 text-[10px] font-bold text-slate-300/70 [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]">
                        EMPTY
                      </span>
                    )}

                    {/* Right Flank: Translucent Diamond + Fixed OVR */}
                    <div className="absolute right-0 bottom-0.5 z-10 flex flex-col items-end">
                      <span className="fc-ovr-mini-diamond">
                        <span className="relative z-10 font-mono-num text-[13.5px] sm:text-[15px] font-black text-white leading-none [text-shadow:0_1px_4px_rgba(0,0,0,0.95)]">
                          {player ? player.baselineOvr : '--'}
                        </span>
                        {player && player.dynamicOvrMod !== 0 && (
                          <span
                            className={`absolute -top-0.5 -right-0.5 z-20 text-[8px] font-black leading-none ${
                              player.dynamicOvrMod > 0 ? 'text-[#22e564]' : 'text-rose-400'
                            }`}
                          >
                            {player.dynamicOvrMod > 0 ? '▲' : '▼'}
                          </span>
                        )}
                      </span>
                      {interactiveMode === 'assignments' && (
                        <span
                          className={`mt-0.5 text-[9px] leading-none [text-shadow:0_1px_3px_rgba(0,0,0,0.9)] ${eMeta.cornerCls}`}
                          title={`Effort: ${effort}`}
                        >
                          {eMeta.arrow}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Single Condition Bar Immediately Under Photo */}
                  {player && (
                    <div
                      className="mt-[1px] mx-auto w-[74%] h-[3.5px] overflow-hidden rounded-full bg-black/50 shadow-[0_1px_3px_rgba(0,0,0,0.65)]"
                      title={`Physical Fitness: ${Math.round(player.fitness)}% • Sharpness ${Math.round(player.sharpness)}%`}
                    >
                      <div
                        className={`h-full transition-[width] duration-200 ${getFitnessBarColor(player.fitness)}`}
                        style={{ width: `${Math.max(8, Math.round(player.fitness))}%` }}
                      />
                    </div>
                  )}

                  {/* Surname Plate Beneath Condition Bar (Captain Badge Inline) */}
                  <div className="mt-1 flex items-center justify-center gap-1">
                    {isCaptain && (
                      <span
                        className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[2px] bg-white text-[8.5px] font-black text-slate-950 shadow"
                        title="Team Captain"
                      >
                        C
                      </span>
                    )}
                    <span
                      className={`max-w-[90%] truncate text-center text-[10px] sm:text-[10.5px] uppercase tracking-wide leading-tight ${
                        isSelected
                          ? 'rounded-full bg-white px-2.5 py-[1px] font-black text-slate-950 shadow-[0_3px_10px_rgba(0,0,0,0.55)]'
                          : 'px-1 font-extrabold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.95)]'
                      }`}
                    >
                      {player ? player.lastName : 'EMPTY'}
                    </span>
                  </div>
                  {interactiveMode === 'assignments' && (
                    <div className="mt-0.5 flex justify-center">
                      <span className="max-w-full truncate text-[8px] font-bold text-emerald-300 [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
                        {slot.role}
                      </span>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Bottom Pitch Phase Toggle Strip (matches Reference Images: "Without Ball / Switch View") */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="font-semibold text-white">
              {pitchPhaseView === 'without-ball' ? 'Without Ball' : 'With Ball'}
            </span>
            <button
              type="button"
              onClick={() =>
                setPitchPhaseView((prev) =>
                  prev === 'without-ball' ? 'with-ball' : 'without-ball'
                )
              }
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.12] hover:text-white transition"
            >
              <RefreshCw className="h-3 w-3" />
              Switch View
            </button>
            {isFull && hasCustomShape && (
              <button
                type="button"
                onClick={handleResetFormationShape}
                className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 transition"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Shape
              </button>
            )}
          </div>

          {isFull && swapSourcePlayerId && state.players[swapSourcePlayerId] && (
            <div className="text-[11px] text-slate-300/80">
              <span className="inline-flex items-center gap-2 text-cyan-300 font-semibold">
                Swapping {state.players[swapSourcePlayerId].lastName} — click target slot or sub
                <button
                  type="button"
                  onClick={() => setSwapSourcePlayerId(null)}
                  className="rounded border border-white/20 bg-white/10 px-1.5 py-0.2 text-[10px] text-white hover:bg-white/20"
                >
                  Cancel
                </button>
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const selectedBenchPlayerIdx = inspectedBenchPlayerId
    ? availableBench.findIndex((p) => p.id === inspectedBenchPlayerId)
    : -1;

  return (
    <div className="flex flex-col gap-2.5 lg:h-full lg:min-h-0">
      {activeSubTab === 'hub' ? (() => {
        const staffCount = club.coachingStaff?.coaches.length ?? 0;
        const maxSlots = club.coachingStaff?.maxSlots ?? 12;
        const trainingCfg = club.trainingConfig ?? createDefaultClubTrainingConfig();
        const bestPlayer = [...clubPlayers].sort((a, b) => b.baselineOvr - a.baselineOvr)[0];
        const reserveClub = club.reserveClubId ? state.clubs[club.reserveClubId] : undefined;
        const reservePlayers = reserveClub
          ? Object.values(state.players).filter((p) => p.clubId === reserveClub.id)
          : [];
        const reserveEligible = canCreateReserveTeam(club, state.leagues);
        const hubItems: FcHubCardItem[] = [
          {
            id: 'staff',
            title: 'Strategy',
            subtitle: `${staffCount}/${maxSlots} Coaches`,
            ctaLabel: 'Enter Strategy',
            preview: (
              <div className="flex items-center justify-center">
                <UserCheck className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
              </div>
            ),
          },
          {
            id: 'squad',
            title: 'Management',
            subtitle: `${tactics.formationName} • OVR ${strengths.overall}`,
            ctaLabel: 'Enter Management',
            preview: (
              <div className="w-full space-y-3">
                <div className="mx-auto flex h-24 w-40 flex-col justify-between rounded-xl bg-slate-950/60 p-2.5 border border-white/10">
                  <div className="flex justify-around">
                    <span className="h-2 w-2 rounded-full bg-teal-300" />
                    <span className="h-2 w-2 rounded-full bg-teal-300" />
                    <span className="h-2 w-2 rounded-full bg-teal-300" />
                  </div>
                  <div className="flex justify-around">
                    <span className="h-2 w-2 rounded-full bg-sky-300" />
                    <span className="h-2 w-2 rounded-full bg-sky-300" />
                    <span className="h-2 w-2 rounded-full bg-sky-300" />
                  </div>
                  <div className="flex justify-around">
                    <span className="h-2 w-2 rounded-full bg-slate-300" />
                    <span className="h-2 w-2 rounded-full bg-slate-300" />
                    <span className="h-2 w-2 rounded-full bg-slate-300" />
                    <span className="h-2 w-2 rounded-full bg-slate-300" />
                  </div>
                </div>
                <div className="flex justify-center gap-4 text-[11px] font-semibold text-slate-300">
                  <span>ATK {strengths.attack}</span>
                  <span>MID {strengths.midfield}</span>
                  <span>DEF {strengths.defense}</span>
                </div>
              </div>
            ),
          },
          {
            id: 'team-hub',
            title: 'Team Hub',
            subtitle: `${clubPlayers.length} Players`,
            ctaLabel: 'Enter Team Hub',
            preview: bestPlayer ? (
              <div className="space-y-2.5 text-center">
                <div className="flex justify-center">
                  <PlayerAvatar player={bestPlayer} variant="cutout" size="lg" />
                </div>
                <div className="font-display text-lg font-bold text-white">
                  {bestPlayer.firstName} {bestPlayer.lastName}
                </div>
                <div className="text-xs text-teal-300 font-mono-num">
                  {bestPlayer.primaryPosition} • Age {bestPlayer.age} • OVR {bestPlayer.baselineOvr}
                </div>
              </div>
            ) : (
              <Users className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
            ),
          },
          {
            id: 'training-plans',
            title: 'Training Plans',
            subtitle: trainingCfg.scheduleMode.replace(/_/g, ' '),
            ctaLabel: 'Enter Training Plans',
            preview: (
              <div className="flex items-center justify-center">
                <ClipboardList className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
              </div>
            ),
          },
          {
            id: 'development-plans',
            title: 'Development Plans',
            subtitle: 'Growth & Position Paths',
            ctaLabel: 'Enter Development Plans',
            preview: (
              <div className="flex items-center justify-center">
                <TrendingUp className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
              </div>
            ),
          },
          ...(reserveClub || reserveEligible.eligible
            ? [
                {
                  id: 'reserve',
                  title: reserveClub ? reserveClub.shortName : 'B / U23 Team',
                  subtitle: reserveClub ? `${reservePlayers.length} Players` : 'Create Reserve Team',
                  ctaLabel: 'Enter B / U23',
                  preview: (
                    <div className="flex items-center justify-center">
                      <Shield className="h-[72px] w-[72px] text-white" strokeWidth={1.5} />
                    </div>
                  ),
                } satisfies FcHubCardItem,
              ]
            : []),
        ];
        return (
          <FcHubMenuCarousel
            items={hubItems}
            initialSelectedId="squad"
            onEnter={(id) => setActiveSubTab(id as SquadSubTab)}
          />
        );
      })() : (
      <>
      {/* Clean Borderless Sub-Navigation Strip */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 pb-1.5">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => {
              setActiveSubTab('hub');
              setSwapSourcePlayerId(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/60 px-3.5 py-1.5 text-xs font-bold text-slate-200 hover:text-white hover:bg-slate-900/80 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Squad
          </button>

          {(activeSubTab === 'squad' || activeSubTab === 'tactics' || activeSubTab === 'assignments') ? (
            <nav className="flex items-center gap-4 sm:gap-5" aria-label="Team Management sections">
              {(
                [
                  { id: 'squad', label: 'Squad', icon: <Users className="h-3.5 w-3.5" /> },
                  { id: 'tactics', label: 'Tactics', icon: <Sliders className="h-3.5 w-3.5" /> },
                  { id: 'assignments', label: 'Roles', icon: <Crosshair className="h-3.5 w-3.5" /> },
                ] as { id: SquadSubTab; label: string; icon: React.ReactNode }[]
              ).map((tab) => {
                const active = activeSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveSubTab(tab.id);
                      setSwapSourcePlayerId(null);
                    }}
                    className={`relative inline-flex items-center gap-1.5 py-1.5 text-sm font-bold transition-colors ${
                      active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.icon}
                    {tab.label}
                    {active && (
                      <motion.span
                        layoutId="tm-subtab-underline"
                        className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-teal-400"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          ) : (
            <span className="font-display text-lg font-bold text-white">
              {activeSubTab === 'staff'
                ? 'Strategy & Coaching Staff'
                : activeSubTab === 'team-hub'
                  ? 'Team Hub'
                  : activeSubTab === 'training-plans'
                    ? 'Training Plans'
                    : activeSubTab === 'development-plans'
                      ? 'Development Plans'
                      : 'B / U23 Team'}
            </span>
          )}
        </div>

        {(activeSubTab === 'squad' || activeSubTab === 'tactics' || activeSubTab === 'assignments') && (
        <div className="flex flex-wrap items-center gap-2">
          {/* 5 Saved Tactical Schemes Switcher */}
          {(() => {
            const { schemes, activeSchemeId } = ensureClubSchemes(club, clubPlayers);
            const activeScheme = schemes.find((s) => s.id === activeSchemeId);
            return (
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/30 px-1.5 py-1">
                <Layers className="h-3.5 w-3.5 text-white mx-1 shrink-0" />
                {schemes.map((sc) => {
                  const isAct = sc.id === activeSchemeId;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        onSelectScheme?.(sc.id);
                        onNotify?.(`Loaded ${sc.name}`);
                      }}
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-bold transition ${
                        isAct
                          ? 'bg-white text-slate-950'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {sc.name}
                    </button>
                  );
                })}
                {onSaveScheme && activeScheme && (
                  <button
                    type="button"
                    title={`Save changes to ${activeScheme.name}`}
                    onClick={() => {
                      onSaveScheme(activeScheme.id, tactics);
                      onNotify?.(`Saved ${activeScheme.name}`);
                    }}
                    className="ml-0.5 rounded-lg border border-white/15 bg-white/10 p-1 text-slate-200 hover:border-white hover:text-white"
                  >
                    <Save className="h-3 w-3" />
                  </button>
                )}
                {onRenameScheme && activeScheme && !activeScheme.isFixed && (
                  <button
                    type="button"
                    title={`Rename ${activeScheme.name}`}
                    onClick={() => {
                      const nextName = window.prompt('Rename Tactical Scheme (max 22 chars):', activeScheme.name);
                      if (nextName && nextName.trim()) {
                        onRenameScheme(activeScheme.id, nextName.trim());
                        onNotify?.(`Renamed scheme to ${nextName.trim()}`);
                      }
                    }}
                    className="rounded-lg border border-white/15 bg-white/10 p-1 text-slate-200 hover:border-cyan-400 hover:text-cyan-300"
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })()}

          <span className="rounded-lg border border-white/15 bg-black/25 px-2 py-1 text-[11px] font-bold text-slate-200 font-mono-num">
            {tactics.formationName}
          </span>
          <span className="rounded-lg border border-rose-500/35 bg-rose-500/15 px-2 py-1 text-[11px] font-bold text-rose-200 font-mono-num">
            ATK <AnimatedNumber value={strengths.attack} mode="subtle" />
          </span>
          <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 py-1 text-[11px] font-bold text-emerald-200 font-mono-num">
            MID <AnimatedNumber value={strengths.midfield} mode="subtle" />
          </span>
          <span className="rounded-lg border border-sky-500/35 bg-sky-500/15 px-2 py-1 text-[11px] font-bold text-sky-200 font-mono-num">
            DEF <AnimatedNumber value={strengths.defense} mode="subtle" />
          </span>
          {nationalSquadCheck && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setSquadRulesOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold transition-colors font-mono-num ${
                  nationalSquadCheck.compliant
                    ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                    : 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                }`}
                title={nationalSquadCheck.rules.summary}
              >
                {nationalSquadCheck.compliant ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                )}
                {nationalSquadCheck.compliant
                  ? `Quota OK · HG ${nationalSquadCheck.homegrownCount}/${nationalSquadCheck.rules.minHomegrownPlayers}`
                  : `Quota Alert · ${nationalSquadCheck.violations.length}`}
              </button>
              {squadRulesOpen && (
                <div className="absolute right-0 top-full mt-1.5 z-40 w-80 rounded-xl border border-white/15 bg-slate-950/95 p-3 shadow-2xl space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white inline-flex items-center gap-1.5">
                      {nationalSquadCheck.rules.country} Squad Rules
                      <span
                        title={nationalSquadCheck.rules.summary}
                        aria-label={nationalSquadCheck.rules.summary}
                        className="inline-flex items-center justify-center h-4 w-4 rounded-full border border-white/25 bg-white/10 text-white"
                      >
                        <AlertCircle className="h-2.5 w-2.5" />
                      </span>
                    </span>
                    {!nationalSquadCheck.rules.hasSecondTierRelegation && (
                      <span className="rounded-full bg-sky-500/20 border border-sky-400/35 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                        No Relegation
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 font-mono-num text-[11px]">
                    <div className="rounded-lg bg-white/[0.04] px-2 py-1 text-slate-200">
                      Senior: <strong className="text-white">{nationalSquadCheck.seniorCount}/{nationalSquadCheck.rules.maxSquadSize}</strong>
                    </div>
                    <div className="rounded-lg bg-white/[0.04] px-2 py-1 text-slate-200">
                      U21 Exempt: <strong className="text-cyan-300">{nationalSquadCheck.u21ExemptCount}</strong>
                    </div>
                    <div className="rounded-lg bg-white/[0.04] px-2 py-1 text-slate-200">
                      Homegrown: <strong className="text-white">{nationalSquadCheck.homegrownCount}/{nationalSquadCheck.rules.minHomegrownPlayers}</strong>
                    </div>
                    <div className="rounded-lg bg-white/[0.04] px-2 py-1 text-slate-200">
                      Domestic: <strong className="text-white">{nationalSquadCheck.domesticCount}/{nationalSquadCheck.rules.minDomesticNationals}</strong>
                    </div>
                  </div>
                  {nationalSquadCheck.violations.length > 0 && (
                    <ul className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[10.5px] text-amber-200">
                      {nationalSquadCheck.violations.map((v) => (
                        <li key={v}>• {v}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => setUefaRegOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-400/40 bg-teal-500/15 px-2.5 py-1.5 text-xs font-extrabold text-teal-200 hover:bg-teal-500/25 transition-colors"
          >
            UEFA List A/B
          </button>
          <button
            type="button"
            onClick={() => {
              onUpdateTactics(autoPickBestLineup(clubPlayers, tactics));
              onNotify?.('Auto-picked strongest matchday XI');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-slate-200 transition-colors"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Best XI
          </button>
        </div>
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeSubTab}
          initial={{ opacity: 0, x: 10, scale: 0.996 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: -8, scale: 0.997 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1 min-h-0 flex flex-col"
        >
          {/* ============================================================ */}
          {/* TAB 1: SQUAD (Perspective Pitch + Substitutes Grid | FC Inspector) */}
          {/* ============================================================ */}
          {activeSubTab === 'squad' && (
            <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch">
              {/* Left Column (~58%): Perspective Pitch + Substitutes FC Card Grid */}
              <div className="xl:col-span-7 flex flex-col gap-2 min-h-0">
                <div className="shrink-0">{renderPerspectivePitch('full')}</div>

                {/* Substitutes Card Grid Directly Beneath Pitch */}
                <div className="flex-1 min-h-0 pb-panel p-2.5 flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBenchTrayMode('subs')}
                        className={`rounded-md px-2 py-0.5 text-xs font-extrabold transition ${
                          benchTrayMode === 'subs'
                            ? 'bg-white/15 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Substitutes ({availableBench.length})
                      </button>
                      {unavailablePlayers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setBenchTrayMode('out')}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold transition ${
                            benchTrayMode === 'out'
                              ? 'bg-rose-500/25 text-rose-200 border border-rose-500/40'
                              : 'text-rose-300/80 hover:text-rose-200'
                          }`}
                        >
                          <HeartPulse className="h-3 w-3" />
                          Unavailable ({unavailablePlayers.length})
                        </button>
                      )}
                    </div>

                    {benchTrayMode === 'subs' && selectedBenchPlayerIdx >= 0 && (
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                        <ArrowUpDown className="h-3 w-3 text-cyan-300" />
                        <span>Sub Priority #{selectedBenchPlayerIdx + 1}</span>
                        <button
                          type="button"
                          disabled={selectedBenchPlayerIdx === 0}
                          onClick={() =>
                            inspectedBenchPlayerId && handleMoveBench(inspectedBenchPlayerId, -1)
                          }
                          className="rounded border border-white/15 bg-white/10 p-1 text-white hover:bg-white/20 disabled:opacity-30"
                          title="Move sub up"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={selectedBenchPlayerIdx === availableBench.length - 1}
                          onClick={() =>
                            inspectedBenchPlayerId && handleMoveBench(inspectedBenchPlayerId, 1)
                          }
                          className="rounded border border-white/15 bg-white/10 p-1 text-white hover:bg-white/20 disabled:opacity-30"
                          title="Move sub down"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {benchTrayMode === 'subs' ? (
                    <div className="flex-1 min-h-0 grid grid-cols-3 sm:grid-cols-6 gap-2 overflow-y-auto pr-1 pt-0.5">
                      {availableBench.map((p) => {
                        const isFocusedSub = inspectedBenchPlayerId === p.id;
                        const isSwapSource = swapSourcePlayerId === p.id;
                        const isDragOrigin = Boolean(
                          activeDrag && activeDrag.playerId === p.id
                        );
                        const isDropTarget = Boolean(
                          activeDrag &&
                            hoverTarget?.type === 'bench' &&
                            hoverTarget.playerId === p.id &&
                            !isDragOrigin
                        );
                        return (
                          <div
                            key={p.id}
                            role="button"
                            tabIndex={0}
                            data-drop-bench={p.id}
                            onPointerDown={(e) => beginPointerDrag(e, 'bench', undefined, p.id)}
                            onClick={() => handleSubCardClick(p)}
                            onDoubleClick={() => onInspectPlayer(p)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleSubCardClick(p);
                              }
                            }}
                            title={`${p.firstName} ${p.lastName} • ${p.primaryPosition} • OVR ${p.baselineOvr} • Fit ${Math.round(p.fitness)}%`}
                            className={`fc-sub-node ${isFocusedSub ? 'is-selected' : ''} ${
                              isSwapSource ? 'is-swap-source' : ''
                            } ${isDragOrigin ? 'is-drag-origin' : ''} ${
                              isDropTarget ? 'is-drop-target' : ''
                            }`}
                          >
                            <div className="relative flex h-[44px] sm:h-[48px] items-end justify-center">
                              <span className="absolute left-0.5 bottom-1 z-10 text-[9px] font-extrabold uppercase text-slate-200 leading-none">
                                {p.primaryPosition}
                              </span>
                              <span className="absolute right-0.5 bottom-1 z-10 font-mono-num text-[12.5px] font-extrabold text-white leading-none">
                                {p.baselineOvr}
                              </span>
                              <PlayerAvatar player={p} variant="cutout" size="sub" />
                            </div>

                            <div
                              className="mt-[1px] mx-auto w-[78%] h-[3px] overflow-hidden rounded-full bg-black/45"
                              title={`Physical Fitness: ${Math.round(p.fitness)}%`}
                            >
                              <div
                                className={`h-full ${getFitnessBarColor(p.fitness)}`}
                                style={{ width: `${Math.max(8, Math.round(p.fitness))}%` }}
                              />
                            </div>

                            <div className="mt-1 flex justify-center">
                              <span
                                className={`max-w-full truncate px-2 py-[1px] text-center text-[9px] font-extrabold uppercase tracking-tight leading-tight ${
                                  isFocusedSub || isSwapSource
                                    ? 'rounded-full bg-white text-slate-950 shadow-sm'
                                    : 'text-white'
                                }`}
                              >
                                {p.lastName}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-2 gap-2 overflow-y-auto pr-1">
                      {unavailablePlayers.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setInspectedBenchPlayerId(p.id)}
                          onDoubleClick={() => onInspectPlayer(p)}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs text-left transition ${
                            inspectedBenchPlayerId === p.id
                              ? 'border-rose-300 bg-rose-500/20'
                              : 'border-rose-500/25 bg-rose-950/25 hover:border-rose-400/50'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <PlayerAvatar player={p} size="xs" />
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClasses(p.primaryPosition)}`}>
                              {p.primaryPosition}
                            </span>
                            <span className="font-semibold text-white truncate">
                              {p.firstName} {p.lastName}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono-num text-[11px] font-bold text-rose-300">
                            {p.injuredWeeks > 0
                              ? `✚ ${p.injuredDays ?? p.injuredWeeks * 7}d INJ`
                              : `■ ${p.suspendedMatches}m SUS`}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column (~42%): Paginated FC 26/27 Player Inspector Panel */}
              <div className="xl:col-span-5 min-h-0 flex flex-col">
                <FcPlayerInspectorPanel
                  player={inspectorPlayer}
                  slot={inspectorSlot}
                  headEstimate={
                    inspectorPlayer
                      ? computeDepartmentHeadCoachEstimate(club.coachingStaff, inspectorPlayer, clubPlayers)
                      : null
                  }
                  onOpenFullProfile={onInspectPlayer}
                />
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 2: TACTICS (Formation Island + Team Instructions + Pitch) */}
          {/* ============================================================ */}
          {activeSubTab === 'tactics' && (
            <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch">
              <div className="xl:col-span-6 flex flex-col justify-center min-h-0">
                {renderPerspectivePitch('preview')}
              </div>

              <div className="xl:col-span-6 min-h-0 flex flex-col">
                <div className="pb-panel p-3.5 sm:p-4 space-y-3 flex-1 min-h-0 overflow-y-auto">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-display text-xl font-bold uppercase text-white">
                      Tactics
                    </h3>

                    {/* Floating Formation Island */}
                    <div className="relative" ref={formationAnchorRef}>
                      <button
                        type="button"
                        aria-expanded={formationMenuOpen}
                        onClick={() => (formationMenuOpen ? closeFormationMenu() : openFormationMenu())}
                        className="inline-flex items-center gap-2.5 rounded-xl border border-white/50 bg-slate-900/90 px-4 py-2.5 text-xs font-extrabold text-white hover:border-white transition-colors"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-white" />
                        <span>{tactics.formationName}</span>
                        <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${formationMenuOpen ? 'rotate-180' : ''}`} />
                      </button>

                      {formationMenuState !== 'closed' && (
                        <div
                          data-origin="top-right"
                          className={`fm-menu t-dropdown ${
                            formationMenuState === 'open' ? 'is-open' : 'is-closing'
                          }`}
                        >
                          {FORMATION_PRESETS.filter(
                            (p) => formationGroupFilter === 'All' || p.group === formationGroupFilter
                          ).map((preset) => {
                            const active = preset.name === tactics.formationName;
                            return (
                              <button
                                key={preset.name}
                                type="button"
                                onClick={() => applyFormation(preset.name)}
                                className={`fm-opt ${active ? 'is-active' : ''}`}
                              >
                                <MiniFormationSvg
                                  slots={preset.slots.map((s) => ({ ...s, playerId: null }))}
                                />
                                <span className="text-[11px] font-bold text-white text-center leading-tight">
                                  {preset.name}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Back-line Filter + Formation Presets */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['All', '4-Back', '3-Back', '5-Back'] as const).map((grp) => (
                        <button
                          key={grp}
                          type="button"
                          onClick={() => setFormationGroupFilter(grp)}
                          className={`rounded-md px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider transition ${
                            formationGroupFilter === grp
                              ? 'bg-white text-slate-950'
                              : 'border border-white/10 bg-black/25 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          {grp}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-[150px] overflow-y-auto pr-1">
                      {FORMATION_PRESETS.filter(
                        (p) => formationGroupFilter === 'All' || p.group === formationGroupFilter
                      ).map((preset) => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => applyFormation(preset.name)}
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                            tactics.formationName === preset.name
                              ? 'bg-white text-slate-950'
                              : 'border border-white/10 bg-black/25 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          {preset.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* FC 27 Tactical Vision & FC IQ Team Controls */}
                  {(() => {
                    const activeVision: TacticalVision = tactics.tacticalVision ?? deriveCoachMatchVision(tactics);
                    const matchedVision = deriveCoachMatchVision(tactics);
                    const buildUp = inferBuildUpStyle(tactics);
                    const defApproach = inferDefensiveApproach(tactics);
                    const lineH = inferLineHeight(tactics);
                    const updateCustomFciq = (patch: Partial<TeamTactics>) => {
                      onUpdateTactics(
                        syncDerivedCoachVision({
                          ...tactics,
                          ...patch,
                          tacticalVision: 'CUSTOM',
                        })
                      );
                    };
                    return (
                      <div className="space-y-2.5 pt-2 border-t border-white/10">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300/80">
                            Tactical Vision (FC IQ)
                          </span>
                          <span className="rounded bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                            Coach Match: {TACTICAL_VISIONS_META[matchedVision].label} (0 Downgrade)
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {[...CONCRETE_TACTICAL_VISIONS, 'CUSTOM' as TacticalVision].map((vid) => {
                            const meta = TACTICAL_VISIONS_META[vid];
                            const isSel = activeVision === vid;
                            return (
                              <button
                                key={vid}
                                type="button"
                                title={meta.description}
                                onClick={() => onUpdateTactics(applyTacticalVisionPreset(tactics, vid))}
                                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                                  isSel
                                    ? 'border-white bg-white text-slate-950'
                                    : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/30'
                                }`}
                              >
                                {meta.label}
                              </button>
                            );
                          })}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                              Build-Up Style
                            </label>
                            <div className="grid grid-cols-3 gap-1">
                              {(
                                [
                                  { id: 'SHORT_PASSING', label: 'Short' },
                                  { id: 'BALANCED', label: 'Balanced' },
                                  { id: 'COUNTER', label: 'Counter' },
                                ] as { id: BuildUpStyle; label: string }[]
                              ).map((b) => (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={() => updateCustomFciq({ buildUpStyle: b.id })}
                                  className={`rounded border px-1.5 py-1.5 text-[10px] font-bold ${
                                    buildUp === b.id
                                      ? 'border-white bg-white/15 text-white'
                                      : 'border-white/10 bg-black/25 text-slate-300'
                                  }`}
                                >
                                  {b.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                              Defensive Approach
                            </label>
                            <div className="grid grid-cols-4 gap-1">
                              {(
                                [
                                  { id: 'DEEP', label: 'Deep' },
                                  { id: 'BALANCED', label: 'Bal' },
                                  { id: 'HIGH', label: 'High' },
                                  { id: 'AGGRESSIVE', label: 'Agg' },
                                ] as { id: DefensiveApproach; label: string }[]
                              ).map((da) => (
                                <button
                                  key={da.id}
                                  type="button"
                                  onClick={() =>
                                    updateCustomFciq({
                                      defensiveApproach: da.id,
                                      lineHeight: defensiveApproachToLineHeight(da.id),
                                      defensiveLine:
                                        da.id === 'DEEP'
                                          ? 'Deep'
                                          : da.id === 'HIGH'
                                            ? 'High'
                                            : da.id === 'AGGRESSIVE'
                                              ? 'Very High'
                                              : 'Balanced',
                                    })
                                  }
                                  className={`rounded border px-1 py-1.5 text-[10px] font-bold ${
                                    defApproach === da.id
                                      ? 'border-cyan-400 bg-cyan-400/15 text-cyan-300'
                                      : 'border-white/10 bg-black/25 text-slate-300'
                                  }`}
                                >
                                  {da.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <label className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                              <span>Line Height</span>
                              <span className="font-mono-num text-cyan-300">{lineH}</span>
                            </label>
                            <input
                              type="range"
                              min={1}
                              max={100}
                              value={lineH}
                              onChange={(e) => {
                                const h = Number(e.target.value);
                                const da = lineHeightToDefensiveApproach(h);
                                updateCustomFciq({
                                  lineHeight: h,
                                  defensiveApproach: da,
                                  defensiveLine:
                                    da === 'DEEP'
                                      ? 'Deep'
                                      : da === 'HIGH'
                                        ? 'High'
                                        : da === 'AGGRESSIVE'
                                          ? 'Very High'
                                          : 'Balanced',
                                });
                              }}
                              className="w-full accent-white"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Tactical Parameters Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/10">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300/80 mb-1.5">
                        Mentality
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {(['Ultra Defensive', 'Defensive', 'Balanced', 'Attacking', 'All-Out Attack'] as Mentality[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => onUpdateTactics({ ...tactics, mentality: m })}
                            className={`rounded-lg border px-2.5 py-2 text-[11px] font-bold transition ${
                              tactics.mentality === m
                                ? 'border-white bg-white/15 text-white'
                                : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300/80 mb-1.5">
                        Line
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {(['Deep', 'Balanced', 'High', 'Very High'] as DefensiveLineHeight[]).map((dl) => (
                          <button
                            key={dl}
                            type="button"
                            onClick={() => onUpdateTactics({ ...tactics, defensiveLine: dl })}
                            className={`rounded-lg border px-2.5 py-2 text-[11px] font-bold whitespace-nowrap transition ${
                              tactics.defensiveLine === dl
                                ? 'border-cyan-400 bg-cyan-400/15 text-cyan-300'
                                : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {dl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300/80 mb-1.5">
                        Pressing
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {(['Low Block', 'Balanced', 'High Press', 'Gegenpress'] as PressingStyle[]).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => onUpdateTactics({ ...tactics, pressing: p })}
                            className={`rounded-lg border px-2.5 py-2 text-[11px] font-bold whitespace-nowrap transition ${
                              tactics.pressing === p
                                ? 'border-white bg-white/15 text-white'
                                : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300/80 mb-1.5">
                        Build-Up Tempo
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['Slow', 'Balanced', 'Fast'] as TempoStyle[]).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => onUpdateTactics({ ...tactics, tempo: t })}
                            className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition ${
                              tactics.tempo === t
                                ? 'border-white bg-white/15 text-white'
                                : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300/80 mb-1.5">
                        Width
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['Narrow', 'Balanced', 'Wide'] as WidthStyle[]).map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => onUpdateTactics({ ...tactics, width: w })}
                            className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition ${
                              tactics.width === w
                                ? 'border-white bg-white/15 text-white'
                                : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {w}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300/80 mb-1.5">
                        Priority
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['League', 'Balanced', 'Cup'] as CompetitionPriority[]).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => onUpdateTactics({ ...tactics, competitionPriority: c })}
                            className={`rounded-lg border px-2 py-2 text-xs font-bold transition ${
                              tactics.competitionPriority === c
                                ? 'border-white bg-white/15 text-white'
                                : 'border-white/10 bg-black/25 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 3: ASSIGNMENTS (Live Pitch + Role & D/B/O Effort Panel)  */}
          {/* ============================================================ */}
          {activeSubTab === 'assignments' && (
            <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch">
              <div className="xl:col-span-6 flex flex-col justify-center min-h-0">
                {renderPerspectivePitch('assignments')}
              </div>

              <div className="xl:col-span-6 pb-panel p-3.5 sm:p-4 flex flex-col gap-2.5 min-h-0">
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-2">
                  <h3 className="font-display text-xl font-bold uppercase text-white">
                    Roles &amp; Effort
                  </h3>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleApplyRecommendedAssignments}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/50 bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 transition"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Recommended
                    </button>
                    <button
                      type="button"
                      onClick={handleResetBalancedEffort}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/15 transition"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Balanced
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 space-y-2 overflow-y-auto pr-1">
                  {tactics.slots.map((slot, idx) => {
                    const player = slot.playerId ? state.players[slot.playerId] : null;
                    const posGroup = getPositionGroup(slot.positionLabel);
                    const roleOptions = ROLE_OPTIONS_BY_GROUP[posGroup];
                    const affinity =
                      player?.preferredRoles.find((r) => r.role === slot.role)?.affinity ?? 'Standard';
                    const effort = slot.effort ?? 'Balanced';
                    const famMeta = getDatapackRoleFamiliarityMeta(affinity);
                    const workload = getRoleWorkloadSummary(slot.role, effort);
                    const active = idx === selectedSlotIdx && inspectedBenchPlayerId === null;

                    return (
                      <div
                        key={idx}
                        onClick={() => {
                          setSelectedSlotIdx(idx);
                          setInspectedBenchPlayerId(null);
                        }}
                        className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-xl border p-2 transition cursor-pointer ${
                          active
                            ? 'border-white/60 bg-white/[0.08]'
                            : 'border-white/10 bg-black/25 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 w-full sm:w-[155px] shrink-0">
                          {player && <PlayerAvatar player={player} size="xs" />}
                          <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClasses(slot.positionLabel)}`}>
                            {slot.positionLabel}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {player ? `${player.firstName} ${player.lastName}` : 'Unassigned'}
                            </div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                              {player && (
                                <span className="font-mono-num text-white font-bold">
                                  {player.baselineOvr}
                                </span>
                              )}
                              <span
                                className={`rounded px-1 text-[9px] font-bold ${
                                  affinity === 'Role++'
                                    ? 'bg-white/20 text-white'
                                    : affinity === 'Role+'
                                      ? 'bg-cyan-500/20 text-cyan-300'
                                      : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {affinity}
                              </span>
                              <span
                                className="rounded bg-white/10 px-1 text-[9px] font-mono-num text-cyan-200"
                                title={`Role Familiarity Match Impact: Pos ${famMeta.posExecPct}%, Event ${famMeta.eventLabel}`}
                              >
                                {famMeta.posExecPct}%
                              </span>
                              <span
                                className={`rounded px-1 text-[9px] font-bold ${
                                  workload.tier === 'High'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : workload.tier === 'Moderate'
                                      ? 'bg-sky-500/15 text-sky-300'
                                      : 'bg-emerald-500/15 text-emerald-300'
                                }`}
                              >
                                {workload.tier}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                          <select
                            aria-label="Slot Role"
                            value={slot.role}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              handleUpdateSlotField(idx, { role: e.target.value as PlayerRole })
                            }
                            className="flex-1 min-w-0 rounded-lg border border-white/15 bg-black/40 px-2 py-1.5 text-[11px] font-semibold text-white outline-none focus:border-white/50"
                          >
                            {roleOptions.map((role) => (
                              <option key={role} value={role} className="bg-slate-900 text-white">
                                {role}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label="Role Focus"
                            value={slot.focus}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              handleUpdateSlotField(idx, { focus: e.target.value as RoleFocus })
                            }
                            className="w-[82px] shrink-0 rounded-lg border border-white/15 bg-black/40 px-1.5 py-1.5 text-[11px] text-slate-200 outline-none focus:border-white/50"
                            title="Role Focus"
                          >
                            {(['Balanced', 'Attack', 'Defend'] as RoleFocus[]).map((f) => (
                              <option key={f} value={f} className="bg-slate-900 text-white">
                                {f}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {(['Defensive', 'Balanced', 'Offensive'] as PlayerEffort[]).map((eff) => {
                            const meta = EFFORT_META[eff];
                            const isEffActive = effort === eff;
                            return (
                              <button
                                key={eff}
                                type="button"
                                onClick={() => handleUpdateSlotField(idx, { effort: eff })}
                                title={`${meta.label} Effort`}
                                className={`w-7 h-7 rounded-lg border text-[11px] font-extrabold transition ${
                                  isEffActive
                                    ? meta.pillCls
                                    : 'border-white/10 bg-black/30 text-slate-500 hover:text-slate-200'
                                }`}
                              >
                                {meta.short}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeSubTab === 'team-hub' && (() => {
            const sortedRoster = [...clubPlayers].sort(
              (a, b) => b.baselineOvr - a.baselineOvr
            );
            const activeInspected = inspectorPlayer ?? sortedRoster[0] ?? null;
            return (
              <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
                <div className="xl:col-span-7 pb-panel p-3.5 flex flex-col min-h-0">
                  {nationalSquadCheck && (
                    <div className="shrink-0 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-mono-num">
                      <div className="flex flex-wrap items-center gap-2.5 text-slate-300">
                        <span>
                          Senior <strong className="text-white">{nationalSquadCheck.seniorCount}/{nationalSquadCheck.rules.maxSquadSize}</strong>
                        </span>
                        <span>
                          U21 <strong className="text-cyan-300">{nationalSquadCheck.u21ExemptCount}</strong>
                        </span>
                        <span>
                          HG <strong className="text-white">{nationalSquadCheck.homegrownCount}/{nationalSquadCheck.rules.minHomegrownPlayers}</strong>
                        </span>
                        <span>
                          Dom <strong className="text-white">{nationalSquadCheck.domesticCount}/{nationalSquadCheck.rules.minDomesticNationals}</strong>
                        </span>
                        {!nationalSquadCheck.rules.hasSecondTierRelegation && (
                          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                            Single Division
                          </span>
                        )}
                      </div>
                      <span
                        title={nationalSquadCheck.violations.join(' | ') || nationalSquadCheck.rules.summary}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          nationalSquadCheck.compliant
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {nationalSquadCheck.compliant ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" /> Compliant
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="h-3 w-3" /> {nationalSquadCheck.violations[0]}
                          </>
                        )}
                      </span>
                    </div>
                  )}
                  <div className="shrink-0 grid grid-cols-[44px_1fr_44px_70px_76px_76px_70px] items-center px-3 pb-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/10">
                    <span>Pos</span>
                    <span>Player</span>
                    <span className="text-center">Age</span>
                    <span className="text-center">OVR</span>
                    <span className="text-center">Pot Est.</span>
                    <span className="text-center">Fit</span>
                    <span className="text-right">xTV</span>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/[0.06] pr-1">
                    {sortedRoster.map((p) => {
                      const isSel = activeInspected?.id === p.id;
                      const headEst = computeDepartmentHeadCoachEstimate(
                        club.coachingStaff,
                        p,
                        clubPlayers
                      );
                      const starMeta = getDatapackStarRating(p.baselineOvr);
                      return (
                        <div
                          key={p.id}
                          onClick={() => setInspectedBenchPlayerId(p.id)}
                          onDoubleClick={() => onInspectPlayer(p)}
                          className={`grid grid-cols-[44px_1fr_44px_70px_76px_76px_70px] items-center px-3 py-2 rounded-lg cursor-pointer transition text-xs ${
                            isSel ? 'fc-selected-card' : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          <span
                            className={`w-fit rounded px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClasses(
                              p.primaryPosition
                            )}`}
                          >
                            {p.primaryPosition}
                          </span>
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <PlayerAvatar player={p} size="xs" />
                            <span className="font-semibold text-white truncate">
                              {p.firstName.charAt(0)}. {p.lastName}
                            </span>
                          </div>
                          <span className="text-center font-mono-num text-slate-300">{p.age}</span>
                          <span className="text-center font-mono-num font-bold text-white">
                            {p.baselineOvr}{' '}
                            <span className="text-[9.5px] text-amber-300">{starMeta.label}</span>
                          </span>
                          <span className="text-center font-mono-num font-bold text-cyan-300">
                            {headEst.exactKnown
                              ? headEst.estimatedPotMax
                              : `${headEst.estimatedPotMin}-${headEst.estimatedPotMax}`}
                          </span>
                          <span className="text-center font-mono-num text-emerald-300">
                            {Math.round(p.fitness)}%
                          </span>
                          <span className="text-right font-mono-num font-bold text-teal-300">
                            {formatMoney(p.xtv)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="xl:col-span-5 min-h-0 flex flex-col">
                  <FcPlayerInspectorPanel
                    player={activeInspected}
                    slot={
                      activeInspected
                        ? tactics.slots.find((s) => s.playerId === activeInspected.id) ?? null
                        : null
                    }
                    headEstimate={
                      activeInspected
                        ? computeDepartmentHeadCoachEstimate(
                            club.coachingStaff,
                            activeInspected,
                            clubPlayers
                          )
                        : null
                    }
                    onOpenFullProfile={onInspectPlayer}
                  />
                </div>
              </div>
            );
          })()}

          {activeSubTab === 'training-plans' && (() => {
            const trainingCfg = club.trainingConfig ?? createDefaultClubTrainingConfig();
            const windowEnd = addDays(state.currentDate, 6);
            const matchesInNext7d = state.fixtures.filter(
              (f) =>
                !f.played &&
                f.scheduledDate >= state.currentDate &&
                f.scheduledDate <= windowEnd &&
                (f.homeClubId === club.id || f.awayClubId === club.id)
            ).length;
            const resolvedSchedule = resolveCollectiveSchedule(
              trainingCfg.scheduleMode,
              matchesInNext7d
            );
            const matrixKeys: { key: keyof AutoIntensityMatrix; label: string }[] = [
              { key: 'below50', label: 'Energy < 50%' },
              { key: 'from50To64', label: '50% - 64%' },
              { key: 'from65To79', label: '65% - 79%' },
              { key: 'from80To91', label: '80% - 91%' },
              { key: 'from92Up', label: 'Peak >= 92%' },
            ];

            return (
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-5 pb-panel p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold uppercase text-white">
                      Weekly Collective Schedule
                    </h3>
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[10.5px] font-bold text-cyan-300 font-mono-num">
                      {matchesInNext7d} Match(es) / 7d • {resolvedSchedule.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {COLLECTIVE_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onUpdateTrainingConfig?.({ scheduleMode: m.id })}
                        className={`rounded-xl px-3 py-3 text-xs font-bold transition ${
                          trainingCfg.scheduleMode === m.id
                            ? 'fc-selected-card text-teal-300'
                            : 'bg-slate-950/60 text-slate-300 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-7 pb-panel p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold uppercase text-white">
                      5-Tier Auto-Intensity Rest Matrix
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateTrainingConfig?.({
                          doubleIntensityU21Auto: !trainingCfg.doubleIntensityU21Auto,
                        })
                      }
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        trainingCfg.doubleIntensityU21Auto
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-950/60 text-slate-400'
                      }`}
                    >
                      U21 Auto Double: {trainingCfg.doubleIntensityU21Auto ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {matrixKeys.map((tierSlot) => (
                      <div
                        key={tierSlot.key}
                        className="rounded-xl bg-slate-950/60 p-2.5 space-y-1.5"
                      >
                        <div className="text-[10.5px] font-bold text-slate-300">
                          {tierSlot.label}
                        </div>
                        <select
                          value={trainingCfg.autoIntensityMatrix[tierSlot.key]}
                          onChange={(e) =>
                            onUpdateTrainingConfig?.({
                              autoIntensityMatrix: {
                                ...trainingCfg.autoIntensityMatrix,
                                [tierSlot.key]: e.target.value as AutoIntensityTier,
                              },
                            })
                          }
                          className="w-full rounded-lg bg-slate-900 px-2 py-1.5 text-[11px] font-semibold text-white outline-none"
                        >
                          {INTENSITY_TIERS.map((it) => (
                            <option key={it.id} value={it.id} className="bg-slate-900 text-white">
                              {it.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {activeSubTab === 'development-plans' && (() => {
            const sortedRoster = [...clubPlayers].sort(
              (a, b) => b.baselineOvr - a.baselineOvr
            );

            return (
              <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                <div className="flex-1 min-h-0 pb-panel p-3.5 flex flex-col">
                  <div className="shrink-0 flex items-center justify-between gap-2 mb-2">
                    <h3 className="font-display text-base font-bold uppercase text-white">
                      Squad Workload (EWMA / ACWR) &amp; Development Plans
                    </h3>
                  </div>
                  <div className="table-wrapper flex-1 min-h-0 overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse min-w-[820px]">
                    <thead>
                      <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400">
                        <th className="py-2 pr-2">Player</th>
                        <th className="py-2 px-2">Pos</th>
                        <th className="py-2 px-2">Age</th>
                        <th className="py-2 px-2">Base / Dyn / Pot Est.</th>
                        <th className="py-2 px-2">Energy / ACWR</th>
                        <th className="py-2 px-2">Development Plan</th>
                        <th className="py-2 px-2">Tech ★ Slot</th>
                        <th className="py-2 px-2">2nd Pos (28d)</th>
                        <th className="py-2 pl-2 text-right">U21 Res</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {sortedRoster.map((p) => {
                        const wl = p.workload ?? createInitialPlayerWorkload(p);
                        const focus = p.trainingFocus ?? createInitialPlayerTrainingFocus(p);
                        const activePlan = getDevelopmentPlanForPlayer(p);
                        const posPlans = getDevelopmentPlansForPosition(p.primaryPosition);
                        const headEst = computeDepartmentHeadCoachEstimate(
                          club.coachingStaff,
                          p,
                          clubPlayers
                        );
                        const dynBreakdown = computeDynamicOvrBreakdown(p);
                        const starMeta = getDatapackStarRating(p.baselineOvr);
                        const fatigueMeta = getDatapackFatigueSummary(p.fitness);
                        const baseXpPct = Math.max(
                          4,
                          Math.min(100, Math.round((p.growthProgress ?? 0) * 100))
                        );
                        const techTrain = focus.technicalStarTraining;
                        const availableTrainPos = TRAINABLE_POSITIONS.filter(
                          (pos) =>
                            pos !== p.primaryPosition && !p.secondaryPositions.includes(pos)
                        );
                        const canTrainSecPos =
                          p.primaryPosition !== 'GK' &&
                          p.secondaryPositions.length < 6 &&
                          availableTrainPos.length > 0;
                        return (
                          <tr key={p.id} className="hover:bg-white/[0.03]">
                            <td className="py-2 pr-2">
                              <button
                                type="button"
                                onClick={() => onInspectPlayer(p)}
                                className="font-bold text-white hover:text-white text-left"
                              >
                                {p.firstName} {p.lastName}
                              </button>
                              <div className="text-[10px] text-slate-400">
                                {headEst.squadRank} • {p.growthProfile}
                              </div>
                              {p.injuredWeeks > 0 && (
                                <span className="inline-block mt-0.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                                  {p.injuryCategory ?? 'Inj'} {p.injuredDays ?? p.injuredWeeks * 7}d
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClasses(
                                  p.primaryPosition
                                )}`}
                              >
                                {p.primaryPosition}
                              </span>
                            </td>
                            <td className="py-2 px-2 font-mono-num text-slate-300">{p.age}</td>
                            <td className="py-2 px-2">
                              <div className="flex items-center gap-1.5 font-mono-num">
                                <span className="font-bold text-white">{p.baselineOvr}</span>
                                <span className="text-[9.5px] font-bold text-amber-300">
                                  {starMeta.label}
                                </span>
                                <span
                                  className={`text-[10px] font-bold ${
                                    p.dynamicOvrMod > 0
                                      ? 'text-emerald-400'
                                      : p.dynamicOvrMod < 0
                                        ? 'text-rose-400'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {p.dynamicOvrMod >= 0 ? `+${p.dynamicOvrMod}` : p.dynamicOvrMod}
                                </span>
                                <span className="text-slate-500">/</span>
                                <span className="text-[11px] font-bold text-cyan-300">
                                  {headEst.exactKnown
                                    ? headEst.estimatedPotMax
                                    : `${headEst.estimatedPotMin}-${headEst.estimatedPotMax}`}
                                </span>
                              </div>
                              <div className="mt-1 w-24 h-1 rounded-full bg-white/10 overflow-hidden">
                                <div className="h-full bg-white" style={{ width: `${baseXpPct}%` }} />
                              </div>
                              <div className="mt-0.5 text-[9.5px] font-mono-num text-slate-400">
                                F:{dynBreakdown.formDelta >= 0 ? `+${dynBreakdown.formDelta}` : dynBreakdown.formDelta}{' '}
                                M:{dynBreakdown.moraleDelta >= 0 ? `+${dynBreakdown.moraleDelta}` : dynBreakdown.moraleDelta}{' '}
                                Fit:{dynBreakdown.fitnessDelta >= 0 ? `+${dynBreakdown.fitnessDelta}` : dynBreakdown.fitnessDelta}
                              </div>
                            </td>
                            <td className="py-2 px-2">
                              <div className="font-mono-num font-bold text-white flex items-center gap-1.5">
                                <span>
                                  {Math.round(p.fitness)}%{' '}
                                  <span className="text-[10px] text-cyan-300 font-normal">
                                    ({Math.round(p.sharpness)}%)
                                  </span>
                                </span>
                                <span
                                  className={`rounded px-1 py-0.2 text-[9px] font-bold ${
                                    fatigueMeta.band === 'peak'
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : fatigueMeta.band === 'fit'
                                        ? 'bg-cyan-500/20 text-cyan-300'
                                        : 'bg-amber-500/20 text-amber-300'
                                  }`}
                                >
                                  {fatigueMeta.label} {fatigueMeta.eventPct}%
                                </span>
                              </div>
                              <span
                                className={`mt-0.5 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9.5px] font-bold font-mono-num ${getAcwrBadgeClasses(
                                  wl.acwrZone
                                )}`}
                              >
                                {wl.acwr.toFixed(2)} • {getAcwrLabel(wl.acwrZone)}
                              </span>
                            </td>
                            <td className="py-2 px-2">
                              <select
                                value={activePlan.id}
                                onChange={(e) => onUpdateDevelopmentPlan?.(p.id, e.target.value)}
                                className="rounded border border-white/15 bg-black/40 px-2 py-1 text-[11px] font-semibold text-white outline-none max-w-[165px]"
                              >
                                {posPlans.map((pl) => (
                                  <option key={pl.id} value={pl.id} className="bg-slate-900 text-white">
                                    {pl.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-2">
                              <select
                                value={techTrain?.target ?? 'NONE'}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const nextTarget =
                                    val === 'WEAK_FOOT' || val === 'SKILL_MOVES' ? val : null;
                                  const res = onStartTechnicalStarTraining?.(p.id, nextTarget);
                                  if (res && !res.ok && onNotify) onNotify(res.message);
                                }}
                                className="rounded border border-white/15 bg-black/40 px-1.5 py-1 text-[10.5px] text-white outline-none"
                              >
                                <option value="NONE" className="bg-slate-900">
                                  Off (WF {p.weakFoot}★ / SM {p.skillMoves}★)
                                </option>
                                <option value="WEAK_FOOT" className="bg-slate-900">
                                  WF +1★ (Max +{TECHNICAL_STAR_UPGRADE_CONFIG.maxDeltaFromNative})
                                </option>
                                <option value="SKILL_MOVES" className="bg-slate-900">
                                  SM +1★ (Max +{TECHNICAL_STAR_UPGRADE_CONFIG.maxDeltaFromNative})
                                </option>
                              </select>
                              {techTrain && (
                                <div className="mt-1 flex items-center gap-1.5 text-[9.5px] font-mono-num text-amber-300">
                                  <span>
                                    {Math.min(100, Math.round((techTrain.currentXp / techTrain.requiredXp) * 100))}%
                                  </span>
                                  <div className="w-16 h-1 rounded-full bg-white/10 overflow-hidden">
                                    <div
                                      className="h-full bg-amber-400"
                                      style={{
                                        width: `${Math.min(100, Math.round((techTrain.currentXp / techTrain.requiredXp) * 100))}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2">
                              {focus.secondaryPosTraining ? (
                                <span className="inline-flex items-center gap-1 rounded bg-cyan-500/20 border border-cyan-500/40 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300 font-mono-num">
                                  {focus.secondaryPosTraining.targetPosition}{' '}
                                  {focus.secondaryPosTraining.daysCompleted}/
                                  {focus.secondaryPosTraining.targetDays}d
                                </span>
                              ) : canTrainSecPos ? (
                                <select
                                  value=""
                                  onChange={(e) => {
                                    const pos = e.target.value as Position;
                                    if (!pos) return;
                                    onUpdatePlayerTrainingFocus?.(p.id, {
                                      secondaryPosTraining: {
                                        targetPosition: pos,
                                        daysCompleted: 0,
                                        targetDays: 28,
                                      },
                                    });
                                  }}
                                  className="rounded border border-white/15 bg-black/40 px-1.5 py-1 text-[11px] text-slate-300 outline-none"
                                >
                                  <option value="">+ Add ({p.secondaryPositions.length}/6)</option>
                                  {availableTrainPos.map((pos) => (
                                    <option key={pos} value={pos} className="bg-slate-900 text-white">
                                      Train {pos}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-[10px] text-slate-500">
                                  {p.secondaryPositions.length}/6
                                </span>
                              )}
                            </td>
                            <td className="py-2 pl-2 text-right">
                              {p.age >= 18 && p.age <= 21 ? (
                                <button
                                  type="button"
                                  onClick={() => onToggleU21Reserve?.(p.id)}
                                  className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                                    p.u21Reserve
                                      ? 'border-white bg-white/20 text-white'
                                      : 'border-white/15 bg-black/25 text-slate-400'
                                  }`}
                                >
                                  {p.u21Reserve ? 'Active' : 'Off'}
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-500">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ============================================================ */}
          {/* TAB 4B: COACHING STAFF MARKET, DDM RATINGS & FM WORKLOAD   */}
          {/* ============================================================ */}
          {activeSubTab === 'staff' && (() => {
            const staff = club.coachingStaff;
            const coaches = staff?.coaches ?? [];
            const maxSlots = staff?.maxSlots ?? 12;
            const effects = computeCoachTacticalEffects(club, clubPlayers);
            const expansion = staff ? getBoardStaffExpansionInfo(staff) : null;
            const weeklyWage = coaches.reduce((s, c) => s + c.weeklySalary, 0);
            const market = (state.coachMarket ?? []).filter(
              (c) => staffDeptFilter === 'ALL' || c.department === staffDeptFilter
            );
            const depts: CoachDepartment[] = ['GK', 'DEF', 'MID', 'ATT'];

            return (
              <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                {/* Top Summary Strip + 4 Department Workload Cards */}
                <div className="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5">
                  <div className="lg:col-span-4 pb-panel p-3 flex flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Coaching Staff
                        </div>
                        <div className="font-display text-lg font-extrabold text-white">
                          {coaches.length} / {maxSlots} Slots
                        </div>
                      </div>
                      {expansion?.canExpand && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = onExpandCoachingSlots?.();
                            if (res && onNotify) onNotify(res.message);
                          }}
                          className="rounded-lg border border-white/50 bg-white/15 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-white/25"
                        >
                          Board Expand +{expansion.nextMaxSlots - maxSlots} ({formatMoney(expansion.cost)})
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1 border-t border-white/10">
                      <span>Vision: <strong className="text-emerald-300">{TACTICAL_VISIONS_META[effects.derivedVision].label}</strong></span>
                      <span className="font-mono-num">Wages: <strong className="text-white">{formatMoney(weeklyWage)}/wk</strong></span>
                    </div>
                  </div>

                  <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {depts.map((dept) => {
                      const wl = effects.deptWorkload[dept];
                      const deptCoaches = coaches.filter((c) => c.department === dept);
                      const head = deptCoaches.find((c) => c.isHeadCoach);
                      const achievedStars = Math.round(
                        deptCoaches.reduce((s, c) => s + c.starRating, 0)
                      );
                      const idealStars = dept === 'GK' ? 8 : 15;
                      const bestKnowledge = deptCoaches.some(
                        (c) => c.tacticalKnowledge[effects.derivedVision] === 'GOLD'
                      )
                        ? 'Expert'
                        : deptCoaches.some(
                              (c) => c.tacticalKnowledge[effects.derivedVision] === 'SILVER'
                            )
                          ? 'Accomplished'
                          : 'Novice';
                      const statusCls =
                        wl.status === 'LIGHT'
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                          : wl.status === 'MEDIUM'
                            ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                            : 'border-rose-400/40 bg-rose-500/15 text-rose-300';
                      return (
                        <div key={dept} className="pb-panel p-2.5 flex flex-col justify-between gap-1">
                          <div className="flex items-center justify-between">
                            <span className="font-display text-sm font-extrabold text-white">{dept}</span>
                            <span className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${statusCls}`}>
                              {wl.status} ({Math.round(wl.trainingEfficiencyMult * 100)}%)
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-200 font-semibold truncate">
                            {head ? `${head.name} (${head.starRating.toFixed(1)}★)` : 'No Head Coach'}
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono-num">
                            <span>★ {achievedStars}/{idealStars} • {bestKnowledge}</span>
                            <span className="text-white">+{effects.deptAttributeBonus[dept].toFixed(1)} OVR</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Main 2-Column Scrollable Grid: My Staff vs Weekly Market */}
                <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
                  <div className="lg:col-span-6 pb-panel p-3 flex flex-col min-h-0">
                    <div className="shrink-0 flex items-center justify-between mb-2">
                      <h3 className="font-display text-base font-bold uppercase text-white">
                        Active Club Coaches
                      </h3>
                      <span className="text-[10.5px] text-slate-400">
                        Role Mastery Speed: <strong className="text-cyan-300">{effects.roleMasterySpeedMult.toFixed(2)}x</strong>
                      </span>
                    </div>
                    <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
                      {coaches.map((c) => {
                        const knowledgeTier = c.tacticalKnowledge[effects.derivedVision] ?? 'BRONZE';
                        const knowledgeCls =
                          knowledgeTier === 'GOLD'
                            ? 'border-amber-300/60 bg-amber-400/20 text-amber-200'
                            : knowledgeTier === 'SILVER'
                              ? 'border-slate-300/50 bg-slate-400/20 text-slate-200'
                              : 'border-orange-400/40 bg-orange-900/25 text-orange-200';
                        return (
                          <div
                            key={c.id}
                            className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  {c.department}
                                </span>
                                {c.isHeadCoach && (
                                  <span className="rounded bg-white/20 border border-white/40 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                                    HEAD
                                  </span>
                                )}
                                <span className="font-bold text-xs text-white truncate">{c.name}</span>
                                <span className="text-[11px] font-mono-num font-bold text-amber-300">
                                  {c.starRating.toFixed(1)}★
                                </span>
                                <span className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${knowledgeCls}`}>
                                  {knowledgeTier}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">
                                Tech {c.attributes.departmentCoaching} • DDM {c.attributes.determination}/{c.attributes.discipline}/{c.attributes.motivating} • Cap {c.workloadCapacityPlayers}pl • {formatMoney(c.weeklySalary)}/wk
                              </div>
                            </div>
                            <div className="shrink-0 flex items-center gap-1.5">
                              {!c.isHeadCoach && (
                                <button
                                  type="button"
                                  onClick={() => onSetDepartmentHeadCoach?.(c.id)}
                                  className="rounded border border-cyan-400/40 bg-cyan-500/15 px-2 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25"
                                >
                                  Set Head
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const res = onReleaseCoach?.(c.id);
                                  if (res && onNotify) onNotify(res.message);
                                }}
                                className="rounded border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/25"
                              >
                                Release
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="lg:col-span-6 pb-panel p-3 flex flex-col min-h-0">
                    <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 mb-2">
                      <h3 className="font-display text-base font-bold uppercase text-white">
                        Weekly Coach Market
                      </h3>
                      <div className="flex items-center gap-1">
                        {(['ALL', 'GK', 'DEF', 'MID', 'ATT'] as const).map((df) => (
                          <button
                            key={df}
                            type="button"
                            onClick={() => setStaffDeptFilter(df)}
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              staffDeptFilter === df
                                ? 'bg-white text-slate-950'
                                : 'bg-black/30 border border-white/10 text-slate-300'
                            }`}
                          >
                            {df}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
                      {market.map((c) => {
                        const knowledgeTier = c.tacticalKnowledge[effects.derivedVision] ?? 'BRONZE';
                        return (
                          <div
                            key={c.id}
                            className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  {c.department}
                                </span>
                                <span className="font-bold text-xs text-white truncate">{c.name}</span>
                                <span className="text-[11px] font-mono-num font-bold text-amber-300">
                                  {c.starRating.toFixed(1)}★
                                </span>
                                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-200">
                                  {knowledgeTier}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">
                                {c.nationality} • Tech {c.attributes.departmentCoaching} • DDM {c.attributes.determination}/{c.attributes.discipline}/{c.attributes.motivating} • Fee {formatMoney(c.hireCost)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const res = onHireCoach?.(c.id);
                                if (res && onNotify) onNotify(res.message);
                              }}
                              className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-[#d8ff5e]"
                            >
                              Hire ({formatMoney(c.weeklySalary)}/w)
                            </button>
                          </div>
                        );
                      })}
                      {market.length === 0 && (
                        <div className="text-center text-xs text-slate-400 py-8">
                          No coaches matching filter this week. Advance to next Monday for market refresh.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ============================================================ */}
          {/* TAB 5: B / U23 SECOND TEAM & FIRST-TEAM PROMOTION PIPELINE  */}
          {/* ============================================================ */}
          {activeSubTab === 'reserve' && (() => {
            const reserveClub = club.reserveClubId ? state.clubs[club.reserveClubId] : undefined;
            if (!reserveClub) {
              const eligibility = canCreateReserveTeam(club, state.leagues);
              return (
                <div className="flex-1 min-h-0 flex items-center justify-center p-4">
                  <div className="max-w-xl w-full pb-panel-hero p-6 space-y-4 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 border border-white/40 text-white">
                      <Shield className="h-7 w-7" />
                    </div>
                    <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                      Establish B / U23 Second Team
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Clubs in the Top 5 European leagues (Italy, England, Spain, Germany, France) can
                      found a permanent B / U23 second team for{' '}
                      <strong className="text-white">{formatMoney(RESERVE_TEAM_CREATION_COST)}</strong>.
                      The squad joins your nation&apos;s lowest division, Youth Academy graduates report there first,
                      and you can sign players directly into it.
                    </p>

                    <div className="grid grid-cols-2 gap-3 text-xs text-left">
                      <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3">
                        <div className="text-slate-400">Target Division</div>
                        <div className="font-bold text-white mt-0.5">
                          {eligibility.targetLeague?.name ?? 'Top-5 Only'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3">
                        <div className="text-slate-400">Investment / Balance</div>
                        <div className="font-mono-num font-bold text-white mt-0.5">
                          €22.00M / {formatMoney(club.finances.balance)}
                        </div>
                      </div>
                    </div>

                    {!eligibility.eligible && eligibility.reason && (
                      <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                        {eligibility.reason}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={!eligibility.eligible || !onCreateReserveTeam}
                      onClick={() => {
                        const res = onCreateReserveTeam?.();
                        if (res) onNotify?.(res.message);
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-xs font-extrabold uppercase text-slate-950 hover:bg-[#d8ff66] disabled:opacity-40 transition"
                    >
                      <Plus className="h-4 w-4" />
                      Found B / U23 Team (€22.00M)
                    </button>
                  </div>
                </div>
              );
            }

            const reserveLeague = state.leagues.find((l) => l.id === reserveClub.leagueId);
            const reserveRank = reserveLeague
              ? reserveLeague.standings.findIndex((r) => r.clubId === reserveClub.id) + 1
              : 0;
            const reservePlayers = Object.values(state.players)
              .filter((p) => p.clubId === reserveClub.id)
              .sort((a, b) => b.baselineOvr - a.baselineOvr);
            const demotableFirstTeam = clubPlayers
              .filter((p) => !p.onLoanFromClubId)
              .sort((a, b) => a.baselineOvr - b.baselineOvr);

            return (
              <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                <div className="shrink-0 pb-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <ClubCrest club={reserveClub} size="md" />
                    <div>
                      <div className="font-display text-lg font-extrabold uppercase text-white">
                        {reserveClub.name}
                      </div>
                      <div className="text-xs text-slate-300">
                        {reserveLeague?.name ?? 'Reserve League'} • Rank #{reserveRank || '—'} •{' '}
                        <strong className="text-white">{reservePlayers.length} Players</strong>
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-cyan-200">
                    Academy prospects graduate here first • Promote directly anytime
                  </span>
                </div>

                <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
                  {/* B / U23 Roster */}
                  <div className="lg:col-span-7 pb-panel p-3 flex flex-col min-h-0">
                    <h3 className="shrink-0 font-display text-sm font-extrabold uppercase text-white mb-2">
                      {reserveClub.name} Squad (Promote to First Team)
                    </h3>
                    <div className="table-wrapper flex-1 min-h-0 overflow-y-auto">
                      <table className="data-table text-xs">
                        <thead>
                          <tr className="text-left text-slate-400 border-b border-white/10">
                            <th className="py-1.5 px-2">Player</th>
                            <th className="py-1.5 px-2">Pos</th>
                            <th className="py-1.5 px-2 text-right">Age</th>
                            <th className="py-1.5 px-2 text-right">OVR / POT</th>
                            <th className="py-1.5 px-2 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {reservePlayers.map((rp) => (
                            <tr key={rp.id} className="border-b border-white/[0.05] hover:bg-white/[0.03]">
                              <th className="py-1.5 px-2 text-left bg-inherit">
                                <button
                                  type="button"
                                  onClick={() => onInspectPlayer(rp)}
                                  className="inline-flex items-center gap-2 font-bold text-white hover:text-white"
                                >
                                  <PlayerAvatar player={rp} size="xs" />
                                  <span>{rp.firstName} {rp.lastName}</span>
                                </button>
                              </th>
                              <td className="py-1.5 px-2">
                                <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClasses(rp.primaryPosition)}`}>
                                  {rp.primaryPosition}
                                </span>
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono-num text-slate-300">{rp.age}</td>
                              <td className="py-1.5 px-2 text-right font-mono-num font-bold text-white">
                                {rp.baselineOvr} / {rp.potential}
                              </td>
                              <td className="py-1.5 px-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = onPromoteReservePlayer?.(rp.id);
                                    if (res) onNotify?.(res.message);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[10.5px] font-extrabold text-slate-950 hover:bg-[#d8ff66]"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                  Promote
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Send First-Team Player Down */}
                  <div className="lg:col-span-5 pb-panel p-3 flex flex-col min-h-0">
                    <h3 className="shrink-0 font-display text-sm font-extrabold uppercase text-white mb-2">
                      Assign First-Team Player to B / U23
                    </h3>
                    <div className="table-wrapper flex-1 min-h-0 overflow-y-auto">
                      <table className="data-table text-xs">
                        <thead>
                          <tr className="text-left text-slate-400 border-b border-white/10">
                            <th className="py-1.5 px-2">Player</th>
                            <th className="py-1.5 px-2 text-right">OVR</th>
                            <th className="py-1.5 px-2 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {demotableFirstTeam.map((fp) => (
                            <tr key={fp.id} className="border-b border-white/[0.05]">
                              <th className="py-1.5 px-2 text-left font-semibold text-white bg-inherit">
                                {fp.firstName} {fp.lastName}{' '}
                                <span className="text-[10px] text-slate-400">({fp.primaryPosition}, {fp.age}y)</span>
                              </th>
                              <td className="py-1.5 px-2 text-right font-mono-num font-bold text-slate-200">
                                {fp.baselineOvr}
                              </td>
                              <td className="py-1.5 px-2 text-right">
                                <button
                                  type="button"
                                  disabled={clubPlayers.length <= 14}
                                  onClick={() => {
                                    const res = onDemoteToReserve?.(fp.id);
                                    if (res) onNotify?.(res.message);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1 text-[10.5px] font-bold text-slate-200 hover:border-cyan-400 disabled:opacity-35"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                  Send Down
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </motion.div>
      </AnimatePresence>

      {/* Screen-Reader Drag-and-Drop Announcement Region */}
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* 60fps Floating Borderless Drag Ghost Overlay */}
      {activeDrag && state.players[activeDrag.playerId] && (() => {
        const gp = state.players[activeDrag.playerId];
        const ghostPos = gp.primaryPosition;
        return (
          <div
            ref={ghostRef}
            className="fc-drag-ghost pb-preserve-dark"
            style={{
              transform: `translate3d(${ghostPosRef.current.x - 52}px, ${ghostPosRef.current.y - 40}px, 0)`,
            }}
          >
            <div className="relative flex h-[54px] items-end justify-center">
              <span className="absolute left-0.5 bottom-1 z-10 text-[10px] font-extrabold uppercase text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.95)]">
                {ghostPos}
              </span>
              <PlayerAvatar player={gp} variant="cutout" size="card" />
              <span className="fc-ovr-mini-diamond absolute right-0 bottom-0.5 z-10">
                <span className="relative z-10 font-mono-num text-[14px] font-black text-white">
                  {gp.baselineOvr}
                </span>
              </span>
            </div>
            <div className="mt-[1px] mx-auto w-[74%] h-[3.5px] overflow-hidden rounded-full bg-black/50">
              <div
                className={`h-full ${getFitnessBarColor(gp.fitness)}`}
                style={{ width: `${Math.max(8, Math.round(gp.fitness))}%` }}
              />
            </div>
            <div className="mt-1 flex justify-center">
              <span className="rounded-full bg-white px-2.5 py-[1px] text-[10px] font-black uppercase tracking-wide text-slate-950 shadow-lg">
                {gp.lastName}
              </span>
            </div>
          </div>
        );
      })()}
      </>
      )}

      <UefaRegistrationModal
        open={uefaRegOpen}
        state={state}
        onClose={() => setUefaRegOpen(false)}
        onSubmitRegistration={onSubmitUefaRegistration}
      />
    </div>
  );
};
