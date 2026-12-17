import { diffDays, isTransferWindowOpenOnDate } from '../../core-domain/calendar';
import {
  CareerState,
  Club,
  FREE_AGENT_CLUB_ID,
  League,
  Player,
  Position,
  YouthScout,
} from '../../core-domain/types';
import { formatMoney } from './format';

export interface TransferWindowSummary {
  isOpen: boolean;
  windowName: string;
  badgeLabel: string;
  subtext: string;
  daysRemaining: number;
}

/**
 * Computes Italian transfer window banner summary and days remaining.
 * Summer window: Jul 1 -> Sep 1; Winter window: Jan 1 -> Feb 1.
 */
export function getTransferWindowSummary(
  currentDate: string,
  season: number
): TransferWindowSummary {
  const isOpen = isTransferWindowOpenOnDate(currentDate);
  const [yStr, mStr] = currentDate.split('-');
  const year = parseInt(yStr, 10) || 2026;
  const month = parseInt(mStr, 10) || 7;

  if (!isOpen) {
    return {
      isOpen: false,
      windowName: 'Mercato Chiuso',
      badgeLabel: 'WINDOW CLOSED // CHIUSO',
      subtext: `Solo Svincolati & Prestiti in Scadenza • Stagione ${season}`,
      daysRemaining: 0,
    };
  }

  const isSummer = month >= 7;
  const endDate = isSummer ? `${year}-09-01` : `${year}-02-01`;
  const daysRemaining = Math.max(1, diffDays(currentDate, endDate));
  const windowName = isSummer ? 'Mercato Estivo' : 'Mercato Invernale';

  return {
    isOpen: true,
    windowName,
    badgeLabel: 'WINDOW OPEN // APERTO',
    subtext: `${windowName} • ${daysRemaining} ${daysRemaining === 1 ? 'Giorno Rimanente' : 'Giorni Rimanenti'} • Stagione ${season}`,
    daysRemaining,
  };
}

const CORE_POSITION_QUOTAS: { positions: Position[]; idealCount: number; primary: Position }[] = [
  { positions: ['GK'], idealCount: 2, primary: 'GK' },
  { positions: ['CB'], idealCount: 4, primary: 'CB' },
  { positions: ['LB', 'LWB'], idealCount: 2, primary: 'LB' },
  { positions: ['RB', 'RWB'], idealCount: 2, primary: 'RB' },
  { positions: ['CDM'], idealCount: 2, primary: 'CDM' },
  { positions: ['CM', 'CAM'], idealCount: 4, primary: 'CM' },
  { positions: ['LW', 'LM'], idealCount: 2, primary: 'LW' },
  { positions: ['RW', 'RM'], idealCount: 2, primary: 'RW' },
  { positions: ['ST'], idealCount: 2, primary: 'ST' },
];

/**
 * Evaluates squad depth and top-end OVR per tactical position group to surface top 3 priorities.
 */
export function computeSquadPriorityPositions(squadPlayers: Player[]): Position[] {
  if (squadPlayers.length === 0) return ['ST', 'CB', 'CM'];
  const avgSquadOvr =
    squadPlayers.reduce((sum, p) => sum + p.baselineOvr, 0) / Math.max(1, squadPlayers.length);

  const scored = CORE_POSITION_QUOTAS.map((slot) => {
    const matching = squadPlayers
      .filter(
        (p) =>
          slot.positions.includes(p.primaryPosition) ||
          p.secondaryPositions.some((sp) => slot.positions.includes(sp))
      )
      .sort((a, b) => b.baselineOvr - a.baselineOvr);
    const bestOvr = matching[0]?.baselineOvr ?? 55;
    const depthRatio = matching.length / slot.idealCount;
    const deficitScore =
      (depthRatio < 1 ? (1 - depthRatio) * 18 : 0) +
      Math.max(0, avgSquadOvr - bestOvr) * 1.4;
    return {
      pos: slot.primary,
      deficitScore,
    };
  }).sort((a, b) => b.deficitScore - a.deficitScore);

  return scored.slice(0, 3).map((s) => s.pos);
}

/**
 * Finds realistic Day-1 / shortlist recommendations matching priority positions and budget.
 */
export function computeRecommendedTargets(
  state: CareerState,
  userClub: Club,
  reserveClub: Club | undefined,
  priorityPositions: Position[],
  excludePlayerIds: Set<string>,
  limit = 4
): Player[] {
  const maxBudget = Math.max(userClub.finances.transferBudget * 1.15, 6_000_000);
  const candidates = Object.values(state.players).filter((p) => {
    if (p.clubId === userClub.id || p.clubId === reserveClub?.id) return false;
    if (p.clubId === FREE_AGENT_CLUB_ID) return false;
    if (excludePlayerIds.has(p.id)) return false;
    if (p.xtv > maxBudget) return false;
    return p.age <= 29 && p.baselineOvr >= 70;
  });

  candidates.sort((a, b) => {
    const aPri = priorityPositions.includes(a.primaryPosition) ? 1 : 0;
    const bPri = priorityPositions.includes(b.primaryPosition) ? 1 : 0;
    if (aPri !== bPri) return bPri - aPri;
    const aScore = a.baselineOvr * 0.6 + a.potential * 0.4;
    const bScore = b.baselineOvr * 0.6 + b.potential * 0.4;
    return bScore - aScore;
  });

  return candidates.slice(0, limit);
}

/**
 * Computes deterministic monthly scouting progress & country pool size for a YouthScout.
 */
export function computeScoutProgress(
  scout: YouthScout,
  currentDate: string,
  totalProspectsCount: number
): { progressPct: number; reportedCount: number } {
  const day = parseInt(currentDate.split('-')[2] ?? '1', 10) || 1;
  const baseProgress = Math.min(98, Math.max(18, Math.round((day / 30) * 76 + scout.experience * 5)));
  const reportedCount = Math.max(
    scout.active ? 2 : 0,
    Math.round(totalProspectsCount * (0.25 + scout.experience * 0.08))
  );
  return {
    progressPct: scout.active ? baseProgress : Math.max(12, Math.round(baseProgress * 0.4)),
    reportedCount,
  };
}

export interface LeagueTransferSummary {
  leagueDealsCount: number;
  leagueSpendTotal: number;
  globalDealsCount: number;
  globalSpendTotal: number;
}

/**
 * Summarizes TransferRoom completed deal volume & spend for the user's league and globally.
 */
export function computeLeagueTransferStats(
  state: CareerState,
  userLeague: League | undefined
): LeagueTransferSummary {
  const leagueClubIds = new Set(userLeague?.standings.map((r) => r.clubId) ?? []);
  let leagueDealsCount = 0;
  let leagueSpendTotal = 0;
  let globalDealsCount = 0;
  let globalSpendTotal = 0;

  for (const tr of state.transferHistory) {
    globalDealsCount += 1;
    globalSpendTotal += tr.fee;
    if (leagueClubIds.has(tr.toClubId) || leagueClubIds.has(tr.fromClubId)) {
      leagueDealsCount += 1;
      leagueSpendTotal += tr.fee;
    }
  }

  return {
    leagueDealsCount,
    leagueSpendTotal,
    globalDealsCount,
    globalSpendTotal,
  };
}

export function formatAnnualWage(wageWeekly: number): string {
  return `${formatMoney(wageWeekly * 52)}/anno`;
}
