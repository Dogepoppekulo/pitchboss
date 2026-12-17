import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { computeStarRating } from '../career-engine/datapack-progression';
import {
  clamp,
  PlayerAttributes,
  resolveRole,
  SimDatapack,
} from '../match-engine/sim-datapack';

export const DEFAULT_LEGACY_DB_DIR =
  'E:\\fc26_estrazioni\\_normalized_json\\legacy_db';

export type WorldPosition =
  | 'GK'
  | 'RB'
  | 'CB'
  | 'LB'
  | 'CDM'
  | 'RM'
  | 'CM'
  | 'LM'
  | 'CAM'
  | 'RW'
  | 'ST'
  | 'LW';

export interface WorldNation {
  readonly id: string;
  readonly externalId: number;
  readonly name: string;
  readonly isoCode: string;
  readonly confederationId: number;
}

export interface WorldLeague {
  readonly id: string;
  readonly externalId: number;
  readonly name: string;
  readonly tier: number;
  readonly nationId: string;
  readonly isWomen: boolean;
  readonly clubIds: readonly string[];
}

export interface WorldCompetition {
  readonly id: string;
  readonly externalId: number;
  readonly importance: number;
  readonly hasVar: boolean;
  readonly subsOnBench: number;
  readonly isWomen: boolean;
  readonly primaryColor: string;
  readonly secondaryColor: string;
}

export interface WorldStadium {
  readonly id: string;
  readonly externalId: number;
  readonly name: string;
  readonly capacity: number;
}

export interface WorldManager {
  readonly id: string;
  readonly externalId: number;
  readonly name: string;
  readonly nationalityId: string;
  readonly starRating: number;
}

export interface WorldReferee {
  readonly id: string;
  readonly externalId: number;
  readonly name: string;
  readonly leagueId: string;
  readonly foulStrictness: number;
  readonly cardStrictness: number;
}

export interface WorldPlayer {
  readonly id: string;
  readonly externalId: number;
  readonly firstName: string;
  readonly lastName: string;
  readonly commonName: string;
  readonly displayName: string;
  readonly clubId: string;
  readonly nationalityId: string;
  readonly birthDate: string;
  readonly age: number;
  readonly heightCm: number;
  readonly weightKg: number;
  readonly preferredFoot: 'right' | 'left';
  readonly weakFootStars: number;
  readonly skillMovesStars: number;
  readonly baselineOvr: number;
  readonly dynamicOvrMod: number;
  readonly potential: number;
  readonly starRating: number;
  readonly primaryPosition: WorldPosition;
  readonly secondaryPositions: readonly WorldPosition[];
  readonly assignedRoleId: string;
  readonly playstylesBase: readonly string[];
  readonly playstylesPlus: readonly string[];
  readonly jerseyNumber: number;
  readonly contractValidUntilYear: number;
  readonly onLoanFromClubId: string;
  readonly attributes: PlayerAttributes;
}

export interface WorldClub {
  readonly id: string;
  readonly externalId: number;
  readonly name: string;
  readonly leagueId: string;
  readonly stadiumId: string;
  readonly stadiumName: string;
  readonly managerId: string;
  readonly managerName: string;
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly overallRating: number;
  readonly attackRating: number;
  readonly midfieldRating: number;
  readonly defenseRating: number;
  readonly starRating: number;
  readonly domesticPrestige: number;
  readonly internationalPrestige: number;
  readonly clubWorth: number;
  readonly rivalClubIds: readonly string[];
  readonly rosterPlayerIds: readonly string[];
  readonly startingXiPlayerIds: readonly string[];
}

export interface WorldIntegrityReport {
  readonly leagueCount: number;
  readonly clubCount: number;
  readonly playerCount: number;
  readonly competitionCount: number;
  readonly refereeCount: number;
  readonly brokenReferences: number;
  readonly nullChecksPassed: boolean;
}

export interface NormalizedWorldDataset {
  readonly nationsById: ReadonlyMap<string, WorldNation>;
  readonly leaguesById: ReadonlyMap<string, WorldLeague>;
  readonly competitionsById: ReadonlyMap<string, WorldCompetition>;
  readonly stadiumsById: ReadonlyMap<string, WorldStadium>;
  readonly managersById: ReadonlyMap<string, WorldManager>;
  readonly referees: readonly WorldReferee[];
  readonly clubsById: ReadonlyMap<string, WorldClub>;
  readonly playersById: ReadonlyMap<string, WorldPlayer>;
  readonly integrityReport: WorldIntegrityReport;
}

export interface LoadWorldOptions {
  readonly legacyDbDir?: string;
  readonly includeWomen?: boolean;
  readonly leagueIds?: readonly number[];
  readonly referenceYear?: number;
}

const POSITION_MAP: Readonly<Record<number, WorldPosition>> = {
  0: 'GK',
  3: 'RB',
  5: 'CB',
  7: 'LB',
  10: 'CDM',
  12: 'RM',
  14: 'CM',
  16: 'LM',
  18: 'CAM',
  23: 'RW',
  25: 'ST',
  27: 'LW',
};

const GREGORIAN_EPOCH_MS = Date.UTC(1582, 9, 14);
const MS_PER_DAY = 86_400_000;

function assertNoNullOrNaN(val: unknown, path: string): void {
  if (val === null || val === undefined) {
    throw new Error(`World adapter validation error: null/undefined at ${path}`);
  }
  if (typeof val === 'number' && !Number.isFinite(val)) {
    throw new Error(`World adapter validation error: non-finite number at ${path}`);
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) {
      assertNoNullOrNaN(val[i], `${path}[${i}]`);
    }
    return;
  }
  if (typeof val === 'object') {
    for (const [k, v] of Object.entries(val)) {
      if (!k) throw new Error(`World adapter validation error: empty key at ${path}`);
      assertNoNullOrNaN(v, `${path}.${k}`);
    }
  }
}

function readTableRows<T extends Record<string, any>>(
  dir: string,
  tableName: string
): T[] {
  const fullPath = join(dir, `${tableName}.json`);
  const parsed = JSON.parse(readFileSync(fullPath, 'utf8')) as { rows: T[] };
  assertNoNullOrNaN(parsed.rows, `${tableName}.rows`);
  return parsed.rows;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.round(clamp(n, 0, 255))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function decodeGregorianBirthdate(
  daysSinceEpoch: number,
  referenceYear: number
): { birthDate: string; age: number } {
  const d = new Date(GREGORIAN_EPOCH_MS + daysSinceEpoch * MS_PER_DAY);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return {
    birthDate: `${year}-${month}-${day}`,
    age: Math.max(15, Math.min(48, referenceYear - year)),
  };
}

function decodePlayStyles(
  trait1: number,
  trait2: number,
  iconTrait1: number,
  iconTrait2: number,
  slugById: ReadonlyMap<number, string>
): { base: string[]; plus: string[] } {
  const plus: string[] = [];
  const plusSet = new Set<string>();
  for (let bit = 0; bit < 30; bit++) {
    if (((iconTrait1 >>> bit) & 1) === 1) {
      const slug = slugById.get(bit);
      if (slug && !plusSet.has(slug)) {
        plusSet.add(slug);
        plus.push(slug);
      }
    }
  }
  for (let bit = 0; bit < 6; bit++) {
    if (((iconTrait2 >>> bit) & 1) === 1) {
      const slug = slugById.get(30 + bit);
      if (slug && !plusSet.has(slug)) {
        plusSet.add(slug);
        plus.push(slug);
      }
    }
  }

  const base: string[] = [];
  const baseSet = new Set<string>();
  for (let bit = 0; bit < 30; bit++) {
    if (((trait1 >>> bit) & 1) === 1) {
      const slug = slugById.get(bit);
      if (slug && !plusSet.has(slug) && !baseSet.has(slug)) {
        baseSet.add(slug);
        base.push(slug);
      }
    }
  }
  for (let bit = 0; bit < 6; bit++) {
    if (((trait2 >>> bit) & 1) === 1) {
      const slug = slugById.get(30 + bit);
      if (slug && !plusSet.has(slug) && !baseSet.has(slug)) {
        baseSet.add(slug);
        base.push(slug);
      }
    }
  }

  return { base, plus };
}

function assignDeterministicRoleId(
  pack: SimDatapack,
  pos: WorldPosition,
  attrs: PlayerAttributes
): string {
  let candidate: string;
  switch (pos) {
    case 'GK':
      candidate =
        attrs.longPassing >= 72
          ? 'GK_BallPlayingKeeper_BuildUp'
          : attrs.reactions >= 80
            ? 'GK_SweeperKeeper_Balanced'
            : 'GK_Goalkeeper_Defend';
      break;
    case 'CB':
      candidate =
        attrs.shortPassing >= 74 && attrs.vision >= 68
          ? 'CB_BallPlayingDefender_BuildUp'
          : attrs.aggression >= 80
            ? 'CB_Stopper_Aggressive'
            : 'CB_Defender_Defend';
      break;
    case 'RB':
    case 'LB':
      candidate =
        isAttackingFullback(attrs)
          ? 'FB_Wingback_Support'
          : attrs.shortPassing >= 74 && attrs.vision >= 70
            ? 'FB_Falseback_Balanced'
            : 'FB_Fullback_Balanced';
      break;
    case 'CDM':
      candidate =
        attrs.vision >= 75 && attrs.longPassing >= 75
          ? 'DM_DeepLyingPlaymaker_BuildUp'
          : 'DM_Holding_Defend';
      break;
    case 'CM':
      candidate =
        attrs.vision >= 79 && attrs.shortPassing >= 80
          ? 'CM_Playmaker_Attack'
          : attrs.defensiveAwareness >= 74
            ? 'CM_BoxToBox_Balanced'
            : 'CM_HalfWinger_Balanced';
      break;
    case 'RM':
    case 'LM':
      candidate =
        attrs.finishing >= 74
          ? 'WM_InsideForward_Attack'
          : 'WM_Winger_Balanced';
      break;
    case 'CAM':
      candidate =
        attrs.finishing >= 77 && attrs.positioning >= 77
          ? 'AM_ShadowStriker_Attack'
          : attrs.vision >= 78
            ? 'AM_Playmaker_BuildUp'
            : 'AM_Playmaker_Balanced';
      break;
    case 'RW':
    case 'LW':
      candidate =
        attrs.finishing >= 75
          ? 'WG_InsideForward_Attack'
          : 'WG_Winger_Attack';
      break;
    case 'ST':
      candidate =
        attrs.shortPassing >= 76 && attrs.vision >= 74
          ? 'ST_False9_BuildUp'
          : attrs.sprintSpeed >= 78
            ? 'ST_AdvancedForward_Attack'
            : 'ST_Poacher_Attack';
      break;
  }
  return resolveRole(pack, candidate).id;
}

function isAttackingFullback(attrs: PlayerAttributes): boolean {
  return attrs.sprintSpeed >= 77 && attrs.stamina >= 76;
}

function resolveAssignedRoleId(
  pack: SimDatapack,
  pos: WorldPosition,
  attrs: PlayerAttributes
): string {
  return assignDeterministicRoleId(pack, pos, attrs);
}

/**
 * Loads and adapts normalized FC 26 legacy_db tables into decoupled domain entities
 * with strict anti-null/anti-NaN checks and 0 broken cross-references.
 */
export function loadWorldFromNormalizedLegacyDb(
  pack: SimDatapack,
  options: LoadWorldOptions = {}
): NormalizedWorldDataset {
  const dir = options.legacyDbDir ?? DEFAULT_LEGACY_DB_DIR;
  const includeWomen = options.includeWomen ?? false;
  const leagueFilter = options.leagueIds ? new Set(options.leagueIds) : null;
  const refYear = options.referenceYear ?? 2026;

  const rawNations = readTableRows<Record<string, any>>(dir, 'nations');
  const rawLeagues = readTableRows<Record<string, any>>(dir, 'leagues');
  const rawTeams = readTableRows<Record<string, any>>(dir, 'teams');
  const rawLeagueTeamLinks = readTableRows<Record<string, any>>(
    dir,
    'leagueteamlinks'
  );
  const rawTeamPlayerLinks = readTableRows<Record<string, any>>(
    dir,
    'teamplayerlinks'
  );
  const rawPlayers = readTableRows<Record<string, any>>(dir, 'players');
  const rawCompetitions = readTableRows<Record<string, any>>(dir, 'competition');
  const rawManagers = readTableRows<Record<string, any>>(dir, 'manager');
  const rawStadiums = readTableRows<Record<string, any>>(dir, 'stadiums');
  const rawTeamStadiumLinks = readTableRows<Record<string, any>>(
    dir,
    'teamstadiumlinks'
  );
  const rawRivals = readTableRows<Record<string, any>>(dir, 'rivals');
  const rawReferees = readTableRows<Record<string, any>>(dir, 'referee');
  const rawLoans = readTableRows<Record<string, any>>(dir, 'playerloans');
  const rawSheets = readTableRows<Record<string, any>>(
    dir,
    'default_teamsheets'
  );
  const nameById = new Map<number, string>();
  const playernamesPath = join(dir, 'playernames.json');
  if (existsSync(playernamesPath)) {
    const rawNames = readTableRows<Record<string, any>>(dir, 'playernames');
    for (const row of rawNames) {
      const nid = Number(row.nameid);
      const val = String(row.name ?? '').trim();
      if (Number.isFinite(nid) && val.length > 0) {
        nameById.set(nid, val);
      }
    }
  }

  // Build PlayStyle ID -> slug index from SimDatapack
  const psSlugById = new Map<number, string>();
  for (const ps of pack.playstylesBySlug.values()) {
    psSlugById.set(ps.id, ps.slug);
  }

  // 1. Nations
  const nationsById = new Map<string, WorldNation>();
  for (const r of rawNations) {
    const id = `nation_${r.nationid}`;
    nationsById.set(id, {
      id,
      externalId: r.nationid,
      name: String(r.nationname || `Nation ${r.nationid}`),
      isoCode: String(r.isocountrycode || 'XX'),
      confederationId: Number(r.confederation),
    });
  }

  // 2. Active leagues
  const activeLeagueExtIds = new Set<number>();
  const leaguesTemp = new Map<
    number,
    {
      id: string;
      externalId: number;
      name: string;
      tier: number;
      nationId: string;
      isWomen: boolean;
      clubIds: string[];
    }
  >();

  for (const r of rawLeagues) {
    const lid = Number(r.leagueid);
    const isWomen = Number(r.iswomencompetition) === 1;
    if (!includeWomen && isWomen) continue;
    if (leagueFilter && !leagueFilter.has(lid)) continue;
    activeLeagueExtIds.add(lid);
    leaguesTemp.set(lid, {
      id: `league_${lid}`,
      externalId: lid,
      name: String(r.leaguename || `League ${lid}`),
      tier: Number(r.level),
      nationId: nationsById.has(`nation_${r.countryid}`)
        ? `nation_${r.countryid}`
        : 'nation_0',
      isWomen,
      clubIds: [],
    });
  }

  // 3. League <-> Team links
  const teamToLeagueExt = new Map<number, number>();
  for (const link of rawLeagueTeamLinks) {
    const lid = Number(link.leagueid);
    const tid = Number(link.teamid);
    if (activeLeagueExtIds.has(lid)) {
      teamToLeagueExt.set(tid, lid);
    }
  }

  // 4. Stadiums & TeamStadiumLinks
  const stadiumsByExt = new Map<number, WorldStadium>();
  const stadiumsById = new Map<string, WorldStadium>();
  for (const r of rawStadiums) {
    const sid = Number(r.stadiumid);
    const st: WorldStadium = {
      id: `stadium_${sid}`,
      externalId: sid,
      name: String(r.name || `Stadium ${sid}`),
      capacity: Number(r.capacity),
    };
    stadiumsByExt.set(sid, st);
    stadiumsById.set(st.id, st);
  }
  const teamToStadiumExt = new Map<number, number>();
  for (const r of rawTeamStadiumLinks) {
    const tid = Number(r.teamid);
    if (!teamToStadiumExt.has(tid)) {
      teamToStadiumExt.set(tid, Number(r.stadiumid));
    }
  }

  // 5. Managers
  const managersByTeamExt = new Map<number, WorldManager>();
  const managersById = new Map<string, WorldManager>();
  for (const r of rawManagers) {
    const mid = Number(r.managerid);
    const tid = Number(r.teamid);
    const fullName =
      String(r.commonname || '').trim() ||
      `${String(r.firstname || '').trim()} ${String(r.surname || '').trim()}`.trim() ||
      `Manager ${mid}`;
    const mgr: WorldManager = {
      id: `mgr_${mid}`,
      externalId: mid,
      name: fullName,
      nationalityId: nationsById.has(`nation_${r.nationality}`)
        ? `nation_${r.nationality}`
        : 'nation_0',
      starRating: Number(r.starrating),
    };
    managersById.set(mgr.id, mgr);
    if (tid > 0 && !managersByTeamExt.has(tid)) {
      managersByTeamExt.set(tid, mgr);
    }
  }

  // 6. Active teams
  const rawTeamsByExt = new Map<number, Record<string, any>>();
  for (const r of rawTeams) {
    const tid = Number(r.teamid);
    if (teamToLeagueExt.has(tid)) {
      rawTeamsByExt.set(tid, r);
    }
  }

  // 7. TeamPlayerLinks, Loans, Teamsheets, Players
  const playerLinkByPlayerExt = new Map<number, Record<string, any>>();
  for (const r of rawTeamPlayerLinks) {
    const tid = Number(r.teamid);
    const pid = Number(r.playerid);
    if (rawTeamsByExt.has(tid) && !playerLinkByPlayerExt.has(pid)) {
      playerLinkByPlayerExt.set(pid, r);
    }
  }

  const loanParentByPlayerExt = new Map<number, number>();
  for (const r of rawLoans) {
    const pid = Number(r.playerid);
    const fromTid = Number(r.teamidloanedfrom);
    if (rawTeamsByExt.has(fromTid)) {
      loanParentByPlayerExt.set(pid, fromTid);
    }
  }

  const playersById = new Map<string, WorldPlayer>();
  const rosterByTeamExt = new Map<number, WorldPlayer[]>();

  for (const r of rawPlayers) {
    const pid = Number(r.playerid);
    const link = playerLinkByPlayerExt.get(pid);
    if (!link) continue;

    const tid = Number(link.teamid);
    const pos1 = POSITION_MAP[Number(r.preferredposition1)] ?? 'CM';
    const secSet = new Set<WorldPosition>();
    for (const k of [
      'preferredposition2',
      'preferredposition3',
      'preferredposition4',
      'preferredposition5',
      'preferredposition6',
      'preferredposition7',
    ] as const) {
      const code = Number(r[k]);
      const mapped = POSITION_MAP[code];
      if (mapped && mapped !== pos1 && secSet.size < 6) {
        secSet.add(mapped);
      }
    }

    const attrs: PlayerAttributes = {
      acceleration: Number(r.acceleration),
      sprintSpeed: Number(r.sprintspeed),
      agility: Number(r.agility),
      balance: Number(r.balance),
      strength: Number(r.strength),
      stamina: Number(r.stamina),
      reactions: Number(r.reactions),
      composure: Number(r.composure),
      vision: Number(r.vision),
      positioning: Number(r.positioning),
      ballControl: Number(r.ballcontrol),
      dribbling: Number(r.dribbling),
      shortPassing: Number(r.shortpassing),
      longPassing: Number(r.longpassing),
      finishing: Number(r.finishing),
      shotPower: Number(r.shotpower),
      longShots: Number(r.longshots),
      interceptions: Number(r.interceptions),
      defensiveAwareness: Number(r.defensiveawareness),
      standingTackle: Number(r.standingtackle),
      aggression: Number(r.aggression),
      gkDiving: Number(r.gkdiving),
      gkHandling: Number(r.gkhandling),
      gkPositioning: Number(r.gkpositioning),
      gkReflexes: Number(r.gkreflexes),
    };

    const { base: playstylesBase, plus: playstylesPlus } = decodePlayStyles(
      Number(r.trait1),
      Number(r.trait2),
      Number(r.icontrait1),
      Number(r.icontrait2),
      psSlugById
    );
    const assignedRoleId = resolveAssignedRoleId(pack, pos1, attrs);
    const { birthDate, age } = decodeGregorianBirthdate(
      Number(r.birthdate),
      refYear
    );
    const baselineOvr = Number(r.overallrating);
    const parentTid = loanParentByPlayerExt.get(pid);
    const rawFirst = nameById.get(Number(r.firstnameid)) ?? '';
    const rawLast = nameById.get(Number(r.lastnameid)) ?? '';
    const rawCommon = nameById.get(Number(r.commonnameid)) ?? '';
    const firstName = rawFirst || rawCommon || `Player`;
    const lastName = rawLast || rawCommon || `${pid}`;
    const displayName = `${firstName} ${lastName}`.trim();

    const wp: WorldPlayer = {
      id: `player_${pid}`,
      externalId: pid,
      firstName,
      lastName,
      commonName: rawCommon,
      displayName,
      clubId: `club_${tid}`,
      nationalityId: nationsById.has(`nation_${r.nationality}`)
        ? `nation_${r.nationality}`
        : 'nation_0',
      birthDate,
      age,
      heightCm: Number(r.height),
      weightKg: Number(r.weight),
      preferredFoot: Number(r.preferredfoot) === 2 ? 'left' : 'right',
      weakFootStars: clamp(Number(r.weakfootabilitytypecode), 1, 5),
      skillMovesStars: clamp(Number(r.skillmoves), 1, 5),
      baselineOvr,
      dynamicOvrMod: 0,
      potential: Math.max(baselineOvr, Number(r.potential)),
      starRating: computeStarRating(pack, baselineOvr).stars,
      primaryPosition: pos1,
      secondaryPositions: Array.from(secSet),
      assignedRoleId,
      playstylesBase,
      playstylesPlus,
      jerseyNumber: Number(link.jerseynumber),
      contractValidUntilYear: Number(r.contractvaliduntil),
      onLoanFromClubId: parentTid ? `club_${parentTid}` : 'none',
      attributes: attrs,
    };

    playersById.set(wp.id, wp);
    let list = rosterByTeamExt.get(tid);
    if (!list) {
      list = [];
      rosterByTeamExt.set(tid, list);
    }
    list.push(wp);
  }

  // 8. Teamsheets & Rivals & Clubs
  const sheetByTeamExt = new Map<number, Record<string, any>>();
  for (const r of rawSheets) {
    sheetByTeamExt.set(Number(r.teamid), r);
  }

  const rivalsByTeamExt = new Map<number, Set<string>>();
  for (const r of rawRivals) {
    const t1 = Number(r.teamid1);
    const t2 = Number(r.teamid2);
    if (rawTeamsByExt.has(t1) && rawTeamsByExt.has(t2) && t1 !== t2) {
      let s1 = rivalsByTeamExt.get(t1);
      if (!s1) {
        s1 = new Set();
        rivalsByTeamExt.set(t1, s1);
      }
      s1.add(`club_${t2}`);
    }
  }

  const clubsById = new Map<string, WorldClub>();
  const sortedTeamIds = Array.from(rawTeamsByExt.keys()).sort((a, b) => a - b);

  for (const tid of sortedTeamIds) {
    const r = rawTeamsByExt.get(tid)!;
    const lid = teamToLeagueExt.get(tid)!;
    const clubId = `club_${tid}`;
    const roster = (rosterByTeamExt.get(tid) ?? []).sort(
      (a, b) => b.baselineOvr - a.baselineOvr || a.externalId - b.externalId
    );
    const rosterIds = roster.map((p) => p.id);
    const rosterSet = new Set(rosterIds);

    const sheet = sheetByTeamExt.get(tid);
    const startingXi: string[] = [];
    if (sheet) {
      for (let i = 0; i < 11; i++) {
        const pid = Number(sheet[`playerid${i}`]);
        const candidateId = `player_${pid}`;
        if (pid > 0 && rosterSet.has(candidateId) && !startingXi.includes(candidateId)) {
          startingXi.push(candidateId);
        }
      }
    }
    if (startingXi.length < 11) {
      for (const pid of rosterIds) {
        if (startingXi.length >= 11) break;
        if (!startingXi.includes(pid)) startingXi.push(pid);
      }
    }

    const stExt = teamToStadiumExt.get(tid);
    const stadium = stExt ? stadiumsByExt.get(stExt) : undefined;
    const manager = managersByTeamExt.get(tid);
    const ovr = Number(r.overallrating);

    const club: WorldClub = {
      id: clubId,
      externalId: tid,
      name: String(r.teamname || `Club ${tid}`),
      leagueId: `league_${lid}`,
      stadiumId: stadium ? stadium.id : 'stadium_none',
      stadiumName: stadium ? stadium.name : 'Municipal Stadium',
      managerId: manager ? manager.id : 'mgr_none',
      managerName: manager ? manager.name : 'Club Manager',
      primaryColor: rgbToHex(
        Number(r.teamcolor1r),
        Number(r.teamcolor1g),
        Number(r.teamcolor1b)
      ),
      secondaryColor: rgbToHex(
        Number(r.teamcolor2r),
        Number(r.teamcolor2g),
        Number(r.teamcolor2b)
      ),
      overallRating: ovr,
      attackRating: Number(r.attackrating),
      midfieldRating: Number(r.midfieldrating),
      defenseRating: Number(r.defenserating),
      starRating: computeStarRating(pack, ovr).stars,
      domesticPrestige: Number(r.domesticprestige),
      internationalPrestige: Number(r.internationalprestige),
      clubWorth: Number(r.clubworth),
      rivalClubIds: Array.from(rivalsByTeamExt.get(tid) ?? []).sort(),
      rosterPlayerIds: rosterIds,
      startingXiPlayerIds: startingXi,
    };

    clubsById.set(clubId, club);
    leaguesTemp.get(lid)!.clubIds.push(clubId);
  }

  const leaguesById = new Map<string, WorldLeague>();
  for (const l of leaguesTemp.values()) {
    leaguesById.set(l.id, {
      id: l.id,
      externalId: l.externalId,
      name: l.name,
      tier: l.tier,
      nationId: l.nationId,
      isWomen: l.isWomen,
      clubIds: l.clubIds,
    });
  }

  // 9. Competitions & Referees
  const competitionsById = new Map<string, WorldCompetition>();
  for (const r of rawCompetitions) {
    const cid = Number(r.competitionid);
    const isWomen = Number(r.iswomencompetition) === 1;
    if (!includeWomen && isWomen) continue;
    const compId = `comp_${cid}`;
    competitionsById.set(compId, {
      id: compId,
      externalId: cid,
      importance: Number(r.competitionimportance),
      hasVar: Number(r.has_var) === 1,
      subsOnBench: Number(r.subsonbench),
      isWomen,
      primaryColor: rgbToHex(
        Number(r.competitioncolor1r),
        Number(r.competitioncolor1g),
        Number(r.competitioncolor1b)
      ),
      secondaryColor: rgbToHex(
        Number(r.competitioncolor2r),
        Number(r.competitioncolor2g),
        Number(r.competitioncolor2b)
      ),
    });
  }

  const referees: WorldReferee[] = [];
  for (const r of rawReferees) {
    const lid = Number(r.leagueid);
    if (leagueFilter && !leagueFilter.has(lid)) continue;
    const refId = `ref_${r.refereeid}`;
    const name = `${String(r.firstname || '').trim()} ${String(r.surname || '').trim()}`.trim();
    referees.push({
      id: refId,
      externalId: Number(r.refereeid),
      name: name || `Referee ${r.refereeid}`,
      leagueId: leaguesById.has(`league_${lid}`) ? `league_${lid}` : 'league_other',
      foulStrictness: Number(r.foulstrictness),
      cardStrictness: Number(r.cardstrictness),
    });
  }

  // 10. Referential integrity verification
  let brokenReferences = 0;
  for (const league of leaguesById.values()) {
    for (const cid of league.clubIds) {
      if (!clubsById.has(cid)) brokenReferences++;
    }
  }
  for (const club of clubsById.values()) {
    if (!leaguesById.has(club.leagueId)) brokenReferences++;
    for (const pid of club.rosterPlayerIds) {
      if (!playersById.has(pid)) brokenReferences++;
    }
    for (const pid of club.startingXiPlayerIds) {
      if (!playersById.has(pid)) brokenReferences++;
    }
    for (const rid of club.rivalClubIds) {
      if (!clubsById.has(rid)) brokenReferences++;
    }
  }
  for (const player of playersById.values()) {
    if (!clubsById.has(player.clubId)) brokenReferences++;
    if (player.onLoanFromClubId !== 'none' && !clubsById.has(player.onLoanFromClubId)) {
      brokenReferences++;
    }
  }

  const integrityReport: WorldIntegrityReport = {
    leagueCount: leaguesById.size,
    clubCount: clubsById.size,
    playerCount: playersById.size,
    competitionCount: competitionsById.size,
    refereeCount: referees.length,
    brokenReferences,
    nullChecksPassed: true,
  };

  if (brokenReferences > 0) {
    throw new Error(
      `World adapter integrity failure: ${brokenReferences} broken references`
    );
  }

  return {
    nationsById,
    leaguesById,
    competitionsById,
    stadiumsById,
    managersById,
    referees,
    clubsById,
    playersById,
    integrityReport,
  };
}
