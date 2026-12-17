import { createDefaultSavedSchemes } from '../core-domain/schemes';
import { SeasonDatabaseId } from '../core-domain/season-database';
import { validateClubSquadRegistration } from '../core-domain/squad-rules';
import { ROLE_OPTIONS_BY_GROUP, autoPickBestLineup, findFormationPreset } from '../core-domain/tactics';
import {
  Club,
  FREE_AGENT_CLUB_ID,
  League,
  Player,
  Position,
  getPositionGroup,
} from '../core-domain/types';
import { calculateXTV } from '../core-domain/xtv';
import { SeededRng } from '../match-engine/prng';

export interface SeasonOverlayAdapter {
  readonly id: SeasonDatabaseId;
  readonly reconciledPlayerIds: ReadonlySet<string>;
  apply(
    clubs: Record<string, Club>,
    players: Record<string, Player>,
    leagues: League[],
    rng: SeededRng
  ): void;
}

const normToken = (s: string): string =>
  (s || '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');

const FILL_FIRST = ['Marco', 'Lucas', 'Liam', 'Daniel', 'Tomas', 'Noah', 'David', 'Matteo'];
const FILL_LAST = ['Novak', 'Keller', 'Rossi', 'Silva', 'Berger', 'Santos', 'Meyer', 'Conti'];

function createFallbackRosterPlayer(
  club: Club,
  pos: Position,
  ovr: number,
  id: string,
  leaguePrestige: number,
  leagueCountry: string,
  rng: SeededRng
): Player {
  const isGk = pos === 'GK';
  const shift = club.name.length + id.length;
  const firstName = FILL_FIRST[(shift + rng.nextInt(0, 7)) % FILL_FIRST.length];
  const lastName = FILL_LAST[(shift * 3 + rng.nextInt(0, 7)) % FILL_LAST.length];
  const clampAttr = (v: number) => Math.max(38, Math.min(90, Math.round(v)));
  const attributes = isGk
    ? {
        pace: clampAttr(ovr - 20),
        shooting: clampAttr(ovr - 6),
        passing: clampAttr(ovr - 4),
        dribbling: clampAttr(ovr),
        defending: clampAttr(ovr + 1),
        physical: clampAttr(ovr),
      }
    : {
        pace: clampAttr(ovr + (pos === 'LW' || pos === 'RW' ? 5 : 0)),
        shooting: clampAttr(ovr + (pos === 'ST' ? 5 : pos === 'CB' ? -18 : -4)),
        passing: clampAttr(ovr + (pos === 'CM' || pos === 'CAM' ? 4 : -2)),
        dribbling: clampAttr(ovr + (pos === 'CAM' || pos === 'LW' || pos === 'RW' ? 4 : -2)),
        defending: clampAttr(
          ovr + (pos === 'CB' || pos === 'CDM' || pos === 'LB' || pos === 'RB' ? 5 : -18)
        ),
        physical: clampAttr(ovr + (pos === 'CB' || pos === 'ST' ? 4 : -2)),
      };
  const posGroup = getPositionGroup(pos);
  const age = isGk ? rng.nextInt(20, 29) : rng.nextInt(18, 25);
  const player: Player = {
    id,
    firstName,
    lastName,
    age,
    nationality: leagueCountry || club.manager.nationality || 'Italy',
    heightCm: isGk ? 190 : pos === 'CB' ? 186 : 179,
    weightKg: isGk ? 83 : 75,
    preferredFoot: 'Right',
    weakFoot: 3,
    skillMoves: isGk ? 1 : 2,
    bodyType: 'Average',
    accelerate: 'Controlled',
    baselineOvr: ovr,
    dynamicOvrMod: 0,
    potential: age <= 23 ? Math.min(84, ovr + 6) : ovr,
    growthProfile: 'Default',
    growthProgress: 0,
    recentRatings: [],
    recentMinutes: [],
    primaryPosition: pos,
    secondaryPositions: [],
    preferredRoles: ROLE_OPTIONS_BY_GROUP[posGroup].slice(0, 2).map((role, idx) => ({
      role,
      affinity: idx === 0 ? 'Role+' : 'Familiar',
    })),
    attributes,
    igs: Math.round(
      (attributes.pace +
        attributes.shooting +
        attributes.passing +
        attributes.dribbling +
        attributes.defending +
        attributes.physical) *
        4.7
    ),
    playStyles: [],
    personality: 'Normal',
    temper: 'Normal',
    morale: 72,
    fitness: 98,
    sharpness: 80,
    injuredWeeks: 0,
    injuredDays: 0,
    yellowCardsSeason: 0,
    suspendedMatches: 0,
    clubId: club.id,
    wageWeekly: Math.max(1200, Math.round(Math.pow(Math.max(1, ovr - 45), 2.0) * 35)),
    contractYearsLeft: 2,
    releaseClause: null,
    squadRolePromised: 'Rotation',
    xtv: 0,
    birthDay: rng.nextInt(1, 28),
    birthMonth: rng.nextInt(1, 12),
    spawnType: 'REAL',
    originPlayerId: null,
    formEma: 6.6,
    isHomegrown: true,
    isMinimumFallback: true,
    seasonStats: {
      appearances: 0,
      starts: 0,
      minutes: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
      avgRating: 0,
    },
  };
  player.xtv = calculateXTV(player, leaguePrestige);
  return player;
}

/**
 * Shared canonical integrity pipeline applied after every seasonal database overlay:
 * - Cleans mononyms & normalizes nationalities
 * - Fixes orphan players and invalid/self loans
 * - Clamps OVR, over-29 potential, and xTV bounds
 * - Guarantees >= 2 GKs and >= 16 players per club
 * - Rebuilds tactics.slots & savedSchemes on the authoritative full-map squad
 * - Runs squad-rules validation sanity pass
 */
export function finalizeAndValidateWorld(
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  leagues: League[],
  rng: SeededRng
): void {
  const leagueById = new Map(leagues.map((l) => [l.id, l]));
  const clubRosterCount = new Map<string, number>();
  const clubGkCount = new Map<string, number>();

  for (const p of Object.values(players)) {
    if (p.firstName && p.lastName && normToken(p.firstName) === normToken(p.lastName)) {
      p.firstName = '';
    }
    p.baselineOvr = Math.max(40, Math.min(96, Math.round(p.baselineOvr)));
    if (p.age >= 30) {
      p.potential = p.baselineOvr;
    } else if (p.age === 29) {
      p.potential = Math.max(p.baselineOvr, Math.min(p.potential, p.baselineOvr + 1));
    } else {
      p.potential = Math.max(p.baselineOvr, p.potential);
    }

    if (p.clubId === FREE_AGENT_CLUB_ID) {
      p.onLoanFromClubId = undefined;
      p.nationality = p.nationality?.trim() || 'England';
      const calcFa = calculateXTV(p, 75);
      if (!Number.isFinite(p.xtv) || p.xtv <= 0) {
        p.xtv = calcFa;
      }
      if (!Number.isFinite(p.wageWeekly) || p.wageWeekly <= 0) {
        p.wageWeekly = 2500;
      }
      continue;
    }

    const club = clubs[p.clubId];
    if (!club) {
      p.clubId = FREE_AGENT_CLUB_ID;
      p.onLoanFromClubId = undefined;
      continue;
    }
    const league = leagueById.get(club.leagueId);
    p.nationality = p.nationality?.trim() || league?.country || 'Italy';

    if (p.onLoanFromClubId && (!clubs[p.onLoanFromClubId] || p.onLoanFromClubId === p.clubId)) {
      p.onLoanFromClubId = undefined;
    }

    const leaguePrestige = league?.prestige ?? club.prestige ?? 75;
    const calcXtv = calculateXTV(p, leaguePrestige);
    if (!Number.isFinite(p.xtv) || p.xtv <= 0) {
      p.xtv = calcXtv;
    } else {
      const ratio = p.xtv / calcXtv;
      if (ratio < 0.7 || ratio > 1.42) {
        const minB = Math.max(150_000, Math.round((calcXtv * 0.72) / 50_000) * 50_000);
        const maxB = Math.max(minB, Math.round((calcXtv * 1.38) / 50_000) * 50_000);
        p.xtv = Math.max(minB, Math.min(maxB, Math.round(p.xtv / 50_000) * 50_000));
      }
    }
    if (!Number.isFinite(p.wageWeekly) || p.wageWeekly <= 0) {
      p.wageWeekly = Math.max(1200, Math.round(Math.pow(Math.max(1, p.baselineOvr - 45), 2.0) * 35));
    }

    clubRosterCount.set(club.id, (clubRosterCount.get(club.id) ?? 0) + 1);
    if (p.primaryPosition === 'GK') {
      clubGkCount.set(club.id, (clubGkCount.get(club.id) ?? 0) + 1);
    }
  }

  const fillPositions: Position[] = ['CB', 'CM', 'ST', 'LB', 'RB', 'CDM', 'LW', 'RW'];
  for (const club of Object.values(clubs)) {
    const league = leagueById.get(club.leagueId);
    const leaguePrestige = league?.prestige ?? club.prestige;
    const leagueCountry = league?.country ?? club.manager.nationality ?? 'Italy';
    let gkCount = clubGkCount.get(club.id) ?? 0;
    let totalCount = clubRosterCount.get(club.id) ?? 0;
    let gkIdx = 1;
    while (gkCount < 2) {
      const pid = `${club.id}-gk-fill-${gkIdx}`;
      if (!players[pid]) {
        const ovr = Math.max(58, Math.min(73, club.prestige - 6 - gkIdx));
        players[pid] = createFallbackRosterPlayer(
          club,
          'GK',
          ovr,
          pid,
          leaguePrestige,
          leagueCountry,
          rng
        );
        gkCount += 1;
        totalCount += 1;
      }
      gkIdx += 1;
    }
    let sqIdx = 1;
    while (totalCount < 16) {
      const pid = `${club.id}-sq-fill-${sqIdx}`;
      if (!players[pid]) {
        const pos = fillPositions[(sqIdx - 1) % fillPositions.length];
        const ovr = Math.max(56, Math.min(71, club.prestige - 7));
        players[pid] = createFallbackRosterPlayer(
          club,
          pos,
          ovr,
          pid,
          leaguePrestige,
          leagueCountry,
          rng
        );
        totalCount += 1;
      }
      sqIdx += 1;
    }
  }

  const squadByClub = new Map<string, Player[]>();
  for (const p of Object.values(players)) {
    if (p.clubId === FREE_AGENT_CLUB_ID) continue;
    const arr = squadByClub.get(p.clubId);
    if (arr) arr.push(p);
    else squadByClub.set(p.clubId, [p]);
  }

  for (const club of Object.values(clubs)) {
    const squad = squadByClub.get(club.id) ?? [];
    if (squad.length === 0) continue;
    const preset = findFormationPreset(club.manager.preferredFormation || club.tactics.formationName);
    const baseTactics = {
      ...club.tactics,
      formationName: preset.name,
      slots: preset.slots.map((s) => ({ ...s, playerId: null })),
      benchPlayerIds: [],
    };
    club.tactics = autoPickBestLineup(squad, baseTactics);
    club.savedSchemes = createDefaultSavedSchemes(club, squad);
    const weeklyWages = squad.reduce((sum, p) => sum + p.wageWeekly, 0);
    if (club.finances.wageBudgetWeekly < weeklyWages) {
      club.finances.wageBudgetWeekly = Math.round(weeklyWages * 1.18);
    }
    // Sanity check registration rules without mutating or throwing on minor quota alerts
    const league = leagueById.get(club.leagueId);
    if (league) {
      validateClubSquadRegistration(league, club, squad);
    }
  }
}
