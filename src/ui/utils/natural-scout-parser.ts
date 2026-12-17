import { FREE_AGENT_CLUB_ID, Position } from '../../core-domain/types';

export interface ParsedScoutFilterPatch {
  posFilter?: 'ALL' | Position;
  minAge?: number;
  maxAge?: number;
  minOvr?: number;
  nationalityFilter?: string;
  countryFilter?: string;
  lastNameQuery?: string;
}

export interface ParsedScoutResult {
  patch: ParsedScoutFilterPatch;
  summaryTags: string[];
}

const POSITION_SYNONYMS: Record<string, Position> = {
  gk: 'GK',
  portiere: 'GK',
  goalkeeper: 'GK',
  cb: 'CB',
  dc: 'CB',
  difensore: 'CB',
  centrale: 'CB',
  lb: 'LB',
  ts: 'LB',
  lwb: 'LWB',
  rb: 'RB',
  td: 'RB',
  rwb: 'RWB',
  cdm: 'CDM',
  cdc: 'CDM',
  mediano: 'CDM',
  cm: 'CM',
  cc: 'CM',
  centrocampista: 'CM',
  cam: 'CAM',
  coc: 'CAM',
  trequartista: 'CAM',
  lm: 'LM',
  es: 'LM',
  rm: 'RM',
  ed: 'RM',
  lw: 'LW',
  as: 'LW',
  rw: 'RW',
  ad: 'RW',
  st: 'ST',
  att: 'ST',
  attaccante: 'ST',
  punta: 'ST',
  striker: 'ST',
};

const NATIONALITY_SYNONYMS: Record<string, string> = {
  italiano: 'Italy',
  italiana: 'Italy',
  italia: 'Italy',
  italy: 'Italy',
  spagnolo: 'Spain',
  spagnola: 'Spain',
  spagna: 'Spain',
  spain: 'Spain',
  francese: 'France',
  francia: 'France',
  france: 'France',
  tedesco: 'Germany',
  tedesca: 'Germany',
  germania: 'Germany',
  germany: 'Germany',
  inglese: 'England',
  inghilterra: 'England',
  england: 'England',
  portoghese: 'Portugal',
  portogallo: 'Portugal',
  portugal: 'Portugal',
  olandese: 'Netherlands',
  olanda: 'Netherlands',
  netherlands: 'Netherlands',
  belga: 'Belgium',
  belgio: 'Belgium',
  belgium: 'Belgium',
  brasiliano: 'Brazil',
  brasiliana: 'Brazil',
  brasile: 'Brazil',
  brazil: 'Brazil',
  argentino: 'Argentina',
  argentina: 'Argentina',
  turco: 'Turkey',
  turchia: 'Turkey',
  turkey: 'Turkey',
  greco: 'Greece',
  grecia: 'Greece',
  greece: 'Greece',
  scozzese: 'Scotland',
  scozia: 'Scotland',
  scotland: 'Scotland',
  svedese: 'Sweden',
  svezia: 'Sweden',
  sweden: 'Sweden',
  svizzero: 'Switzerland',
  svizzera: 'Switzerland',
  switzerland: 'Switzerland',
};

const STOP_WORDS = new Set([
  'cerca',
  'trova',
  'giocatore',
  'giocatori',
  'con',
  'senza',
  'sotto',
  'sopra',
  'di',
  'da',
  'per',
  'un',
  'una',
  'il',
  'la',
  'in',
  'del',
  'della',
  'anni',
  'eta',
  'età',
  'ovr',
  'overall',
  'min',
  'gratis',
  'zero',
]);

/**
 * Deterministic Italian/English natural-language parser for Global Scout queries.
 * Example: "mediano U23 italiano 75+" -> { posFilter: 'CDM', maxAge: 23, nationalityFilter: 'Italy', minOvr: 75 }
 */
export function parseNaturalScoutQuery(
  rawQuery: string,
  availableNationalities: string[]
): ParsedScoutResult {
  const query = rawQuery.trim();
  if (!query) return { patch: {}, summaryTags: [] };

  const patch: ParsedScoutFilterPatch = {};
  const summaryTags: string[] = [];
  const lower = query.toLowerCase();

  // 1. Free agents
  if (/\b(svincolat[io]|free\s*agent[s]?|parametro\s*zero)\b/i.test(lower)) {
    patch.countryFilter = FREE_AGENT_CLUB_ID;
    summaryTags.push('Solo Svincolati');
  }

  // 2. Age range (e.g., "18-23", "u21", "under 23", "over 30")
  const ageRangeMatch = lower.match(/\b(\d{2})\s*[-–]\s*(\d{2})\b/);
  if (ageRangeMatch) {
    const a = Math.max(15, Math.min(45, Number(ageRangeMatch[1])));
    const b = Math.max(a, Math.min(45, Number(ageRangeMatch[2])));
    patch.minAge = a;
    patch.maxAge = b;
    summaryTags.push(`Età ${a}-${b}`);
  } else {
    const underMatch = lower.match(/\b(?:u|under)\s*(\d{2})\b/);
    if (underMatch) {
      const cap = Math.max(16, Math.min(40, Number(underMatch[1])));
      patch.minAge = 15;
      patch.maxAge = cap;
      summaryTags.push(`U${cap}`);
    }
    const overAgeMatch = lower.match(/\bover\s*(\d{2})\b/);
    if (overAgeMatch) {
      const floor = Math.max(16, Math.min(40, Number(overAgeMatch[1])));
      patch.minAge = floor;
      summaryTags.push(`Età ${floor}+`);
    }
  }

  // 3. OVR threshold ("80+", "ovr 78", "min 75")
  const ovrPlusMatch = lower.match(/\b(\d{2})\+(?!\w)/);
  const ovrKeywordMatch = lower.match(/\b(?:ovr|overall|min)\s*(\d{2})\b/);
  const ovrNum = ovrPlusMatch ? Number(ovrPlusMatch[1]) : ovrKeywordMatch ? Number(ovrKeywordMatch[1]) : null;
  if (ovrNum !== null && ovrNum >= 45 && ovrNum <= 95) {
    patch.minOvr = ovrNum;
    summaryTags.push(`OVR ${ovrNum}+`);
  }

  // 4. Multi-word position phrases first
  if (/\bdifensore\s+centrale\b/.test(lower)) {
    patch.posFilter = 'CB';
    summaryTags.push('Pos: CB');
  } else if (/\bterzino\s+sinistro\b/.test(lower)) {
    patch.posFilter = 'LB';
    summaryTags.push('Pos: LB');
  } else if (/\bterzino\s+destro\b/.test(lower)) {
    patch.posFilter = 'RB';
    summaryTags.push('Pos: RB');
  } else if (/\bala\s+sinistra\b/.test(lower)) {
    patch.posFilter = 'LW';
    summaryTags.push('Pos: LW');
  } else if (/\bala\s+destra\b/.test(lower)) {
    patch.posFilter = 'RW';
    summaryTags.push('Pos: RW');
  }

  // 5. Token scan for single-word positions, nationalities & remaining surname
  const natLookup = new Map(availableNationalities.map((n) => [n.toLowerCase(), n]));
  const tokens = lower
    .replace(/\b(\d{2})\s*[-–]\s*(\d{2})\b/g, ' ')
    .replace(/\b(?:u|under|over)\s*\d{2}\b/g, ' ')
    .replace(/\b(?:ovr|overall|min)\s*\d{2}\b/g, ' ')
    .replace(/\b(\d{2})\+(?!\w)/g, ' ')
    .replace(/\b(svincolat[io]|free\s*agent[s]?|parametro\s*zero)\b/g, ' ')
    .replace(/\b(difensore\s+centrale|terzino\s+sinistro|terzino\s+destro|ala\s+sinistra|ala\s+destra)\b/g, ' ')
    .split(/[\s,;]+/)
    .filter(Boolean);

  const leftoverTokens: string[] = [];
  for (const tok of tokens) {
    if (!patch.posFilter && POSITION_SYNONYMS[tok]) {
      patch.posFilter = POSITION_SYNONYMS[tok];
      summaryTags.push(`Pos: ${patch.posFilter}`);
      continue;
    }
    if (!patch.nationalityFilter && NATIONALITY_SYNONYMS[tok]) {
      const mapped = NATIONALITY_SYNONYMS[tok];
      if (natLookup.has(mapped.toLowerCase())) {
        patch.nationalityFilter = natLookup.get(mapped.toLowerCase());
        summaryTags.push(`Naz: ${patch.nationalityFilter}`);
        continue;
      }
    }
    if (!patch.nationalityFilter && natLookup.has(tok)) {
      patch.nationalityFilter = natLookup.get(tok);
      summaryTags.push(`Naz: ${patch.nationalityFilter}`);
      continue;
    }
    if (STOP_WORDS.has(tok) || /^\d+$/.test(tok)) continue;
    leftoverTokens.push(tok);
  }

  if (leftoverTokens.length > 0) {
    patch.lastNameQuery = leftoverTokens.join(' ');
    summaryTags.push(`Nome: "${patch.lastNameQuery}"`);
  }

  return { patch, summaryTags };
}
