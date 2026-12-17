import { SeasonDatabaseId } from '../../core-domain/season-database';
import { ROLE_OPTIONS_BY_GROUP } from '../../core-domain/tactics';
import {
  Club,
  FREE_AGENT_CLUB_ID,
  League,
  Player,
  PlayStyleId,
  Position,
  getPositionGroup,
} from '../../core-domain/types';
import { calculateXTV } from '../../core-domain/xtv';
import { SeededRng } from '../../match-engine/prng';

export interface HistoricalLegendSpec {
  readonly slug: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly age: number;
  readonly nationality: string;
  readonly heightCm: number;
  readonly weightKg: number;
  readonly preferredFoot: 'Left' | 'Right';
  readonly weakFoot: 1 | 2 | 3 | 4 | 5;
  readonly skillMoves: 1 | 2 | 3 | 4 | 5;
  readonly baselineOvr: number;
  readonly potential: number;
  readonly primaryPosition: Position;
  readonly secondaryPositions: readonly Position[];
  readonly attributes: {
    readonly pace: number;
    readonly shooting: number;
    readonly passing: number;
    readonly dribbling: number;
    readonly defending: number;
    readonly physical: number;
  };
  readonly playStyles: readonly { readonly id: PlayStyleId; readonly level: 'Base' | 'Plus' }[];
  readonly clubId: string;
  readonly wageWeekly: number;
  readonly contractYearsLeft: number;
}

export interface HistoricalPlayerRelocation {
  readonly playerId: string;
  readonly toClubId: string;
  readonly ovrOverride?: number;
  readonly potentialOverride?: number;
}

export interface HistoricalEraConfig {
  readonly id: SeasonDatabaseId;
  readonly startYear: number;
  readonly referenceAgeDelta: number;
  readonly managerOverrides: Readonly<Record<string, { readonly name: string; readonly nationality: string }>>;
  readonly relocations?: readonly HistoricalPlayerRelocation[];
  readonly legends: readonly HistoricalLegendSpec[];
}

const VINTAGE_FIRST_POOL = [
  'Marco', 'Luca', 'Matteo', 'Andrea', 'Stefano', 'Davide', 'Fabio', 'Simone',
  'Carlos', 'Javier', 'Diego', 'Pablo', 'David', 'Sergio', 'Daniel', 'Adrian',
  'Thomas', 'Lukas', 'Stefan', 'Michael', 'Christian', 'Martin', 'Oliver', 'Tobias',
  'Julien', 'Nicolas', 'Romain', 'Sebastien', 'Antoine', 'Mathieu', 'Damien', 'Laurent',
  'James', 'Matthew', 'Liam', 'Ryan', 'Adam', 'Craig', 'Scott', 'Mark',
] as const;

const VINTAGE_LAST_POOL = [
  'Rossi', 'Bianchi', 'Conti', 'Moretti', 'Ferrara', 'Galli', 'Rinaldi', 'Marchetti',
  'Garcia', 'Martinez', 'Fernandez', 'Navarro', 'Romero', 'Torres', 'Serrano', 'Molina',
  'Weber', 'Wagner', 'Becker', 'Hoffmann', 'Schulz', 'Richter', 'Bauer', 'Keller',
  'Bernard', 'Morel', 'Laurent', 'Lefevre', 'Mercier', 'Girard', 'Dupont', 'Rousseau',
  'Taylor', 'Davies', 'Evans', 'Wilson', 'Wright', 'Walker', 'Robinson', 'Thompson',
] as const;

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createLegendPlayer(
  eraId: SeasonDatabaseId,
  startYear: number,
  spec: HistoricalLegendSpec,
  leaguePrestige: number
): Player {
  const posGroup = getPositionGroup(spec.primaryPosition);
  const id = `hist-${eraId}-${spec.slug}`;
  const player: Player = {
    id,
    firstName: spec.firstName,
    lastName: spec.lastName,
    age: spec.age,
    nationality: spec.nationality,
    heightCm: spec.heightCm,
    weightKg: spec.weightKg,
    preferredFoot: spec.preferredFoot,
    weakFoot: spec.weakFoot,
    skillMoves: spec.skillMoves,
    bodyType: spec.heightCm >= 187 ? 'Stocky' : spec.heightCm <= 176 ? 'Lean' : 'Average',
    accelerate:
      spec.attributes.pace >= 85 && spec.heightCm <= 179
        ? 'Explosive'
        : spec.heightCm >= 186 && spec.attributes.physical >= 78
          ? 'Lengthy'
          : 'Controlled',
    baselineOvr: spec.baselineOvr,
    dynamicOvrMod: 0,
    potential: Math.max(spec.baselineOvr, spec.potential),
    growthProfile: spec.age <= 22 ? 'Explosive Start' : 'Consistent Performer',
    growthProgress: 0,
    recentRatings: [],
    recentMinutes: [],
    primaryPosition: spec.primaryPosition,
    secondaryPositions: [...spec.secondaryPositions],
    preferredRoles: ROLE_OPTIONS_BY_GROUP[posGroup].slice(0, 3).map((role, idx) => ({
      role,
      affinity: idx === 0 ? 'Role++' : 'Role+',
    })),
    attributes: { ...spec.attributes },
    igs: Math.round(
      (spec.attributes.pace +
        spec.attributes.shooting +
        spec.attributes.passing +
        spec.attributes.dribbling +
        spec.attributes.defending +
        spec.attributes.physical) *
        4.7
    ),
    playStyles: spec.playStyles.map((ps) => ({ id: ps.id, level: ps.level })),
    personality: 'Ultimate Professional',
    temper: 'Normal',
    morale: 80,
    fitness: 100,
    sharpness: 88,
    injuredWeeks: 0,
    injuredDays: 0,
    yellowCardsSeason: 0,
    suspendedMatches: 0,
    clubId: spec.clubId,
    wageWeekly: spec.wageWeekly,
    contractYearsLeft: spec.contractYearsLeft,
    releaseClause: null,
    squadRolePromised: spec.baselineOvr >= 85 ? 'Crucial' : 'Important',
    xtv: 0,
    birthDay: (hashStr(id) % 28) + 1,
    birthMonth: (hashStr(spec.slug) % 12) + 1,
    spawnType: 'REAL',
    originPlayerId: null,
    formEma: 7.2,
    bookValue: 0,
    annualAmortization: 0,
    joinedDate: `${startYear - 2}-07-01`,
    isHomegrown: spec.age <= 21,
    loyaltyToClub: 78,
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
  if (!player.isHomegrown && player.contractYearsLeft >= 3) {
    const estBook = Math.round(player.xtv * (player.contractYearsLeft / 6));
    player.bookValue = estBook;
    player.annualAmortization = Math.round(
      estBook / Math.min(5, Math.max(1, player.contractYearsLeft))
    );
  }
  return player;
}

/**
 * Applies an isolated historical era overlay (`'20'`, `'15'`, `'10'`, `'05'`, `'00'`):
 * clears modern FC26 loans, applies era managers, shifts ages (converting unborn
 * modern youth into vintage era squad players), relocates era-eligible stars,
 * injects iconic legends, caps club sizes at 30, and recalculates xTVs.
 */
export function applyHistoricalEraOverlay(
  config: HistoricalEraConfig,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  leagues: League[],
  _rng: SeededRng
): void {
  const leagueById = new Map(leagues.map((l) => [l.id, l]));

  // 1. Apply iconic era head coaches
  for (const [clubId, mgr] of Object.entries(config.managerOverrides)) {
    const club = clubs[clubId];
    if (!club) continue;
    club.manager = {
      ...club.manager,
      name: mgr.name,
      nationality: mgr.nationality,
    };
  }

  // 2. Shift demographics for historical startYear & clear modern 25/26 loans
  for (const p of Object.values(players)) {
    p.onLoanFromClubId = undefined;
    p.loanMinMinutesPct = undefined;
    p.loanMatchesSinceJoined = undefined;
    p.loanMinutesPlayed = undefined;
    p.loanAvailableMinutes = undefined;

    const shiftedAge = p.age + config.referenceAgeDelta;
    if (shiftedAge >= 16) {
      p.age = shiftedAge;
      if (p.age >= 30) {
        p.potential = p.baselineOvr;
      } else if (p.age === 29) {
        p.potential = Math.max(p.baselineOvr, Math.min(p.potential, p.baselineOvr + 1));
      } else if (p.age <= 22) {
        p.potential = Math.max(p.baselineOvr, Math.min(93, p.baselineOvr + 7));
      } else {
        p.potential = Math.max(p.baselineOvr, p.potential);
      }
      p.joinedDate = `${config.startYear - (hashStr(p.id) % 3)}-07-01`;
    } else {
      // Unborn / underage in historical year -> deterministic vintage squad player
      const h = hashStr(`${config.id}::${p.id}`);
      const fn = VINTAGE_FIRST_POOL[h % VINTAGE_FIRST_POOL.length];
      let ln = VINTAGE_LAST_POOL[(h >>> 5) % VINTAGE_LAST_POOL.length];
      if (fn.toLowerCase() === ln.toLowerCase()) {
        ln = VINTAGE_LAST_POOL[((h >>> 5) + 3) % VINTAGE_LAST_POOL.length];
      }
      p.firstName = fn;
      p.lastName = ln;
      p.age = 19 + (h % 14);
      p.faceUrl = undefined;
      p.fallbackFaceUrl = undefined;
      if (p.age >= 30) {
        p.potential = p.baselineOvr;
      } else if (p.age <= 22) {
        p.potential = Math.max(p.baselineOvr, Math.min(90, p.baselineOvr + 6));
      } else {
        p.potential = Math.max(p.baselineOvr, Math.min(89, p.baselineOvr + 2));
      }
      p.joinedDate = `${config.startYear - (h % 4)}-07-01`;
    }
  }

  // 3. Relocate era-eligible real players to their authentic historical clubs
  for (const rel of config.relocations ?? []) {
    const player = players[rel.playerId];
    const targetClub = clubs[rel.toClubId];
    if (!player || !targetClub || player.id.startsWith('hist-')) continue;
    player.clubId = rel.toClubId;
    if (rel.ovrOverride !== undefined) {
      player.baselineOvr = rel.ovrOverride;
    }
    if (rel.potentialOverride !== undefined) {
      player.potential = Math.max(player.baselineOvr, rel.potentialOverride);
    } else if (player.age >= 30) {
      player.potential = player.baselineOvr;
    }
    player.joinedDate = `${config.startYear - 1}-07-01`;
  }

  // 4. Inject iconic era legends
  const legendIds = new Set<string>();
  const touchedClubs = new Set<string>();
  for (const spec of config.legends) {
    const club = clubs[spec.clubId];
    if (!club) continue;
    const leaguePrestige = leagueById.get(club.leagueId)?.prestige ?? club.prestige ?? 80;
    const legend = createLegendPlayer(config.id, config.startYear, spec, leaguePrestige);
    players[legend.id] = legend;
    legendIds.add(legend.id);
    touchedClubs.add(club.id);
  }

  // 5. Trim clubs that exceed 30 players after legend injection (never evict legends or top-2 GKs)
  for (const cid of touchedClubs) {
    const squad = Object.values(players).filter((p) => p.clubId === cid);
    if (squad.length <= 30) continue;
    const gks = squad
      .filter((p) => p.primaryPosition === 'GK')
      .sort((a, b) => b.baselineOvr - a.baselineOvr);
    const keepIds = new Set<string>([
      ...gks.slice(0, 2).map((g) => g.id),
      ...squad.filter((p) => legendIds.has(p.id)).map((p) => p.id),
    ]);
    const evictable = squad
      .filter((p) => !keepIds.has(p.id))
      .sort((a, b) => a.baselineOvr - b.baselineOvr);
    let excess = squad.length - 30;
    for (const candidate of evictable) {
      if (excess <= 0) break;
      candidate.clubId = FREE_AGENT_CLUB_ID;
      candidate.contractYearsLeft = 0;
      excess -= 1;
    }
  }

  // 6. Recalculate xTV & bookValue across all players for the historical era
  for (const p of Object.values(players)) {
    const club = p.clubId === FREE_AGENT_CLUB_ID ? undefined : clubs[p.clubId];
    const leaguePrestige = club
      ? (leagueById.get(club.leagueId)?.prestige ?? club.prestige ?? 75)
      : 75;
    p.xtv = calculateXTV(p, leaguePrestige);
    if (club && !p.isHomegrown && p.contractYearsLeft >= 3) {
      const estBook = Math.round(p.xtv * (p.contractYearsLeft / 6));
      p.bookValue = estBook;
      p.annualAmortization = Math.round(
        estBook / Math.min(5, Math.max(1, p.contractYearsLeft))
      );
    }
  }
}
