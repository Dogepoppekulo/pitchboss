import {
  CupCompetition,
  League,
  LoanBuyClause,
  LoanCondition,
  LoanConditionType,
  Player,
} from './types';

export const LOAN_CONDITION_LABELS: Record<LoanConditionType, string> = {
  APPEARANCES: 'Appearances',
  LEAGUE_FINISH: 'League Rank',
  GOALS: 'Goals Scored',
  ASSISTS: 'Assists',
  INDIVIDUAL_AWARD: 'Individual Award',
  TEAM_CUP_WIN: 'Team Cup Win',
};

export const INDIVIDUAL_AWARD_LABELS: Record<number, string> = {
  1: 'League Top Scorer',
  2: 'League Top Assists',
  3: 'Season Avg Rating ≥ 7.30',
};

export function formatLoanCondition(cond: LoanCondition): string {
  switch (cond.type) {
    case 'APPEARANCES':
      return `≥ ${cond.targetValue} Apps`;
    case 'LEAGUE_FINISH':
      return `Finish Top ${cond.targetValue}`;
    case 'GOALS':
      return `≥ ${cond.targetValue} Goals`;
    case 'ASSISTS':
      return `≥ ${cond.targetValue} Assists`;
    case 'INDIVIDUAL_AWARD':
      return INDIVIDUAL_AWARD_LABELS[cond.targetValue] ?? 'Individual Award';
    case 'TEAM_CUP_WIN':
      return 'Win a Trophy / Cup';
  }
}

export interface EvaluatedLoanCondition {
  condition: LoanCondition;
  met: boolean;
  currentLabel: string;
  targetLabel: string;
}

export function evaluateLoanClauseProgress(params: {
  player: Player;
  clause: LoanBuyClause;
  borrowerClubId: string;
  leagues: League[];
  cups: CupCompetition[];
  players: Record<string, Player>;
}): {
  items: EvaluatedLoanCondition[];
  triggered: boolean;
  summaryText: string;
} {
  const { player, clause, borrowerClubId, leagues, cups, players } = params;
  if (clause.type === 'DRY_LOAN') {
    return { items: [], triggered: false, summaryText: 'Dry Loan (returns at season end)' };
  }

  const borrowerLeague = leagues.find((l) => l.standings.some((r) => r.clubId === borrowerClubId));
  const leagueRankIdx = borrowerLeague
    ? borrowerLeague.standings.findIndex((r) => r.clubId === borrowerClubId)
    : -1;
  const leagueRank = leagueRankIdx >= 0 ? leagueRankIdx + 1 : 99;
  const borrowerWonCup = cups.some((c) => c.championClubId === borrowerClubId);

  const leagueClubIds = borrowerLeague
    ? new Set(borrowerLeague.standings.map((r) => r.clubId))
    : new Set<string>([borrowerClubId]);
  const leaguePlayers = Object.values(players).filter((p) => leagueClubIds.has(p.clubId));
  const maxLeagueGoals = leaguePlayers.reduce((m, p) => Math.max(m, p.seasonStats.goals), 0);
  const maxLeagueAssists = leaguePlayers.reduce((m, p) => Math.max(m, p.seasonStats.assists), 0);

  const items: EvaluatedLoanCondition[] = clause.conditions.map((cond) => {
    switch (cond.type) {
      case 'APPEARANCES': {
        const cur = player.seasonStats.appearances;
        return {
          condition: cond,
          met: cur >= cond.targetValue,
          currentLabel: `${cur}`,
          targetLabel: `${cond.targetValue} apps`,
        };
      }
      case 'LEAGUE_FINISH': {
        return {
          condition: cond,
          met: leagueRank <= cond.targetValue,
          currentLabel: leagueRank <= 40 ? `#${leagueRank}` : 'N/A',
          targetLabel: `Top ${cond.targetValue}`,
        };
      }
      case 'GOALS': {
        const cur = player.seasonStats.goals;
        return {
          condition: cond,
          met: cur >= cond.targetValue,
          currentLabel: `${cur}`,
          targetLabel: `${cond.targetValue} goals`,
        };
      }
      case 'ASSISTS': {
        const cur = player.seasonStats.assists;
        return {
          condition: cond,
          met: cur >= cond.targetValue,
          currentLabel: `${cur}`,
          targetLabel: `${cond.targetValue} assists`,
        };
      }
      case 'INDIVIDUAL_AWARD': {
        if (cond.targetValue === 1) {
          const met = player.seasonStats.goals > 0 && player.seasonStats.goals >= maxLeagueGoals;
          return {
            condition: cond,
            met,
            currentLabel: `${player.seasonStats.goals}g (lead ${maxLeagueGoals})`,
            targetLabel: 'Top Scorer',
          };
        }
        if (cond.targetValue === 2) {
          const met = player.seasonStats.assists > 0 && player.seasonStats.assists >= maxLeagueAssists;
          return {
            condition: cond,
            met,
            currentLabel: `${player.seasonStats.assists}a (lead ${maxLeagueAssists})`,
            targetLabel: 'Top Assists',
          };
        }
        const met = player.seasonStats.appearances >= 10 && player.seasonStats.avgRating >= 7.3;
        return {
          condition: cond,
          met,
          currentLabel: `${player.seasonStats.avgRating.toFixed(2)}`,
          targetLabel: '≥7.30 Avg',
        };
      }
      case 'TEAM_CUP_WIN': {
        return {
          condition: cond,
          met: borrowerWonCup,
          currentLabel: borrowerWonCup ? 'Won' : '0 cups',
          targetLabel: 'Cup Winner',
        };
      }
    }
  });

  const triggered =
    clause.conditions.length === 0
      ? true
      : clause.conditionLogic === 'ALL'
        ? items.every((i) => i.met)
        : items.some((i) => i.met);

  const label = clause.type === 'OBLIGATION_TO_BUY' ? 'Obligation' : 'Option';
  const logicText =
    clause.conditions.length === 0
      ? 'Unconditional'
      : `${clause.conditionLogic === 'ALL' ? 'ALL' : 'ANY'}: ${items.filter((i) => i.met).length}/${items.length}`;

  return {
    items,
    triggered,
    summaryText: `${label} €${(clause.buyoutFee / 1_000_000).toFixed(2)}M (${logicText})`,
  };
}
