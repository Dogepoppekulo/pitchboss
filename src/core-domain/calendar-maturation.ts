import {
  AdvanceCalendarInput,
  AdvanceStepResult,
  CalendarEvent,
  CalendarRng,
  CalendarSimClock,
  CalendarTickHook,
  advanceCalendarStep,
} from './calendar-sim';
import { computeDynamicOvrMod } from './growth';
import { InjuryCategory, Player } from './types';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

// ── 1. Multi-Stage Transfer Negotiations ────────────────────────────────────

export type NegotiationStage =
  | 'INITIAL_INTEREST'
  | 'CLUB_PERMISSION'
  | 'OFFER_COUNTEROFFER'
  | 'RIVAL_HIJACK'
  | 'DEADLINE_URGENCY'
  | 'SIGNED'
  | 'COLLAPSED';

export interface TransferNegotiationThread {
  id: string;
  playerId: string;
  playerName: string;
  counterpartyClubId: string;
  counterpartyClubName: string;
  direction: 'BUY' | 'SELL';
  stage: NegotiationStage;
  askingPrice: number;
  currentOffer: number;
  counterOffer?: number;
  rivalClubName?: string;
  rivalOffer?: number;
  deadlineDate: string;
  deadlineHour?: number;
  ticksInStage: number;
  stageDurationTicks: number;
  hijackChance: number; // 0..0.45
  patience: number; // 0..100
  collapseReason?: 'EXPIRED' | 'PATIENCE_EXHAUSTED' | 'OUTBID' | 'DEADLINE_EXPIRED';
}

const RIVAL_CLUB_POOL = [
  'Inter',
  'AC Milan',
  'Arsenal',
  'Bayern Munich',
  'Atlético Madrid',
  'PSG',
  'Borussia Dortmund',
] as const;

export function stepNegotiationsTick(
  negotiations: readonly TransferNegotiationThread[],
  clock: CalendarSimClock,
  rng: CalendarRng,
  isDeadlineHour: boolean
): { negotiations: TransferNegotiationThread[]; events: CalendarEvent[] } {
  const updated: TransferNegotiationThread[] = [];
  const events: CalendarEvent[] = [];

  for (const raw of negotiations) {
    if (raw.stage === 'SIGNED' || raw.stage === 'COLLAPSED') {
      updated.push({ ...raw });
      continue;
    }

    const n: TransferNegotiationThread = { ...raw };

    // Realistic deadline expiry check
    const dateExpired = clock.currentDate > n.deadlineDate;
    const hourExpired =
      isDeadlineHour &&
      clock.currentDate === n.deadlineDate &&
      ((n.deadlineHour !== undefined && clock.currentHour >= n.deadlineHour) ||
        clock.deadlineHoursRemaining === 0);

    if (dateExpired || hourExpired) {
      const collapsed: TransferNegotiationThread = {
        ...n,
        stage: 'COLLAPSED',
        collapseReason: 'EXPIRED',
      };
      updated.push(collapsed);
      events.push({
        id: `neg-exp-${n.id}-${clock.stepCounter}`,
        type: 'TRANSFER_NEGOTIATION_STAGE',
        priority: 'MEDIUM',
        date: clock.currentDate,
        hour: clock.currentHour,
        title: `Negotiation Expired: ${n.playerName}`,
        summary: `Talks with ${n.counterpartyClubName} collapsed after the deadline elapsed.`,
        requiresStop: false,
        entityId: n.id,
        quickAction: {
          id: `qa-neg-exp-${n.id}`,
          label: 'Open Transfers',
          targetScreen: 'transfers',
          actionType: 'RESPOND_NEGOTIATION',
          entityId: n.id,
        },
        metadata: { stage: 'COLLAPSED', outcome: 'EXPIRED', playerId: n.playerId },
      });
      continue;
    }

    const nextTicks = n.ticksInStage + 1;
    const duration = Math.max(1, n.stageDurationTicks);
    if (nextTicks < duration) {
      updated.push({ ...n, ticksInStage: nextTicks });
      continue;
    }

    // Advance stage cleanly
    if (n.stage === 'INITIAL_INTEREST') {
      const nextThread: TransferNegotiationThread = {
        ...n,
        stage: 'CLUB_PERMISSION',
        ticksInStage: 0,
      };
      updated.push(nextThread);
      events.push({
        id: `neg-perm-${n.id}-${clock.stepCounter}`,
        type: 'TRANSFER_NEGOTIATION_STAGE',
        priority: 'MEDIUM',
        date: clock.currentDate,
        hour: clock.currentHour,
        title: `Permission Granted: ${n.playerName}`,
        summary: `${n.counterpartyClubName} authorized direct contract talks.`,
        requiresStop: false,
        entityId: n.id,
        quickAction: {
          id: `qa-neg-perm-${n.id}`,
          label: 'Negotiate',
          targetScreen: 'transfers',
          actionType: 'RESPOND_NEGOTIATION',
          entityId: n.id,
        },
        metadata: { stage: 'CLUB_PERMISSION', playerId: n.playerId },
      });
      continue;
    }

    if (n.stage === 'CLUB_PERMISSION') {
      const counterFactor = 0.98 + rng.nextFloat() * 0.08;
      const counterOffer = Math.max(
        100_000,
        Math.round((n.askingPrice * counterFactor) / 50_000) * 50_000
      );
      const nextThread: TransferNegotiationThread = {
        ...n,
        stage: 'OFFER_COUNTEROFFER',
        counterOffer,
        ticksInStage: 0,
      };
      updated.push(nextThread);

      const isIncomingSell = n.direction === 'SELL';
      events.push({
        id: `neg-offer-${n.id}-${clock.stepCounter}`,
        type: isIncomingSell ? 'TRANSFER_OFFER_RECEIVED' : 'TRANSFER_NEGOTIATION_STAGE',
        priority: isIncomingSell ? 'HIGH' : 'MEDIUM',
        date: clock.currentDate,
        hour: clock.currentHour,
        title: isIncomingSell
          ? `Offer Received: ${n.playerName}`
          : `Counter-Offer: ${n.playerName}`,
        summary: isIncomingSell
          ? `${n.counterpartyClubName} tabled €${(n.currentOffer / 1_000_000).toFixed(1)}M.`
          : `${n.counterpartyClubName} requested €${(counterOffer / 1_000_000).toFixed(1)}M.`,
        requiresStop: isIncomingSell,
        entityId: n.id,
        quickAction: {
          id: `qa-neg-offer-${n.id}`,
          label: isIncomingSell ? 'Review Offer' : 'Respond Counter',
          targetScreen: 'transfers',
          actionType: isIncomingSell ? 'REVIEW_OFFER' : 'RESPOND_NEGOTIATION',
          entityId: n.id,
        },
        metadata: {
          stage: 'OFFER_COUNTEROFFER',
          counterOffer,
          playerId: n.playerId,
        },
      });
      continue;
    }

    if (n.stage === 'OFFER_COUNTEROFFER') {
      const clampedHijack = clamp(n.hijackChance, 0, 0.45);
      if (isDeadlineHour && clock.deadlineHoursRemaining <= 3) {
        const nextThread: TransferNegotiationThread = {
          ...n,
          stage: 'DEADLINE_URGENCY',
          ticksInStage: 0,
        };
        updated.push(nextThread);
        events.push({
          id: `neg-dl-${n.id}-${clock.stepCounter}`,
          type: 'TRANSFER_NEGOTIATION_STAGE',
          priority: 'HIGH',
          date: clock.currentDate,
          hour: clock.currentHour,
          title: `Deadline Urgency: ${n.playerName}`,
          summary: `Final ${clock.deadlineHoursRemaining}h remaining to finalize terms with ${n.counterpartyClubName}.`,
          requiresStop: true,
          entityId: n.id,
          quickAction: {
            id: `qa-neg-dl-${n.id}`,
            label: 'Finalize Deal',
            targetScreen: 'transfers',
            actionType: 'RESPOND_NEGOTIATION',
            entityId: n.id,
          },
          metadata: {
            stage: 'DEADLINE_URGENCY',
            hoursRemaining: clock.deadlineHoursRemaining,
            playerId: n.playerId,
          },
        });
        continue;
      }

      if (rng.chance(clampedHijack)) {
        const rivalClubName = n.rivalClubName ?? rng.pick(RIVAL_CLUB_POOL);
        const rivalOffer =
          Math.round((Math.max(n.currentOffer, n.askingPrice) * (1.06 + rng.nextFloat() * 0.08)) / 50_000) *
          50_000;
        const nextThread: TransferNegotiationThread = {
          ...n,
          stage: 'RIVAL_HIJACK',
          rivalClubName,
          rivalOffer,
          ticksInStage: 0,
        };
        updated.push(nextThread);
        events.push({
          id: `neg-hijack-${n.id}-${clock.stepCounter}`,
          type: 'RIVAL_CLUB_HIJACK',
          priority: 'HIGH',
          date: clock.currentDate,
          hour: clock.currentHour,
          title: `Rival Hijack: ${n.playerName}`,
          summary: `${rivalClubName} entered with €${(rivalOffer / 1_000_000).toFixed(1)}M!`,
          requiresStop: true,
          entityId: n.id,
          quickAction: {
            id: `qa-neg-hijack-${n.id}`,
            label: 'Counter Hijack',
            targetScreen: 'transfers',
            actionType: 'COUNTER_HIJACK',
            entityId: n.id,
          },
          metadata: {
            stage: 'RIVAL_HIJACK',
            rivalClubName,
            rivalOffer,
            playerId: n.playerId,
          },
        });
        continue;
      }

      const targetPrice = n.counterOffer ?? n.askingPrice;
      if (n.currentOffer >= targetPrice * 0.96) {
        const signed: TransferNegotiationThread = {
          ...n,
          stage: 'SIGNED',
          ticksInStage: 0,
        };
        updated.push(signed);
        events.push({
          id: `neg-sign-${n.id}-${clock.stepCounter}`,
          type: 'TRANSFER_NEGOTIATION_STAGE',
          priority: 'HIGH',
          date: clock.currentDate,
          hour: clock.currentHour,
          title: `Deal Agreed: ${n.playerName}`,
          summary: `Transfer completed with ${n.counterpartyClubName} for €${(n.currentOffer / 1_000_000).toFixed(1)}M.`,
          requiresStop: false,
          entityId: n.id,
          quickAction: {
            id: `qa-neg-sign-${n.id}`,
            label: 'View Transfer',
            targetScreen: 'transfers',
            actionType: 'RESPOND_NEGOTIATION',
            entityId: n.id,
          },
          metadata: { stage: 'SIGNED', outcome: 'SIGNED', playerId: n.playerId },
        });
        continue;
      }

      const nextPatience = clamp(n.patience - 25, 0, 100);
      if (nextPatience <= 0) {
        updated.push({
          ...n,
          stage: 'COLLAPSED',
          patience: 0,
          ticksInStage: 0,
          collapseReason: 'PATIENCE_EXHAUSTED',
        });
        events.push({
          id: `neg-col-${n.id}-${clock.stepCounter}`,
          type: 'TRANSFER_NEGOTIATION_STAGE',
          priority: 'MEDIUM',
          date: clock.currentDate,
          hour: clock.currentHour,
          title: `Talks Collapsed: ${n.playerName}`,
          summary: `${n.counterpartyClubName} walked away after negotiations stalled.`,
          requiresStop: false,
          entityId: n.id,
          metadata: {
            stage: 'COLLAPSED',
            outcome: 'PATIENCE_EXHAUSTED',
            playerId: n.playerId,
          },
        });
      } else {
        const softenedCounter = Math.max(
          n.currentOffer,
          Math.round((targetPrice * 0.97) / 50_000) * 50_000
        );
        updated.push({
          ...n,
          patience: nextPatience,
          counterOffer: softenedCounter,
          ticksInStage: 0,
        });
        events.push({
          id: `neg-cnt-${n.id}-${clock.stepCounter}`,
          type: 'TRANSFER_NEGOTIATION_STAGE',
          priority: 'MEDIUM',
          date: clock.currentDate,
          hour: clock.currentHour,
          title: `Updated Counter: ${n.playerName}`,
          summary: `${n.counterpartyClubName} countered at €${(softenedCounter / 1_000_000).toFixed(1)}M.`,
          requiresStop: false,
          entityId: n.id,
          metadata: {
            stage: 'OFFER_COUNTEROFFER',
            counterOffer: softenedCounter,
            patience: nextPatience,
            playerId: n.playerId,
          },
        });
      }
      continue;
    }

    if (n.stage === 'RIVAL_HIJACK' || n.stage === 'DEADLINE_URGENCY') {
      const threshold = n.rivalOffer ?? n.counterOffer ?? n.askingPrice;
      if (n.currentOffer >= threshold) {
        updated.push({
          ...n,
          stage: 'SIGNED',
          ticksInStage: 0,
        });
        events.push({
          id: `neg-win-${n.id}-${clock.stepCounter}`,
          type: 'TRANSFER_NEGOTIATION_STAGE',
          priority: 'HIGH',
          date: clock.currentDate,
          hour: clock.currentHour,
          title: `Signed: ${n.playerName}`,
          summary: `Matched threshold (€${(n.currentOffer / 1_000_000).toFixed(1)}M) and completed signing.`,
          requiresStop: false,
          entityId: n.id,
          metadata: { stage: 'SIGNED', outcome: 'SIGNED', playerId: n.playerId },
        });
      } else {
        const outcome = n.stage === 'RIVAL_HIJACK' ? 'OUTBID' : 'DEADLINE_EXPIRED';
        updated.push({
          ...n,
          stage: 'COLLAPSED',
          ticksInStage: 0,
          collapseReason: outcome,
        });
        events.push({
          id: `neg-lost-${n.id}-${clock.stepCounter}`,
          type: 'TRANSFER_NEGOTIATION_STAGE',
          priority: 'MEDIUM',
          date: clock.currentDate,
          hour: clock.currentHour,
          title: `Deal Lost: ${n.playerName}`,
          summary:
            outcome === 'OUTBID'
              ? `${n.rivalClubName ?? 'Rival club'} won the race for ${n.playerName}.`
              : `Deadline urgency expired without matching ${n.counterpartyClubName}'s valuation.`,
          requiresStop: false,
          entityId: n.id,
          metadata: { stage: 'COLLAPSED', outcome, playerId: n.playerId },
        });
      }
    }
  }

  return { negotiations: updated, events };
}

// ── 2. Progressive 4-Stage Scouting ─────────────────────────────────────────

export interface ScoutTacticalFitReport {
  fitScore: number; // 0..100
  roleSuitability: 'IDEAL' | 'GOOD' | 'ADAPTABLE' | 'POOR';
}

export interface ScoutPotentialArchetypeReport {
  potentialMin: number;
  potentialMax: number;
  archetype: string;
}

export interface ScoutEconomicFeasibilityReport {
  estimatedFeeMin: number;
  estimatedFeeMax: number;
  estimatedWageWeekly: number;
  affordability: 'AFFORDABLE' | 'STRETCH' | 'OVER_BUDGET';
}

export interface ScoutAvailabilityReport {
  willingnessScore: number; // 0..100
  status: 'EAGER' | 'OPEN' | 'HESITANT' | 'UNWILLING';
}

export interface ScoutAssignmentState {
  id: string;
  scoutId: string;
  targetPlayerId: string;
  targetPlayerName: string;
  trueOvr: number;
  truePotential: number;
  trueXtv: number;
  trueWageWeekly: number;
  tacticalFitBase: number; // 0..100
  archetypeLabel: string;
  willingnessBase: number; // 0..100
  scoutExperience: 1 | 2 | 3 | 4 | 5;
  scoutJudgement: 1 | 2 | 3 | 4 | 5;
  progress: number; // 0..100
  unlockedStage: 0 | 1 | 2 | 3 | 4;
  rushOnDeadlineDay?: boolean;
  tacticalFit?: ScoutTacticalFitReport;
  potentialArchetype?: ScoutPotentialArchetypeReport;
  economicFeasibility?: ScoutEconomicFeasibilityReport;
  playerAvailability?: ScoutAvailabilityReport;
}

export function stepScoutingTick(
  assignments: readonly ScoutAssignmentState[],
  clubBudget: number,
  clock: CalendarSimClock,
  rng: CalendarRng,
  isDeadlineHour: boolean
): { scoutAssignments: ScoutAssignmentState[]; events: CalendarEvent[] } {
  const updated: ScoutAssignmentState[] = [];
  const events: CalendarEvent[] = [];

  for (const raw of assignments) {
    if (raw.unlockedStage >= 4 && raw.progress >= 100) {
      updated.push({ ...raw });
      continue;
    }

    if (isDeadlineHour && !raw.rushOnDeadlineDay) {
      updated.push({ ...raw });
      continue;
    }

    const exp = clamp(raw.scoutExperience, 1, 5);
    const jud = clamp(raw.scoutJudgement, 1, 5);
    const gain = isDeadlineHour ? 8 + exp * 3 : 10 + exp * 4;
    const nextProgress = clamp(raw.progress + gain, 0, 100);
    let nextStage = raw.unlockedStage;
    let nextItem: ScoutAssignmentState = {
      ...raw,
      progress: nextProgress,
    };

    const emitStage = (stageNum: 1 | 2 | 3 | 4, summary: string) => {
      events.push({
        id: `scout-s${stageNum}-${raw.id}-${clock.stepCounter}`,
        type: 'SCOUT_REPORT_STAGE',
        priority: 'MEDIUM',
        date: clock.currentDate,
        hour: clock.currentHour,
        title: `Scout Stage ${stageNum}/4: ${raw.targetPlayerName}`,
        summary,
        requiresStop: false,
        entityId: raw.targetPlayerId,
        quickAction: {
          id: `qa-scout-${raw.id}-s${stageNum}`,
          label: 'View Scout Report',
          targetScreen: 'transfers',
          actionType: 'VIEW_SCOUT_REPORT',
          entityId: raw.targetPlayerId,
        },
        metadata: {
          assignmentId: raw.id,
          stage: stageNum,
          progress: nextProgress,
        },
      });
    };

    if (nextProgress >= 25 && nextStage < 1) {
      nextStage = 1;
      const noise = Math.round((rng.nextFloat() - 0.5) * (6 - jud) * 2);
      const fitScore = clamp(Math.round(raw.tacticalFitBase + noise), 25, 99);
      const roleSuitability: ScoutTacticalFitReport['roleSuitability'] =
        fitScore >= 82
          ? 'IDEAL'
          : fitScore >= 68
            ? 'GOOD'
            : fitScore >= 52
              ? 'ADAPTABLE'
              : 'POOR';
      nextItem.tacticalFit = { fitScore, roleSuitability };
      emitStage(1, `Tactical fit assessed: ${fitScore}/100 (${roleSuitability}).`);
    }

    if (nextProgress >= 50 && nextStage < 2) {
      nextStage = 2;
      const spread = Math.max(1, 6 - jud) * 2;
      const potMin = clamp(Math.round(raw.truePotential - spread), raw.trueOvr, 99);
      const potMax = clamp(Math.round(raw.truePotential + spread), potMin, 99);
      nextItem.potentialArchetype = {
        potentialMin: potMin,
        potentialMax: potMax,
        archetype: raw.archetypeLabel,
      };
      emitStage(2, `Potential ${potMin}-${potMax} (${raw.archetypeLabel}).`);
    }

    if (nextProgress >= 75 && nextStage < 3) {
      nextStage = 3;
      const feeBand = Math.max(0.06, (6 - jud) * 0.04);
      const estMin = Math.max(100_000, Math.round((raw.trueXtv * (1 - feeBand)) / 50_000) * 50_000);
      const estMax = Math.max(estMin, Math.round((raw.trueXtv * (1 + feeBand)) / 50_000) * 50_000);
      const estWage = Math.max(500, Math.round(raw.trueWageWeekly / 500) * 500);
      const affordability: ScoutEconomicFeasibilityReport['affordability'] =
        estMax <= clubBudget * 0.75
          ? 'AFFORDABLE'
          : estMin <= clubBudget
            ? 'STRETCH'
            : 'OVER_BUDGET';
      nextItem.economicFeasibility = {
        estimatedFeeMin: estMin,
        estimatedFeeMax: estMax,
        estimatedWageWeekly: estWage,
        affordability,
      };
      emitStage(
        3,
        `Valuation €${(estMin / 1_000_000).toFixed(1)}M-€${(estMax / 1_000_000).toFixed(1)}M (${affordability}).`
      );
    }

    if (nextProgress >= 100 && nextStage < 4) {
      nextStage = 4;
      const wNoise = Math.round((rng.nextFloat() - 0.5) * 6);
      const willingnessScore = clamp(Math.round(raw.willingnessBase + wNoise), 10, 99);
      const status: ScoutAvailabilityReport['status'] =
        willingnessScore >= 78
          ? 'EAGER'
          : willingnessScore >= 58
            ? 'OPEN'
            : willingnessScore >= 40
              ? 'HESITANT'
              : 'UNWILLING';
      nextItem.playerAvailability = { willingnessScore, status };
      emitStage(4, `Player availability: ${status} (${willingnessScore}/100).`);
    }

    nextItem.unlockedStage = nextStage;
    updated.push(nextItem);
  }

  return { scoutAssignments: updated, events };
}

// ── 3. Daily Match Fitness Recovery, Dynamic Form & Injury/Relapse ──────────

export type RecoveryMode = 'REST' | 'LIGHT' | 'NORMAL' | 'INTENSE';

export interface PlayerMedicalTracking {
  earlyReturnRequested?: boolean;
  postRecoveryDays?: number;
  relapseRiskPct?: number;
}

const RECOVERY_GAIN_BY_MODE: Record<RecoveryMode, number> = {
  REST: 8,
  LIGHT: 6,
  NORMAL: 4,
  INTENSE: 2,
};

function computeRelapseProbability(
  remainingDays: number,
  fitness: number,
  category?: InjuryCategory
): number {
  const daysFactor = clamp(remainingDays, 1, 21) * 0.015;
  const fatigueFactor = Math.max(0, 78 - fitness) * 0.008;
  const catFactor = category === 'Muscular' ? 0.08 : category === 'Traumatic' ? 0.05 : 0.03;
  return clamp(0.18 + daysFactor + fatigueFactor + catFactor, 0.18, 0.55);
}

export function stepFitnessAndMedicalTick(
  players: Record<string, Player>,
  medicalTracking: Record<string, PlayerMedicalTracking>,
  recoveryMode: RecoveryMode,
  clock: CalendarSimClock,
  rng: CalendarRng
): {
  players: Record<string, Player>;
  medicalTracking: Record<string, PlayerMedicalTracking>;
  events: CalendarEvent[];
} {
  const nextPlayers: Record<string, Player> = {};
  const nextTracking: Record<string, PlayerMedicalTracking> = { ...medicalTracking };
  const events: CalendarEvent[] = [];

  const modeGain = RECOVERY_GAIN_BY_MODE[recoveryMode];

  for (const [pid, rawPlayer] of Object.entries(players)) {
    const tracking: PlayerMedicalTracking = { ...(medicalTracking[pid] ?? {}) };
    const currentDays = rawPlayer.injuredDays ?? rawPlayer.injuredWeeks * 7;
    const isInjured = rawPlayer.injuredWeeks > 0 || currentDays > 0;
    let p: Player = { ...rawPlayer };

    if (isInjured) {
      if (tracking.earlyReturnRequested) {
        const relapseProb = computeRelapseProbability(
          currentDays,
          p.fitness,
          p.injuryCategory
        );
        const relapsePct = Math.round(relapseProb * 100);
        tracking.relapseRiskPct = relapsePct;

        events.push({
          id: `relapse-risk-${pid}-${clock.stepCounter}`,
          type: 'RELAPSE_RISK',
          priority: 'HIGH',
          date: clock.currentDate,
          hour: clock.currentHour,
          title: `Relapse Risk: ${p.firstName} ${p.lastName}`,
          summary: `Early return carries a ${relapsePct}% setback probability.`,
          requiresStop: true,
          entityId: pid,
          quickAction: {
            id: `qa-relapse-${pid}`,
            label: 'Manage Squad',
            targetScreen: 'squad',
            actionType: 'MANAGE_INJURY',
            entityId: pid,
          },
          metadata: { playerId: pid, relapsePct },
        });

        if (rng.chance(relapseProb)) {
          const extraDays = rng.nextInt(10, 22);
          const totalDays = Math.max(1, currentDays) + extraDays;
          p = {
            ...p,
            injuredDays: totalDays,
            injuredWeeks: Math.ceil(totalDays / 7),
            fitness: clamp(p.fitness - 10, 30, 100),
            morale: clamp(p.morale - 4, 20, 100),
          };
          tracking.earlyReturnRequested = false;

          events.push({
            id: `relapse-inj-${pid}-${clock.stepCounter}`,
            type: 'INJURY_OCCURRED',
            priority: 'HIGH',
            date: clock.currentDate,
            hour: clock.currentHour,
            title: `Injury Relapse: ${p.firstName} ${p.lastName}`,
            summary: `Early return triggered a relapse (${totalDays} days out).`,
            requiresStop: true,
            entityId: pid,
            quickAction: {
              id: `qa-inj-${pid}`,
              label: 'Adjust Lineup',
              targetScreen: 'squad',
              actionType: 'MANAGE_INJURY',
              entityId: pid,
            },
            metadata: { playerId: pid, isRelapse: true, injuredDays: totalDays },
          });
        } else {
          p = {
            ...p,
            injuredDays: 0,
            injuredWeeks: 0,
            injuryType: undefined,
            injuryCategory: undefined,
            fitness: clamp(p.fitness + 2, 40, 100),
          };
          tracking.earlyReturnRequested = false;
          tracking.postRecoveryDays = 5;
        }
      } else {
        const remDays = Math.max(0, currentDays - 1);
        const remWeeks = remDays === 0 ? 0 : Math.ceil(remDays / 7);
        p = {
          ...p,
          injuredDays: remDays,
          injuredWeeks: remWeeks,
          injuryType: remDays === 0 ? undefined : p.injuryType,
          injuryCategory: remDays === 0 ? undefined : p.injuryCategory,
          fitness: clamp(p.fitness + 2, 38, 100),
          sharpness: clamp(Math.round(p.sharpness - 0.5), 40, 100),
        };
        if (remDays === 0) {
          tracking.postRecoveryDays = 5;
          tracking.relapseRiskPct = 12;
          events.push({
            id: `inj-rec-${pid}-${clock.stepCounter}`,
            type: 'INJURY_RECOVERED',
            priority: 'MEDIUM',
            date: clock.currentDate,
            hour: clock.currentHour,
            title: `Recovered: ${p.firstName} ${p.lastName}`,
            summary: `${p.firstName} ${p.lastName} has returned to full training.`,
            requiresStop: false,
            entityId: pid,
            metadata: { playerId: pid },
          });
        }
      }
    } else {
      const ageMod = p.age <= 22 ? 1 : p.age >= 32 ? -1 : 0;
      const nextFitness = clamp(p.fitness + modeGain + ageMod, 35, 100);
      const nextSharpness =
        p.sharpness < 84
          ? clamp(p.sharpness + 1, 40, 100)
          : p.sharpness > 90
            ? clamp(p.sharpness - 1, 40, 100)
            : p.sharpness;
      p = {
        ...p,
        fitness: nextFitness,
        sharpness: nextSharpness,
      };

      if ((tracking.postRecoveryDays ?? 0) > 0) {
        tracking.postRecoveryDays = Math.max(0, (tracking.postRecoveryDays ?? 0) - 1);
        if (tracking.earlyReturnRequested && nextFitness < 75) {
          const postProb = computeRelapseProbability(4, nextFitness, 'Muscular');
          tracking.relapseRiskPct = Math.round(postProb * 100);
          events.push({
            id: `post-relapse-risk-${pid}-${clock.stepCounter}`,
            type: 'RELAPSE_RISK',
            priority: 'HIGH',
            date: clock.currentDate,
            hour: clock.currentHour,
            title: `Post-Recovery Risk: ${p.firstName} ${p.lastName}`,
            summary: `Player pushed during post-recovery window (${tracking.relapseRiskPct}% risk).`,
            requiresStop: true,
            entityId: pid,
            metadata: { playerId: pid, relapsePct: tracking.relapseRiskPct },
          });
        }
      }

      if (recoveryMode === 'INTENSE' && nextFitness <= 54 && rng.chance(0.08)) {
        const injDays = rng.nextInt(7, 16);
        p = {
          ...p,
          injuredDays: injDays,
          injuredWeeks: Math.ceil(injDays / 7),
          injuryType: 'Hamstring Strain',
          injuryCategory: 'Muscular',
        };
        events.push({
          id: `overload-inj-${pid}-${clock.stepCounter}`,
          type: 'INJURY_OCCURRED',
          priority: 'HIGH',
          date: clock.currentDate,
          hour: clock.currentHour,
          title: `Training Injury: ${p.firstName} ${p.lastName}`,
          summary: `Muscular overload during intense session (${injDays} days out).`,
          requiresStop: true,
          entityId: pid,
          quickAction: {
            id: `qa-overload-${pid}`,
            label: 'Manage Squad',
            targetScreen: 'squad',
            actionType: 'MANAGE_INJURY',
            entityId: pid,
          },
          metadata: { playerId: pid, isRelapse: false, injuredDays: injDays },
        });
      }
    }

    // Strict invariant: baselineOvr NEVER changes during daily fitness/medical updates
    p.dynamicOvrMod = computeDynamicOvrMod(p);
    nextPlayers[pid] = p;
    nextTracking[pid] = tracking;
  }

  return { players: nextPlayers, medicalTracking: nextTracking, events };
}

// ── 4. Unexpected Club Events ───────────────────────────────────────────────

const CLUB_EVENT_TEMPLATES = [
  {
    code: 'SPONSOR_BONUS',
    type: 'UNEXPECTED_CLUB_EVENT' as const,
    title: 'Sponsor Performance Clause',
    summary: 'Commercial partner offered an unexpected mid-season visibility bonus.',
  },
  {
    code: 'LOCKER_ROOM_TENSION',
    type: 'UNEXPECTED_CLUB_EVENT' as const,
    title: 'Dressing Room Meeting',
    summary: 'Senior players requested a tactical rotation discussion.',
  },
  {
    code: 'TRAINING_FACILITY_ISSUE',
    type: 'UNEXPECTED_CLUB_EVENT' as const,
    title: 'Pitch Maintenance Alert',
    summary: 'Heavy weather damaged main training pitch; recovery schedule adjustment advised.',
  },
  {
    code: 'BOARD_EXPECTATION_REVIEW',
    type: 'BOARD_OBJECTIVE_ALERT' as const,
    title: 'Board Objective Review',
    summary: 'Club directors requested an update on league & cup progress.',
  },
  {
    code: 'ACADEMY_GEM_TIP',
    type: 'UNEXPECTED_CLUB_EVENT' as const,
    title: 'Academy Director Tip',
    summary: 'Youth staff flagged an emerging U17 prospect ready for fast-track monitoring.',
  },
] as const;

export function maybeTriggerUnexpectedClubEvent(
  clock: CalendarSimClock,
  rng: CalendarRng,
  dailyChance = 0.025
): CalendarEvent | null {
  const safeChance = clamp(dailyChance, 0, 1);
  if (safeChance <= 0 || !rng.chance(safeChance)) return null;
  const tpl = rng.pick(CLUB_EVENT_TEMPLATES);
  const id = `club-ev-${tpl.code}-${clock.currentDate}-${clock.stepCounter}`;
  return {
    id,
    type: tpl.type,
    priority: 'HIGH',
    date: clock.currentDate,
    hour: clock.currentHour,
    title: tpl.title,
    summary: tpl.summary,
    requiresStop: true,
    quickAction: {
      id: `qa-${id}`,
      label: tpl.type === 'BOARD_OBJECTIVE_ALERT' ? 'Review Board Alert' : 'Handle Event',
      targetScreen: 'notifications',
      actionType:
        tpl.type === 'BOARD_OBJECTIVE_ALERT' ? 'REVIEW_BOARD_ALERT' : 'HANDLE_CLUB_EVENT',
    },
    metadata: { eventCode: tpl.code },
  };
}

// ── 5. Unified Hooks & Convenience Wrapper ──────────────────────────────────

export interface CalendarMaturationState {
  players: Record<string, Player>;
  negotiations: TransferNegotiationThread[];
  scoutAssignments: ScoutAssignmentState[];
  medicalTracking: Record<string, PlayerMedicalTracking>;
  clubBudget: number;
  recoveryMode: RecoveryMode;
  unexpectedEventDailyChance?: number;
}

export const stepDailyMaturation: CalendarTickHook<CalendarMaturationState> = ({
  clock,
  rng,
  domainState,
}) => {
  const negRes = stepNegotiationsTick(domainState.negotiations, clock, rng, false);
  const scoutRes = stepScoutingTick(
    domainState.scoutAssignments,
    domainState.clubBudget,
    clock,
    rng,
    false
  );
  const medRes = stepFitnessAndMedicalTick(
    domainState.players,
    domainState.medicalTracking,
    domainState.recoveryMode,
    clock,
    rng
  );
  const clubEv = maybeTriggerUnexpectedClubEvent(
    clock,
    rng,
    domainState.unexpectedEventDailyChance ?? 0.025
  );

  return {
    domainState: {
      ...domainState,
      players: medRes.players,
      negotiations: negRes.negotiations,
      scoutAssignments: scoutRes.scoutAssignments,
      medicalTracking: medRes.medicalTracking,
    },
    events: [
      ...negRes.events,
      ...scoutRes.events,
      ...medRes.events,
      ...(clubEv ? [clubEv] : []),
    ],
  };
};

export const stepDeadlineHourMaturation: CalendarTickHook<CalendarMaturationState> = ({
  clock,
  rng,
  domainState,
}) => {
  const negRes = stepNegotiationsTick(domainState.negotiations, clock, rng, true);
  const scoutRes = stepScoutingTick(
    domainState.scoutAssignments,
    domainState.clubBudget,
    clock,
    rng,
    true
  );

  return {
    domainState: {
      ...domainState,
      negotiations: negRes.negotiations,
      scoutAssignments: scoutRes.scoutAssignments,
    },
    events: [...negRes.events, ...scoutRes.events],
  };
};

export function advanceCalendarWithMaturation(
  input: Omit<
    AdvanceCalendarInput<CalendarMaturationState>,
    'onDailyTick' | 'onDeadlineHourTick'
  > & { domainState: CalendarMaturationState }
): AdvanceStepResult<CalendarMaturationState> {
  return advanceCalendarStep<CalendarMaturationState>({
    ...input,
    onDailyTick: stepDailyMaturation,
    onDeadlineHourTick: stepDeadlineHourMaturation,
  });
}
