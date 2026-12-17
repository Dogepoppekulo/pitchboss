import fs from 'node:fs';
import path from 'node:path';

const LEGACY_DIR = 'E:\\fc26_estrazioni\\_normalized_json\\legacy_db';
const OUT_FILE = path.resolve('src/data-loader/legacy-uefa-hydration.json');

function readRows(name) {
  const raw = JSON.parse(fs.readFileSync(path.join(LEGACY_DIR, `${name}.json`), 'utf8'));
  return raw.rows ?? [];
}

function normKey(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const EA_POS_TO_PB = {
  0: 'GK',
  1: 'RB',
  2: 'RB',
  3: 'RB',
  4: 'CB',
  5: 'CB',
  6: 'CB',
  7: 'LB',
  8: 'LB',
  9: 'RWB',
  10: 'CDM',
  11: 'CDM',
  12: 'RM',
  13: 'CM',
  14: 'CM',
  15: 'CM',
  16: 'LM',
  17: 'CAM',
  18: 'CAM',
  19: 'CAM',
  20: 'CAM',
  21: 'CAM',
  22: 'RW',
  23: 'RW',
  24: 'ST',
  25: 'ST',
  26: 'ST',
  27: 'LW',
};

const clamp = (v, min, max) => Math.max(min, Math.min(max, Math.round(v)));

function rgbToHex(r, g, b) {
  const h = (n) => clamp(Number(n) || 0, 0, 255).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function decodeAge(birthdateInt) {
  // EA Gregorian days since 1582-10-15 -> approx years to 2026-08-01
  const n = Number(birthdateInt);
  if (!Number.isFinite(n) || n <= 0) return 24;
  const epochMs = Date.UTC(1582, 9, 15) + n * 86_400_000;
  const refMs = Date.UTC(2026, 7, 1);
  const age = Math.floor((refMs - epochMs) / (365.2425 * 86_400_000));
  return clamp(age, 16, 42);
}

function singleWordName(raw, fallback) {
  const clean = String(raw ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!clean) return fallback;
  return clean;
}

function main() {
  const players = readRows('players');
  const playernames = readRows('playernames');
  const teams = readRows('teams');
  const leagueTeamLinks = readRows('leagueteamlinks');
  const teamPlayerLinks = readRows('teamplayerlinks');
  const playerLoans = readRows('playerloans');
  const nations = readRows('nations');
  const managers = readRows('manager');
  const stadiums = readRows('stadiums');
  const teamStadiumLinks = readRows('teamstadiumlinks');
  const playstylesTbl = readRows('playstyles');

  const nameById = new Map();
  for (const r of playernames) {
    const val = String(r.name ?? '').trim();
    if (val) nameById.set(Number(r.nameid), val);
  }

  const nationById = new Map();
  for (const n of nations) {
    nationById.set(Number(n.nationid), String(n.nationname || 'Unknown'));
  }

  const stadiumById = new Map();
  for (const s of stadiums) {
    stadiumById.set(Number(s.stadiumid), {
      name: String(s.name || 'Municipal Stadium'),
      capacity: clamp(Number(s.capacity) || 18000, 2000, 95000),
    });
  }

  const stadiumByTeamId = new Map();
  for (const l of teamStadiumLinks) {
    stadiumByTeamId.set(Number(l.teamid), Number(l.stadiumid));
  }

  const managerByTeamId = new Map();
  for (const m of managers) {
    const tid = Number(m.teamid);
    if (tid > 0 && !managerByTeamId.has(tid)) {
      const fn = String(m.firstname || '').trim();
      const sn = String(m.surname || '').trim();
      managerByTeamId.set(tid, {
        name: `${fn} ${sn}`.trim() || 'Club Manager',
        nationality: nationById.get(Number(m.nationality)) ?? 'Unknown',
      });
    }
  }

  const teamById = new Map();
  for (const t of teams) teamById.set(Number(t.teamid), t);

  const playerById = new Map();
  for (const p of players) playerById.set(Number(p.playerid), p);

  const psSlugByBit = new Map();
  for (const ps of playstylesTbl) {
    psSlugByBit.set(Number(ps.playstyleid), String(ps.playstylename || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'));
  }

  // Target leagues & ROW European clubs
  const TARGET_LEAGUE_IDS = new Set([1, 41, 65, 66, 80, 330]);
  const ROW_EUROPEAN_NAMES = new Set([
    'slaviapraha',
    'spartapraha',
    'viktoriaplzen',
    'dinamozagreb',
    'hajduksplit',
    'shakhtardonetsk',
    'dynamokyiv',
    'apoelnicosiafc',
    'ferencvarositc',
    'qarabagfk',
    'hjkhelsinki',
  ]);

  const targetTeamIds = new Set();
  const teamLeagueMap = new Map();
  for (const l of leagueTeamLinks) {
    const lid = Number(l.leagueid);
    const tid = Number(l.teamid);
    teamLeagueMap.set(tid, lid);
    if (TARGET_LEAGUE_IDS.has(lid)) {
      targetTeamIds.add(tid);
    } else if (lid === 76) {
      const t = teamById.get(tid);
      if (t && ROW_EUROPEAN_NAMES.has(normKey(t.teamname))) {
        targetTeamIds.add(tid);
      }
    }
  }

  // Group player IDs by team & reverse map playerid -> current teamid
  const playersByTeam = new Map();
  const teamByPlayerId = new Map();
  for (const link of teamPlayerLinks) {
    const tid = Number(link.teamid);
    const pid = Number(link.playerid);
    if (tid > 0 && pid > 0 && !teamByPlayerId.has(pid)) {
      teamByPlayerId.set(pid, tid);
    }
    if (!targetTeamIds.has(tid)) continue;
    if (!playersByTeam.has(tid)) playersByTeam.set(tid, []);
    playersByTeam.get(tid).push(pid);
  }

  // Map active loans by playerid
  const loanByPlayerId = new Map();
  const allLoans = [];
  for (const l of playerLoans) {
    const pid = Number(l.playerid);
    const parentTid = Number(l.teamidloanedfrom);
    const curTid = teamByPlayerId.get(pid);
    const parentTeam = teamById.get(parentTid);
    const curTeam = curTid ? teamById.get(curTid) : undefined;
    const pl = playerById.get(pid);
    if (parentTeam && curTeam && pl && parentTid !== curTid) {
      const fn = singleWordName(nameById.get(Number(pl.firstnameid)), '');
      const ln = singleWordName(nameById.get(Number(pl.lastnameid)), '');
      const cn = singleWordName(nameById.get(Number(pl.commonnameid)), '');
      const firstName = fn || cn || 'Player';
      const lastName = ln || cn || String(pid);
      loanByPlayerId.set(pid, String(parentTeam.teamname));
      allLoans.push({
        legacyPlayerId: pid,
        firstName,
        lastName,
        parentClubKey: normKey(parentTeam.teamname),
        parentClubName: String(parentTeam.teamname),
        loanClubKey: normKey(curTeam.teamname),
        loanClubName: String(curTeam.teamname),
      });
    }
  }

  const hydratedClubs = [];
  let totalPlayersHydrated = 0;

  for (const tid of targetTeamIds) {
    const t = teamById.get(tid);
    if (!t) continue;
    const pids = playersByTeam.get(tid) ?? [];
    const stId = stadiumByTeamId.get(tid);
    const st = stId ? stadiumById.get(stId) : null;
    const mgr = managerByTeamId.get(tid);

    const roster = [];
    for (const pid of pids) {
      const p = playerById.get(pid);
      if (!p) continue;
      const fn = singleWordName(nameById.get(Number(p.firstnameid)), '');
      const ln = singleWordName(nameById.get(Number(p.lastnameid)), '');
      const cn = singleWordName(nameById.get(Number(p.commonnameid)), '');
      const firstName = fn || cn || 'Player';
      const lastName = ln || cn || String(pid);

      const primaryPos = EA_POS_TO_PB[Number(p.preferredposition1)] ?? 'CM';
      const secSet = new Set();
      for (const field of ['preferredposition2', 'preferredposition3', 'preferredposition4']) {
        const val = Number(p[field]);
        if (val >= 0 && EA_POS_TO_PB[val] && EA_POS_TO_PB[val] !== primaryPos) {
          secSet.add(EA_POS_TO_PB[val]);
        }
      }

      const ovr = clamp(Number(p.overallrating) || 64, 48, 95);
      const potential = Math.max(ovr, clamp(Number(p.potential) || ovr, 50, 96));
      const isGk = primaryPos === 'GK';

      const pace = isGk
        ? clamp(((Number(p.gkdiving) || ovr) + (Number(p.gkreflexes) || ovr)) / 2, 40, 95)
        : clamp(((Number(p.acceleration) || 60) + (Number(p.sprintspeed) || 60)) / 2, 35, 98);
      const shooting = isGk
        ? clamp(((Number(p.gkkicking) || ovr) + (Number(p.gkhandling) || ovr)) / 2, 38, 95)
        : clamp(((Number(p.finishing) || 55) + (Number(p.shotpower) || 60) + (Number(p.longshots) || 55)) / 3, 30, 98);
      const passing = isGk
        ? clamp(Number(p.gkkicking) || ovr, 38, 95)
        : clamp(((Number(p.vision) || 58) + (Number(p.shortpassing) || 62) + (Number(p.longpassing) || 58) + (Number(p.crossing) || 55)) / 4, 35, 98);
      const dribbling = isGk
        ? clamp(Number(p.gkreflexes) || ovr, 40, 95)
        : clamp(((Number(p.agility) || 60) + (Number(p.balance) || 60) + (Number(p.ballcontrol) || 62) + (Number(p.dribbling) || 60)) / 4, 35, 98);
      const defending = isGk
        ? clamp(((Number(p.gkpositioning) || ovr) + (Number(p.gkhandling) || ovr)) / 2, 40, 95)
        : clamp(((Number(p.interceptions) || 55) + (Number(p.defensiveawareness) || 55) + (Number(p.standingtackle) || 55) + (Number(p.slidingtackle) || 54)) / 4, 25, 98);
      const physical = clamp(((Number(p.jumping) || 60) + (Number(p.stamina) || 64) + (Number(p.strength) || 62) + (Number(p.aggression) || 58)) / 4, 38, 98);

      const contractYear = Number(p.contractvaliduntil) || 2028;
      const contractYearsLeft = clamp(contractYear - 2026, 1, 5);

      roster.push({
        legacyPlayerId: pid,
        firstName,
        lastName,
        age: decodeAge(p.birthdate),
        nationality: nationById.get(Number(p.nationality)) ?? 'Unknown',
        heightCm: clamp(Number(p.height) || 180, 160, 206),
        weightKg: clamp(Number(p.weight) || 75, 55, 102),
        preferredFoot: Number(p.preferredfoot) === 2 ? 'Left' : 'Right',
        weakFoot: clamp(Number(p.weakfootabilitytypecode) || 3, 1, 5),
        skillMoves: clamp(Number(p.skillmoves) || 3, 1, 5),
        baselineOvr: ovr,
        potential,
        primaryPosition: primaryPos,
        secondaryPositions: Array.from(secSet).slice(0, 6),
        attributes: { pace, shooting, passing, dribbling, defending, physical },
        contractYearsLeft,
        loanParentClubKey: loanByPlayerId.has(pid) ? normKey(loanByPlayerId.get(pid)) : null,
      });
    }

    roster.sort((a, b) => b.baselineOvr - a.baselineOvr);
    totalPlayersHydrated += roster.length;

    hydratedClubs.push({
      legacyTeamId: tid,
      legacyLeagueId: teamLeagueMap.get(tid),
      clubKey: normKey(t.teamname),
      name: String(t.teamname),
      overallRating: clamp(Number(t.overallrating) || 65, 50, 92),
      primaryColor: rgbToHex(t.teamcolor1r, t.teamcolor1g, t.teamcolor1b),
      secondaryColor: rgbToHex(t.teamcolor2r, t.teamcolor2g, t.teamcolor2b),
      stadiumName: st?.name ?? `${String(t.teamname)} Arena`,
      stadiumCapacity: st?.capacity ?? 18000,
      manager: mgr ?? { name: 'Club Manager', nationality: 'Unknown' },
      players: roster,
    });
  }

  const out = {
    generatedAt: new Date().toISOString(),
    clubCount: hydratedClubs.length,
    playerCount: totalPlayersHydrated,
    loanCount: allLoans.length,
    clubs: hydratedClubs,
    loans: allLoans,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(out), 'utf8');
  console.log(`Wrote ${OUT_FILE}: ${hydratedClubs.length} clubs, ${totalPlayersHydrated} players, ${allLoans.length} total loans.`);
}

main();
