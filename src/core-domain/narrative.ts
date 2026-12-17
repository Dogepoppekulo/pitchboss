import { computeManagerVisionCompatibility, deriveCoachMatchVision } from './coaching-staff';
import { CareerState, Club, InboxMessage, JobOffer, Player } from './types';

/**
 * Transparent Player Talks: only triggers when rolling 8-match minutes actually fall
 * below the player's promised squad role expectation—preventing FC27's buggy complaints
 * from players who are already starting regularly.
 */
export function checkTransparentPlayerTalks(
  _club: Club,
  clubPlayers: Player[],
  matchweek: number
): InboxMessage[] {
  if (matchweek < 6) return [];
  const messages: InboxMessage[] = [];

  for (const player of clubPlayers) {
    if (player.injuredWeeks > 0 || player.suspendedMatches > 0) continue;
    const recentMins = player.recentMinutes.slice(-8);
    if (recentMins.length < 5) continue;

    const possibleMins = recentMins.length * 90;
    const playedPct = (recentMins.reduce((a, b) => a + b, 0) / possibleMins) * 100;

    const expectedPct =
      player.squadRolePromised === 'Crucial'
        ? 70
        : player.squadRolePromised === 'Important'
          ? 52
          : player.squadRolePromised === 'Rotation'
            ? 30
            : 0;

    if (expectedPct > 0 && playedPct < expectedPct - 18) {
      messages.push({
        id: `talk-${matchweek}-${player.id}`,
        matchweek,
        category: 'PlayerTalk',
        title: `Playing Time Check: ${player.firstName} ${player.lastName}`,
        body: `${player.lastName} (Promised: ${player.squadRolePromised}) played ${Math.round(playedPct)}% of minutes across the last ${recentMins.length} matches vs ${expectedPct}% expectation.`,
        read: false,
        playerId: player.id,
      });
      if (messages.length >= 2) break;
    }
  }

  return messages;
}

/**
 * Generates headhunting job offers from rival or higher-prestige clubs
 * when manager reputation is strong, solving endgame stagnation.
 */
export function maybeGenerateJobOffer(
  state: CareerState,
  rngFloat: () => number
): JobOffer | null {
  if (state.matchweek < 8 || state.managerReputation < 58) return null;
  if (rngFloat() > 0.14) return null;

  const currentClub = state.clubs[state.userClubId];
  const candidates = Object.values(state.clubs).filter(
    (c) =>
      c.id !== currentClub.id &&
      c.prestige >= currentClub.prestige - 2 &&
      c.prestige <= Math.min(96, state.managerReputation + 16) &&
      !state.jobOffers.some((o) => o.clubId === c.id && state.matchweek - o.matchweek < 10)
  );

  if (candidates.length === 0) return null;
  const userVision = deriveCoachMatchVision(currentClub.tactics);
  const compatible = candidates.filter((c) => {
    const compat = computeManagerVisionCompatibility(c.manager.tacticalStyle, userVision);
    return compat >= 0.6 || rngFloat() < compat * 0.45;
  });
  const pool = compatible.length > 0 ? compatible : candidates;
  const target = pool[Math.floor(rngFloat() * pool.length)];
  const boost = Math.round((target.finances.transferBudget * 0.15) / 100_000) * 100_000;

  return {
    id: `job-${state.matchweek}-${target.id}`,
    clubId: target.id,
    matchweek: state.matchweek,
    offeredWage: Math.round(target.prestige * 950),
    transferBudgetBoost: boost,
    message: `${target.name} Board approached you with a headhunting offer (Prestige ${target.prestige}, +€${(boost / 1_000_000).toFixed(1)}M bonus transfer budget).`,
  };
}
