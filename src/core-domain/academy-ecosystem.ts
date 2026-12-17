import { maybeUnlockPlayStylePlus } from './playstyles';
import { getDivisionFirstTeamReadinessOvr } from './youth-scouting';
import {
  Club,
  League,
  Player,
  YouthAcademyState,
  YouthProspect,
  YouthRushResult,
  getPositionGroup,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rngInt(rngFloat: () => number, min: number, max: number): number {
  return Math.floor(rngFloat() * (max - min + 1)) + min;
}

function monthDiff(fromMonth: string, toMonth: string): number {
  const [fy, fm] = fromMonth.split('-').map(Number);
  const [ty, tm] = toMonth.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

/**
 * Simulates 1 weekly U18 / Primavera 11v11 league fixture (up to 34 matchweeks/season)
 * for Youth Academy prospects (ages 14-18) without impacting senior match fatigue.
 */
export function simulateWeeklyU18PrimaveraRound(
  academy: YouthAcademyState,
  club: Club,
  rngFloat: () => number
): YouthAcademyState {
  const mw = (academy.youthLeagueMatchweek ?? 0) + 1;
  if (mw > 34) {
    return academy;
  }

  const jcLevel = club.infrastructure.juniorCoachingLevel ?? club.infrastructure.youthLevel;
  const yfLevel = club.infrastructure.youthLevel;

  const updatedProspects: YouthProspect[] = academy.prospects.map((pr) => {
    const p = pr.player;
    const prevStats = pr.youthLeagueStats ?? {
      competition: 'U18_PRIMAVERA' as const,
      appearances: 0,
      starts: 0,
      minutes: 0,
      goals: 0,
      assists: 0,
      ratingSum: 0,
      avgRating: 0,
    };

    const started = rngFloat() < 0.78;
    const mins = started ? rngInt(rngFloat, 70, 90) : rngInt(rngFloat, 20, 45);
    const group = getPositionGroup(p.primaryPosition);
    const goalChance = group === 'FWD' ? 0.34 : group === 'MID' ? 0.14 : group === 'DEF' ? 0.04 : 0;
    const assistChance = group === 'MID' ? 0.24 : group === 'FWD' ? 0.18 : group === 'DEF' ? 0.06 : 0;
    const g = rngFloat() < goalChance ? (rngFloat() < 0.16 ? 2 : 1) : 0;
    const a = rngFloat() < assistChance ? 1 : 0;
    const matchRating = clamp(
      Math.round((6.2 + (p.baselineOvr - 52) * 0.03 + g * 0.65 + a * 0.4 + (rngFloat() - 0.35) * 0.9) * 10) /
        10,
      5.2,
      9.4
    );

    const nextApps = prevStats.appearances + 1;
    const nextRatingSum = Math.round((prevStats.ratingSum + matchRating) * 100) / 100;

    // 14-17 youth training + U18 physical conditioning gain (calibrated ~1-2 OVR/year inside academy)
    const xpGain =
      (mins / 90) *
      (0.032 + jcLevel * 0.004 + yfLevel * 0.003) *
      (matchRating >= 7.0 ? 1.15 : 0.9);
    const acc = (p.growthProgress ?? 0) + xpGain;
    let ovrGain = acc >= 1 && p.baselineOvr < p.potential - 3 ? 1 : 0;
    const nextProgress = Math.round((acc - ovrGain) * 100) / 100;
    const nextOvr = clamp(p.baselineOvr + ovrGain, 45, p.potential);
    const nextAttrs = { ...p.attributes };
    if (ovrGain > 0) {
      nextAttrs.pace = clamp(nextAttrs.pace + 1, 35, 95);
      nextAttrs.physical = clamp(nextAttrs.physical + 1, 35, 95);
      if (group === 'DEF' || group === 'GK') {
        nextAttrs.defending = clamp(nextAttrs.defending + 1, 35, 95);
      } else if (group === 'MID') {
        nextAttrs.passing = clamp(nextAttrs.passing + 1, 35, 95);
      } else {
        nextAttrs.shooting = clamp(nextAttrs.shooting + 1, 35, 95);
      }
    }

    const windowsWaiting =
      p.age >= 17 && nextOvr >= 62 ? (pr.windowsWaiting ?? 0) : 0;
    const unhappiness = clamp(
      (pr.unhappiness ?? 10) + (p.age >= 18 && windowsWaiting >= 1 ? 6 : g > 0 ? -3 : 0),
      0,
      100
    );

    const updatedPlayer: Player = {
      ...p,
      baselineOvr: nextOvr,
      growthProgress: nextProgress,
      attributes: nextAttrs,
      playStyles: maybeUnlockPlayStylePlus(p.playStyles, nextOvr),
    };

    return {
      ...pr,
      estimatedOvrMin: clamp(Math.min(pr.estimatedOvrMin, nextOvr), 45, nextOvr),
      estimatedOvrMax: clamp(Math.max(pr.estimatedOvrMax, nextOvr), nextOvr, 84),
      unhappiness,
      poachRisk: p.age >= 17 && windowsWaiting >= 2 && unhappiness >= 55,
      youthLeagueStats: {
        competition: 'U18_PRIMAVERA',
        appearances: nextApps,
        starts: prevStats.starts + (started ? 1 : 0),
        minutes: prevStats.minutes + mins,
        goals: prevStats.goals + g,
        assists: prevStats.assists + a,
        ratingSum: nextRatingSum,
        avgRating: Math.round((nextRatingSum / nextApps) * 100) / 100,
      },
      player: updatedPlayer,
    };
  });

  return {
    ...academy,
    youthLeagueMatchweek: mw,
    prospects: updatedProspects,
  };
}

export function canPlayBiMonthlyRushTournament(
  academy: YouthAcademyState,
  currentDate: string
): { available: boolean; reason?: string } {
  if (academy.prospects.length < 3) {
    return { available: false, reason: 'Need at least 3 academy prospects to enter a Rush tournament.' };
  }
  const currentMonth = currentDate.slice(0, 7);
  if (academy.rushLastPlayedMonth && monthDiff(academy.rushLastPlayedMonth, currentMonth) < 2) {
    return {
      available: false,
      reason: `Next bi-monthly 5v5 Rush tournament unlocks next month (last played ${academy.rushLastPlayedMonth}).`,
    };
  }
  return { available: true };
}

/**
 * Bi-monthly optional 5v5 / 7v7 Rush Youth Tournament:
 * Boosts prospect morale and tightens scout Potential estimate accuracy without overriding U18 11v11 leagues.
 */
export function simulateBiMonthlyRushTournament(
  academy: YouthAcademyState,
  club: Club,
  currentDate: string,
  rngFloat: () => number
): { ok: boolean; academy: YouthAcademyState; result?: YouthRushResult; message: string } {
  const check = canPlayBiMonthlyRushTournament(academy, currentDate);
  if (!check.available) {
    return { ok: false, academy, message: check.reason ?? 'Rush tournament unavailable.' };
  }

  const avgProspectOvr =
    academy.prospects.reduce((s, p) => s + p.player.baselineOvr, 0) /
    Math.max(1, academy.prospects.length);
  const jcBonus = (club.infrastructure.juniorCoachingLevel ?? club.infrastructure.youthLevel) * 0.025;
  const score = (avgProspectOvr - 50) * 0.03 + jcBonus + rngFloat() * 0.45;

  const stageReached: YouthRushResult['stageReached'] =
    score >= 0.72
      ? 'Champion'
      : score >= 0.52
        ? 'Runner-Up'
        : score >= 0.34
          ? 'Semi-Final'
          : 'Quarter-Final';

  const matchesPlayed = stageReached === 'Champion' || stageReached === 'Runner-Up' ? 3 : stageReached === 'Semi-Final' ? 2 : 1;
  const moraleBoost = stageReached === 'Champion' ? 6 : stageReached === 'Runner-Up' ? 5 : 3;
  const potPrecisionGain = 3;

  const sortedByOvr = [...academy.prospects].sort(
    (a, b) => b.player.baselineOvr + b.player.potential * 0.3 - (a.player.baselineOvr + a.player.potential * 0.3)
  );
  const mvp = sortedByOvr[0];

  const updatedProspects = academy.prospects.map((pr) => {
    const spread = Math.max(2, pr.estimatedPotMax - pr.estimatedPotMin - potPrecisionGain);
    return {
      ...pr,
      estimatedPotMin: clamp(pr.player.potential - Math.floor(spread / 2), 62, pr.player.potential),
      estimatedPotMax: clamp(pr.player.potential + Math.ceil(spread / 2), pr.player.potential, 95),
      player: {
        ...pr.player,
        morale: clamp(pr.player.morale + moraleBoost, 35, 99),
        sharpness: clamp(pr.player.sharpness + 4, 45, 100),
      },
    };
  });

  const result: YouthRushResult = {
    id: `rush-${currentDate}`,
    date: currentDate,
    stageReached,
    matchesPlayed,
    mvpProspectName: `${mvp.player.firstName} ${mvp.player.lastName}`,
    moraleBoost,
    potPrecisionGain,
  };

  return {
    ok: true,
    result,
    academy: {
      ...academy,
      rushLastPlayedMonth: currentDate.slice(0, 7),
      rushHistory: [result, ...(academy.rushHistory ?? [])].slice(0, 12),
      prospects: updatedProspects,
    },
    message: `Rush 5v5 Tournament (${stageReached}): MVP ${result.mvpProspectName} (+${moraleBoost} Morale, -${potPrecisionGain} POT uncertainty).`,
  };
}

/**
 * Evaluates destination club competitive fit & training quality for an outgoing U21 development loan.
 */
export function evaluateOutgoingLoanFit(
  player: Player,
  destinationClub: Club,
  destinationLeague?: League
): {
  fitScore: number;
  recommendedMinMinutesPct: number;
  readinessTargetOvr: number;
  summary: string;
} {
  const tier: 1 | 2 | 3 = destinationLeague?.tier ?? 2;
  const readinessTargetOvr = getDivisionFirstTeamReadinessOvr(tier);
  const diff = player.baselineOvr - readinessTargetOvr;
  const tierMatchScore =
    diff >= -3 && diff <= 6 ? 45 : diff >= -7 && diff <= 10 ? 30 : 12;
  const facilityScore = destinationClub.infrastructure.trainingLevel * 4;
  const fitScore = clamp(Math.round(tierMatchScore + facilityScore + 10), 15, 98);
  const recommendedMinMinutesPct = diff >= 0 ? 70 : 60;

  return {
    fitScore,
    recommendedMinMinutesPct,
    readinessTargetOvr,
    summary: `Tier ${tier} (target ${readinessTargetOvr} OVR) • Train Lvl ${destinationClub.infrastructure.trainingLevel} • Min ${recommendedMinMinutesPct}% mins`,
  };
}
