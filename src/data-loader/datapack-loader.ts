import { CareerState, DataPack } from '../core-domain/types';

export interface DataPackValidationResult {
  valid: boolean;
  errors: string[];
  pack?: DataPack;
}

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function validateDataPack(raw: unknown): DataPackValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['Data Pack root must be a JSON object.'] };
  }

  const obj = raw as Record<string, unknown>;
  if (typeof obj.packId !== 'string' || obj.packId.trim().length < 2) {
    errors.push('Missing or invalid "packId" (string >= 2 chars).');
  }
  if (typeof obj.name !== 'string' || obj.name.trim().length < 2) {
    errors.push('Missing or invalid "name" (string >= 2 chars).');
  }
  if (typeof obj.version !== 'string' || obj.version.trim().length < 1) {
    errors.push('Missing or invalid "version" string.');
  }

  if (obj.leagues !== undefined) {
    if (!Array.isArray(obj.leagues)) {
      errors.push('"leagues" must be an array.');
    } else {
      obj.leagues.forEach((l, idx) => {
        if (!l || typeof l !== 'object' || typeof (l as Record<string, unknown>).id !== 'string') {
          errors.push(`leagues[${idx}] must have a string "id".`);
        }
      });
    }
  }

  if (obj.clubs !== undefined) {
    if (!Array.isArray(obj.clubs)) {
      errors.push('"clubs" must be an array.');
    } else {
      obj.clubs.forEach((c, idx) => {
        if (!c || typeof c !== 'object') {
          errors.push(`clubs[${idx}] must be an object.`);
          return;
        }
        const rec = c as Record<string, unknown>;
        if (typeof rec.id !== 'string') errors.push(`clubs[${idx}] missing string "id".`);
        if (rec.primaryColor !== undefined && (typeof rec.primaryColor !== 'string' || !HEX_COLOR_RE.test(rec.primaryColor))) {
          errors.push(`clubs[${idx}].primaryColor must be a #RRGGBB hex color.`);
        }
        if (rec.secondaryColor !== undefined && (typeof rec.secondaryColor !== 'string' || !HEX_COLOR_RE.test(rec.secondaryColor))) {
          errors.push(`clubs[${idx}].secondaryColor must be a #RRGGBB hex color.`);
        }
      });
    }
  }

  if (obj.players !== undefined) {
    if (!Array.isArray(obj.players)) {
      errors.push('"players" must be an array.');
    } else {
      obj.players.forEach((p, idx) => {
        if (!p || typeof p !== 'object' || typeof (p as Record<string, unknown>).id !== 'string') {
          errors.push(`players[${idx}] must have a string "id".`);
        }
      });
    }
  }

  if (obj.referees !== undefined) {
    if (!Array.isArray(obj.referees)) {
      errors.push('"referees" must be an array.');
    } else {
      obj.referees.forEach((r, idx) => {
        if (!r || typeof r !== 'object' || typeof (r as Record<string, unknown>).id !== 'string') {
          errors.push(`referees[${idx}] must have a string "id".`);
        }
      });
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, errors: [], pack: obj as unknown as DataPack };
}

export interface DataPackApplySummary {
  leaguesUpdated: number;
  clubsUpdated: number;
  playersUpdated: number;
  refereesUpdated: number;
}

export function applyDataPackToCareerState(
  state: CareerState,
  pack: DataPack
): { state: CareerState; summary: DataPackApplySummary } {
  const summary: DataPackApplySummary = {
    leaguesUpdated: 0,
    clubsUpdated: 0,
    playersUpdated: 0,
    refereesUpdated: 0,
  };

  let nextLeagues = state.leagues;
  if (pack.leagues?.length) {
    const byId = new Map(pack.leagues.map((l) => [l.id, l]));
    nextLeagues = state.leagues.map((league) => {
      const ov = byId.get(league.id);
      if (!ov) return league;
      summary.leaguesUpdated += 1;
      return {
        ...league,
        name: ov.name ?? league.name,
        shortName: ov.shortName ?? league.shortName,
        country: ov.country ?? league.country,
      };
    });
  }

  const nextClubs = { ...state.clubs };
  if (pack.clubs?.length) {
    for (const ov of pack.clubs) {
      const existing = nextClubs[ov.id];
      if (!existing) continue;
      summary.clubsUpdated += 1;
      nextClubs[ov.id] = {
        ...existing,
        name: ov.name ?? existing.name,
        shortName: ov.shortName ?? existing.shortName,
        stadiumName: ov.stadiumName ?? existing.stadiumName,
        manager: ov.managerName ? { ...existing.manager, name: ov.managerName } : existing.manager,
        primaryColor: ov.primaryColor ?? existing.primaryColor,
        secondaryColor: ov.secondaryColor ?? existing.secondaryColor,
      };
    }
  }

  const nextPlayers = { ...state.players };
  if (pack.players?.length) {
    for (const ov of pack.players) {
      const existing = nextPlayers[ov.id];
      if (!existing) continue;
      summary.playersUpdated += 1;
      nextPlayers[ov.id] = {
        ...existing,
        firstName: ov.firstName ?? existing.firstName,
        lastName: ov.lastName ?? existing.lastName,
        nationality: ov.nationality ?? existing.nationality,
      };
    }
  }

  const nextReferees = { ...state.referees };
  if (pack.referees?.length) {
    for (const ov of pack.referees) {
      const existing = nextReferees[ov.id];
      if (!existing) continue;
      summary.refereesUpdated += 1;
      nextReferees[ov.id] = {
        ...existing,
        name: ov.name ?? existing.name,
      };
    }
  }

  return {
    state: {
      ...state,
      activeDataPackName: `${pack.name} (${pack.version})`,
      leagues: nextLeagues,
      clubs: nextClubs,
      players: nextPlayers,
      referees: nextReferees,
    },
    summary,
  };
}
