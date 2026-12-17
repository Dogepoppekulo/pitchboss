#!/usr/bin/env node
/**
 * Deterministic CLI importer for historical ClubElo ratings as of 2005-07-01.
 * Usage:
 *   node scripts/import-clubelo-2005.mjs --csv path/to/EloRatings.csv
 *   node scripts/import-clubelo-2005.mjs            (fetches http://api.clubelo.com/2005-07-01)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DB_PATH = resolve(ROOT, 'src/data-loader/real-world-db.json');
const OUT_PATH = resolve(ROOT, 'src/data-loader/seasons/clubelo-2005-07-01.json');
const TARGET_DATE = '2005-07-01';

const CLUBELO_ALIASES = {
  bayern: 'real-club-21',
  'bayern munich': 'real-club-21',
  'man united': 'real-club-11',
  'manchester united': 'real-club-11',
  milan: 'real-club-47',
  'ac milan': 'real-club-47',
  inter: 'real-club-44',
  roma: 'real-club-52',
  'real madrid': 'real-club-243',
  barcelona: 'real-club-241',
  juventus: 'real-club-45',
  chelsea: 'real-club-5',
  arsenal: 'real-club-1',
  liverpool: 'real-club-9',
  lyon: 'real-club-66',
  stuttgart: 'real-club-36',
  osasuna: 'real-club-479',
  'saint-etienne': 'real-club-1819',
  toulouse: 'real-club-1809',
  napoli: 'real-club-48',
  deportivo: 'real-club-242',
  atletico: 'real-club-240',
  betis: 'real-club-449',
  sevilla: 'real-club-481',
  valencia: 'real-club-461',
  villarreal: 'real-club-483',
  zaragoza: 'hist-05-club-zaragoza',
  bordeaux: 'hist-05-club-bordeaux',
  marseille: 'real-club-219',
  'paris sg': 'real-club-73',
  monaco: 'real-club-69',
  lille: 'real-club-65',
  lens: 'real-club-64',
  rennes: 'real-club-74',
  auxerre: 'real-club-57',
  schalke: 'real-club-34',
  werder: 'real-club-38',
  leverkusen: 'real-club-32',
  hamburg: 'real-club-28',
  dortmund: 'real-club-22',
  hertha: 'real-club-166',
  celtic: 'real-club-78',
  rangers: 'real-club-86',
  porto: 'real-club-236',
  benfica: 'real-club-234',
  sporting: 'real-club-237',
  ajax: 'real-club-245',
  psv: 'real-club-247',
  feyenoord: 'real-club-246',
  'cska moskva': 'hist-05-club-cska-moscow',
};

function normName(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildClubResolver() {
  const db = JSON.parse(readFileSync(DB_PATH, 'utf8'));
  const byNorm = new Map();
  for (const club of db.clubs) {
    byNorm.set(normName(club.name), club.id);
  }
  return (rawClubName) => {
    const k = normName(rawClubName);
    return CLUBELO_ALIASES[k] ?? byNorm.get(k) ?? null;
  };
}

function parseCsvLines(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const row = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = (cols[j] ?? '').trim();
    }
    rows.push(row);
  }
  return rows;
}

async function main() {
  const args = process.argv.slice(2);
  const csvFlagIdx = args.indexOf('--csv');
  const csvPath = csvFlagIdx !== -1 ? args[csvFlagIdx + 1] : undefined;
  const resolveClubId = buildClubResolver();

  let csvText = '';
  let sourceLabel = '';
  if (csvPath) {
    csvText = readFileSync(resolve(csvPath), 'utf8');
    sourceLabel = `local-csv:${csvPath}`;
  } else {
    const url = `http://api.clubelo.com/${TARGET_DATE}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`ClubElo HTTP ${res.status} from ${url}`);
    }
    csvText = await res.text();
    sourceLabel = url;
  }

  const parsed = parseCsvLines(csvText);
  const latestByClub = new Map();

  for (const row of parsed) {
    const clubName = row.club || row.team;
    const eloNum = Number(row.elo);
    if (!clubName || !Number.isFinite(eloNum)) continue;

    // Support both api.clubelo.com (From/To) and xgabora EloRatings.csv (Date)
    const rowDate = row.date || row.from || TARGET_DATE;
    if (rowDate > TARGET_DATE) continue;
    if (row.to && row.to < TARGET_DATE) continue;

    const clubId = resolveClubId(clubName);
    if (!clubId) continue;

    const prev = latestByClub.get(clubId);
    if (!prev || rowDate >= prev.date) {
      latestByClub.set(clubId, { date: rowDate, elo: Math.round(eloNum) });
    }
  }

  const ratings = {};
  for (const cid of Array.from(latestByClub.keys()).sort()) {
    ratings[cid] = latestByClub.get(cid).elo;
  }

  const payload = {
    asOf: TARGET_DATE,
    source: sourceLabel,
    ratings,
  };
  writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${Object.keys(ratings).length} ClubElo ratings (${TARGET_DATE}) to ${OUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
