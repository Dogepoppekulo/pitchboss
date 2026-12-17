import {
  DEFAULT_SEASON_DATABASE_ID,
  SeasonDatabaseId,
  normalizeSeasonDatabaseId,
} from '../core-domain/season-database';
import type { ProceduralWorld } from './procedural-generator';
import type { SeasonOverlayAdapter } from './world-integrity-pipeline';

const cachedWorlds = new Map<string, Promise<ProceduralWorld>>();

/**
 * Dynamically imports only the requested seasonal overlay chunk (`season-db-26-27`,
 * `season-db-25-26`, `season-db-20`, `season-db-15`, `season-db-10`, `season-db-05`,
 * or `season-db-00`) on demand.
 */
export function loadSeasonOverlayAsync(
  databaseSeason: SeasonDatabaseId = DEFAULT_SEASON_DATABASE_ID
): Promise<SeasonOverlayAdapter> {
  const normalized = normalizeSeasonDatabaseId(databaseSeason);
  switch (normalized) {
    case '25-26':
      return import('./seasons/season-25-26-overlay').then((m) => m.SEASON_25_26_OVERLAY);
    case '20':
      return import('./seasons/season-20-overlay').then((m) => m.SEASON_20_OVERLAY);
    case '15':
      return import('./seasons/season-15-overlay').then((m) => m.SEASON_15_OVERLAY);
    case '10':
      return import('./seasons/season-10-overlay').then((m) => m.SEASON_10_OVERLAY);
    case '05':
      return import('./seasons/season-05-overlay').then((m) => m.SEASON_05_OVERLAY);
    case '00':
      return import('./seasons/season-00-overlay').then((m) => m.SEASON_00_OVERLAY);
    case '26-27':
    default:
      return import('./seasons/season-26-27-overlay').then((m) => m.SEASON_26_27_OVERLAY);
  }
}

/**
 * Dynamically imports `world-builder-core` (and its heavy JSON datasets
 * `real-world-db.json` and `legacy-uefa-hydration.json`) together with ONLY the
 * chosen seasonal database overlay chunk so the initial application bundle,
 * career worker, and non-selected season databases stay unloaded until needed.
 */
export function loadRealWorldAsync(
  seed: number,
  databaseSeason: SeasonDatabaseId = DEFAULT_SEASON_DATABASE_ID
): Promise<ProceduralWorld> {
  const normalized = normalizeSeasonDatabaseId(databaseSeason);
  const cacheKey = `${normalized}::${seed}`;
  const existing = cachedWorlds.get(cacheKey);
  if (existing) return existing;

  const promise = Promise.all([
    import('./world-builder-core'),
    loadSeasonOverlayAsync(normalized),
  ]).then(([coreMod, overlay]) =>
    coreMod.buildRealWorldWithOverlay(seed, normalized, overlay)
  );
  cachedWorlds.set(cacheKey, promise);
  return promise;
}
