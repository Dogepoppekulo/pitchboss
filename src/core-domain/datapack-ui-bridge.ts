import { Position, PressingStyle, getPositionGroup } from './types';

export interface DatapackStarRatingBoundary {
  readonly stars: number;
  readonly ovrMin: number;
  readonly ovrMax: number;
}

export const DATAPACK_STAR_RATING_BOUNDARIES: readonly DatapackStarRatingBoundary[] = [
  { stars: 0.0, ovrMin: 0, ovrMax: 1 },
  { stars: 0.5, ovrMin: 2, ovrMax: 59 },
  { stars: 1.0, ovrMin: 60, ovrMax: 62 },
  { stars: 1.5, ovrMin: 63, ovrMax: 64 },
  { stars: 2.0, ovrMin: 65, ovrMax: 66 },
  { stars: 2.5, ovrMin: 67, ovrMax: 68 },
  { stars: 3.0, ovrMin: 69, ovrMax: 70 },
  { stars: 3.5, ovrMin: 71, ovrMax: 74 },
  { stars: 4.0, ovrMin: 75, ovrMax: 78 },
  { stars: 4.5, ovrMin: 79, ovrMax: 82 },
  { stars: 5.0, ovrMin: 83, ovrMax: 99 },
];

export interface DatapackStarRatingResult {
  readonly stars: number;
  readonly label: string;
  readonly ovrMin: number;
  readonly ovrMax: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getDatapackStarRating(ovr: number): DatapackStarRatingResult {
  const safeOvr = Number.isFinite(ovr) ? ovr : 0;
  const clampedOvr = Math.round(clamp(safeOvr, 0, 99));
  for (const b of DATAPACK_STAR_RATING_BOUNDARIES) {
    if (clampedOvr >= b.ovrMin && clampedOvr <= b.ovrMax) {
      return {
        stars: b.stars,
        label: `${b.stars.toFixed(1)}★`,
        ovrMin: b.ovrMin,
        ovrMax: b.ovrMax,
      };
    }
  }
  const fallback = DATAPACK_STAR_RATING_BOUNDARIES[DATAPACK_STAR_RATING_BOUNDARIES.length - 1];
  return {
    stars: fallback.stars,
    label: `${fallback.stars.toFixed(1)}★`,
    ovrMin: fallback.ovrMin,
    ovrMax: fallback.ovrMax,
  };
}

export type MatchIntensityBucket = 15 | 30 | 45 | 60 | 75 | 90 | 120;

export interface DatapackMatchIntensityRow {
  readonly scoreDiff: number;
  readonly byMinute: Readonly<Record<MatchIntensityBucket, number>>;
}

export const DATAPACK_MATCH_INTENSITY_MATRIX: readonly DatapackMatchIntensityRow[] = [
  { scoreDiff: -4, byMinute: { 15: -1, 30: -1, 45: -1, 60: -1, 75: -1, 90: -1, 120: -1 } },
  { scoreDiff: -3, byMinute: { 15: -1, 30: -1, 45: 0, 60: 0, 75: 0, 90: -1, 120: -1 } },
  { scoreDiff: -2, byMinute: { 15: -1, 30: 0, 45: 0, 60: 1, 75: 0, 90: -1, 120: 0 } },
  { scoreDiff: -1, byMinute: { 15: 1, 30: 0, 45: 1, 60: -1, 75: 3, 90: 2, 120: 3 } },
  { scoreDiff: 0, byMinute: { 15: 0, 30: -1, 45: 0, 60: -1, 75: 3, 90: 2, 120: 3 } },
  { scoreDiff: 1, byMinute: { 15: 1, 30: 0, 45: 1, 60: 0, 75: 2, 90: 1, 120: 2 } },
  { scoreDiff: 2, byMinute: { 15: 2, 30: 1, 45: 1, 60: 0, 75: 1, 90: 0, 120: 0 } },
  { scoreDiff: 3, byMinute: { 15: 0, 30: -1, 45: -1, 60: -1, 75: 0, 90: 0, 120: 0 } },
  { scoreDiff: 4, byMinute: { 15: -1, 30: -1, 45: 0, 60: 0, 75: -1, 90: 0, 120: -1 } },
];

export type DatapackIntensityTone = 'low' | 'normal' | 'high' | 'peak';

export interface DatapackMatchIntensityResult {
  readonly level: number;
  readonly label: string;
  readonly tone: DatapackIntensityTone;
}

export function getDatapackMatchIntensity(
  minute: number,
  scoreDiff: number
): DatapackMatchIntensityResult {
  const clampedDiff = clamp(Math.round(scoreDiff), -4, 4);
  const row = DATAPACK_MATCH_INTENSITY_MATRIX.find((r) => r.scoreDiff === clampedDiff);
  const bucket: MatchIntensityBucket =
    minute <= 15
      ? 15
      : minute <= 30
        ? 30
        : minute <= 45
          ? 45
          : minute <= 60
            ? 60
            : minute <= 75
              ? 75
              : minute <= 90
                ? 90
                : 120;

  const level = row ? row.byMinute[bucket] : 0;

  if (level >= 3) {
    return { level, label: 'Peak Intensity', tone: 'peak' };
  }
  if (level === 2) {
    return { level, label: 'High Tempo', tone: 'high' };
  }
  if (level === 1) {
    return { level, label: 'Elevated', tone: 'normal' };
  }
  if (level <= -1) {
    return { level, label: 'Controlled', tone: 'low' };
  }
  return { level, label: 'Balanced', tone: 'normal' };
}

export type DatapackFatigueBand = 'peak' | 'fit' | 'tired' | 'exhausted';

export interface DatapackFatigueSummary {
  readonly band: DatapackFatigueBand;
  readonly label: string;
  readonly efficiency: number;
  readonly positioningEfficiency: number;
  readonly eventEfficiency: number;
  readonly positioningPct: number;
  readonly eventPct: number;
}

export function getDatapackFatigueSummary(stamina0to100: number): DatapackFatigueSummary {
  const staminaMin = 0.05;
  const knee = 0.7;
  const minEff = 0.62;
  const s = clamp(stamina0to100 / 100, staminaMin, 1.0);

  let efficiency: number;
  if (s >= knee) {
    efficiency = 0.97 + 0.03 * ((s - knee) / Math.max(1e-6, 1 - knee));
  } else {
    const u = (knee - s) / Math.max(1e-6, knee - staminaMin);
    efficiency = 0.97 - (0.97 - minEff) * (0.65 * u + 0.35 * u * u);
  }
  efficiency = clamp(efficiency, minEff, 1);

  const positioningEfficiency = clamp(1 - (1 - efficiency) * 1.0, minEff, 1);
  const eventEfficiency = clamp(1 - (1 - efficiency) * 0.85, minEff, 1);

  const band: DatapackFatigueBand =
    s >= 0.75
      ? 'peak'
      : s >= 0.5
        ? 'fit'
        : s >= 0.28
          ? 'tired'
          : 'exhausted';

  const label =
    band === 'peak'
      ? 'Peak'
      : band === 'fit'
        ? 'Fit'
        : band === 'tired'
          ? 'Tired'
          : 'Exhausted';

  return {
    band,
    label,
    efficiency,
    positioningEfficiency,
    eventEfficiency,
    positioningPct: Math.round(positioningEfficiency * 100),
    eventPct: Math.round(eventEfficiency * 100),
  };
}

export type DatapackRoleFamiliarityTier = 'unfamiliar' | 'base' | 'plus' | 'plus_plus';

export interface DatapackRoleFamiliarityMeta {
  readonly tier: DatapackRoleFamiliarityTier;
  readonly posExecPct: number;
  readonly eventDeltaPct: number;
  readonly eventLabel: string;
  readonly nextTierXp: number | null;
}

export function getDatapackRoleFamiliarityMeta(
  affinity: string
): DatapackRoleFamiliarityMeta {
  if (affinity === 'Role++') {
    return {
      tier: 'plus_plus',
      posExecPct: 100,
      eventDeltaPct: 6,
      eventLabel: '+6%',
      nextTierXp: null,
    };
  }
  if (affinity === 'Role+') {
    return {
      tier: 'plus',
      posExecPct: 93,
      eventDeltaPct: 2,
      eventLabel: '+2%',
      nextTierXp: 480,
    };
  }
  if (affinity === 'Familiar' || affinity === 'Base' || affinity === 'Standard') {
    return {
      tier: 'base',
      posExecPct: 80,
      eventDeltaPct: -4,
      eventLabel: '-4%',
      nextTierXp: 260,
    };
  }
  return {
    tier: 'unfamiliar',
    posExecPct: 60,
    eventDeltaPct: -10,
    eventLabel: '-10%',
    nextTierXp: 100,
  };
}

const HIGH_MOBILITY_ROLES = new Set([
  'Box-to-Box',
  'Wingback',
  'Attacking Wingback',
  'Inside Forward',
  'Box Crasher',
  'Wide Playmaker',
  'Winger',
  'Falseback',
]);

export function getRoleWorkloadSummary(
  role: string,
  effort: 'Defensive' | 'Balanced' | 'Offensive'
): { tier: 'Low' | 'Moderate' | 'High'; drainLabel: string } {
  if (
    role.includes('Goalkeeper') ||
    role.includes('Sweeper Keeper') ||
    role === 'GK'
  ) {
    return { tier: 'Low', drainLabel: 'Low drain' };
  }

  let score = HIGH_MOBILITY_ROLES.has(role) ? 2 : 1;
  if (effort === 'Offensive' || effort === 'Defensive') {
    score += 1;
  }

  if (score >= 3) {
    return { tier: 'High', drainLabel: 'High drain' };
  }
  if (score === 2) {
    return { tier: 'Moderate', drainLabel: 'Med drain' };
  }
  return { tier: 'Low', drainLabel: 'Low drain' };
}

export interface LiveLineupSubInput {
  readonly playerId: string;
  readonly name: string;
  readonly pos: string;
  readonly fitness: number;
  readonly goals: number;
  readonly assists: number;
  readonly yellowCards: number;
  readonly redCarded: boolean;
  readonly injured: boolean;
}

export interface LiveBenchSubInput {
  readonly id: string;
  readonly name: string;
  readonly pos: string;
  readonly ovr: number;
  readonly fitness: number;
}

export interface LiveSubstitutionSuggestion {
  readonly outPlayerId: string;
  readonly outName: string;
  readonly outPos: string;
  readonly outFitness: number;
  readonly inPlayerId: string;
  readonly inName: string;
  readonly inPos: string;
  readonly inOvr: number;
  readonly priority: number;
  readonly reason: string;
  readonly fatigueBand: DatapackFatigueBand;
}

function safePosGroup(pos: string): 'GK' | 'DEF' | 'MID' | 'FWD' {
  const upper = pos.toUpperCase();
  if (upper === 'GK') return 'GK';
  if (upper === 'CB' || upper === 'LB' || upper === 'RB' || upper === 'LWB' || upper === 'RWB') {
    return 'DEF';
  }
  if (upper === 'CDM' || upper === 'CM' || upper === 'CAM' || upper === 'LM' || upper === 'RM') {
    return 'MID';
  }
  if (upper === 'LW' || upper === 'RW' || upper === 'ST' || upper === 'CF') {
    return 'FWD';
  }
  return getPositionGroup(upper as Position);
}

export function suggestLiveMatchSubstitutions(params: {
  readonly minute: number;
  readonly scoreDiff: number;
  readonly subsRemaining: number;
  readonly pressingStyle: PressingStyle;
  readonly lineup: readonly LiveLineupSubInput[];
  readonly bench: readonly LiveBenchSubInput[];
  readonly maxSuggestions?: number;
}): LiveSubstitutionSuggestion[] {
  const { minute, scoreDiff, subsRemaining, pressingStyle, lineup, bench } = params;
  const maxSuggestions = params.maxSuggestions ?? 2;

  if (subsRemaining <= 0 || bench.length === 0 || maxSuggestions <= 0) {
    return [];
  }

  const intensity = getDatapackMatchIntensity(minute, scoreDiff).level;
  const highPress = pressingStyle === 'High Press' || pressingStyle === 'Gegenpress';

  const scoredStarters = lineup
    .filter((p) => !p.redCarded)
    .map((p) => {
      const fatigue = getDatapackFatigueSummary(p.fitness);
      const isGk = safePosGroup(p.pos) === 'GK';
      let priority = 0;
      let reason = 'Fatigue';

      if (p.injured) {
        priority += 100;
        reason = 'Injury';
      }

      if (!isGk || p.injured || p.fitness < 30) {
        let fatigueScore = (1 - fatigue.efficiency) * 115;
        if (minute >= 60) fatigueScore *= 1.15;
        if (intensity >= 2) fatigueScore *= 1.1;
        if (highPress) fatigueScore *= 1.12;
        priority += fatigueScore;
      }

      if (p.yellowCards >= 1 && minute >= 55 && !isGk) {
        const cardRisk = highPress ? 20 : 14;
        priority += cardRisk;
        if (!p.injured && p.fitness > 50 && cardRisk >= (1 - fatigue.efficiency) * 100) {
          reason = 'Booking risk';
        }
      }

      if (scoreDiff < 0 && minute >= 68 && !isGk && p.fitness < 72) {
        priority += 10;
        if (!p.injured && p.fitness >= 55 && reason === 'Fatigue') {
          reason = 'Fresh legs';
        }
      }

      return {
        player: p,
        fatigue,
        priority: Math.round(priority * 10) / 10,
        reason,
      };
    })
    .filter(
      (item) =>
        item.player.injured ||
        item.player.fitness <= 68 ||
        (item.player.yellowCards >= 1 && minute >= 60 && item.player.fitness <= 80) ||
        item.priority >= 24
    )
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      if (a.player.fitness !== b.player.fitness) return a.player.fitness - b.player.fitness;
      return a.player.playerId.localeCompare(b.player.playerId);
    });

  const usedBenchIds = new Set<string>();
  const suggestions: LiveSubstitutionSuggestion[] = [];
  const cap = Math.min(maxSuggestions, subsRemaining);

  for (const candidate of scoredStarters) {
    if (suggestions.length >= cap) break;
    const outGroup = safePosGroup(candidate.player.pos);

    const compatibleBench = bench
      .filter((b) => !usedBenchIds.has(b.id))
      .filter((b) => {
        const bGroup = safePosGroup(b.pos);
        if (outGroup === 'GK') return bGroup === 'GK';
        if (bGroup === 'GK') return false;
        return bGroup === outGroup;
      })
      .sort((a, b) => {
        const aExact = a.pos === candidate.player.pos ? 1 : 0;
        const bExact = b.pos === candidate.player.pos ? 1 : 0;
        if (bExact !== aExact) return bExact - aExact;
        const aScore = a.ovr + a.fitness * 0.12;
        const bScore = b.ovr + b.fitness * 0.12;
        if (bScore !== aScore) return bScore - aScore;
        return a.id.localeCompare(b.id);
      });

    const chosenBench = compatibleBench[0];
    if (!chosenBench) continue;

    usedBenchIds.add(chosenBench.id);
    suggestions.push({
      outPlayerId: candidate.player.playerId,
      outName: candidate.player.name,
      outPos: candidate.player.pos,
      outFitness: candidate.player.fitness,
      inPlayerId: chosenBench.id,
      inName: chosenBench.name,
      inPos: chosenBench.pos,
      inOvr: chosenBench.ovr,
      priority: candidate.priority,
      reason: candidate.reason,
      fatigueBand: candidate.fatigue.band,
    });
  }

  return suggestions;
}
