import { Club, FREE_AGENT_CLUB_ID, League, Player } from '../../core-domain/types';
import { calculateXTV } from '../../core-domain/xtv';
import { SeasonOverlayAdapter } from '../world-integrity-pipeline';

const SEASON_25_26_MANAGER_OVERRIDES: Readonly<
  Record<string, { name: string; nationality: string }>
> = {
  'real-club-45': { name: 'Igor Tudor', nationality: 'Croatia' }, // Juventus
  'real-club-327': { name: 'Ole Gunnar Solskjær', nationality: 'Norway' }, // Beşiktaş
  'real-club-47': { name: 'Massimiliano Allegri', nationality: 'Italy' }, // AC Milan
  'real-club-48': { name: 'Antonio Conte', nationality: 'Italy' }, // Napoli
  'real-club-115845': { name: 'Ivan Jurić', nationality: 'Croatia' }, // Atalanta
  'real-club-189': { name: 'Vincenzo Italiano', nationality: 'Italy' }, // Bologna
  'real-club-115841': { name: 'Maurizio Sarri', nationality: 'Italy' }, // Lazio
  'real-club-110374': { name: 'Stefano Pioli', nationality: 'Italy' }, // Fiorentina
};

export const SEASON_25_26_OVERLAY: SeasonOverlayAdapter = {
  id: '25-26',
  // Keep authentic 2025/26 FC26 loans from legacy-uefa-hydration.json (e.g. Abraham -> Beşiktaş)
  reconciledPlayerIds: new Set<string>(),
  apply(clubs: Record<string, Club>, players: Record<string, Player>, leagues: League[]) {
    const leagueById = new Map(leagues.map((l) => [l.id, l]));

    // 1. Restore 2025/26 head coaches where 2026/27 Wikipedia metadata moved them
    for (const [clubId, mgr] of Object.entries(SEASON_25_26_MANAGER_OVERRIDES)) {
      const club = clubs[clubId];
      if (!club) continue;
      club.manager = {
        ...club.manager,
        name: mgr.name,
        nationality: mgr.nationality,
      };
    }

    // 2. Shift player age/contract timeline by -1 year for 2025/26 and recalibrate xTV
    for (const p of Object.values(players)) {
      p.age = Math.max(16, p.age - 1);
      if (p.age >= 30) {
        p.potential = p.baselineOvr;
      } else if (p.age === 29) {
        p.potential = Math.max(p.baselineOvr, Math.min(p.potential, p.baselineOvr + 1));
      } else {
        p.potential = Math.max(p.baselineOvr, p.potential);
      }

      if (p.joinedDate && p.joinedDate.startsWith('2026-')) {
        p.joinedDate = `2025-${p.joinedDate.slice(5)}`;
      }

      const club = p.clubId === FREE_AGENT_CLUB_ID ? undefined : clubs[p.clubId];
      const leaguePrestige = club
        ? (leagueById.get(club.leagueId)?.prestige ?? club.prestige ?? 75)
        : 75;
      p.xtv = calculateXTV(p, leaguePrestige);
      if (club && !p.onLoanFromClubId && !p.isHomegrown && p.contractYearsLeft >= 3) {
        const estBook = Math.round(p.xtv * (p.contractYearsLeft / 6));
        p.bookValue = estBook;
        p.annualAmortization = Math.round(
          estBook / Math.min(5, Math.max(1, p.contractYearsLeft))
        );
      }
    }
  },
};
