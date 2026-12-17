import {
  DEFAULT_SEASON_DATABASE_ID,
  SeasonDatabaseId,
  normalizeSeasonDatabaseId,
} from '../core-domain/season-database';
import { ProceduralWorld } from './procedural-generator';
import { SEASON_00_OVERLAY } from './seasons/season-00-overlay';
import { SEASON_05_OVERLAY } from './seasons/season-05-overlay';
import { SEASON_10_OVERLAY } from './seasons/season-10-overlay';
import { SEASON_15_OVERLAY } from './seasons/season-15-overlay';
import { SEASON_20_OVERLAY } from './seasons/season-20-overlay';
import { SEASON_25_26_OVERLAY } from './seasons/season-25-26-overlay';
import { SEASON_26_27_OVERLAY } from './seasons/season-26-27-overlay';
import { buildRealWorldWithOverlay } from './world-builder-core';
import { SeasonOverlayAdapter } from './world-integrity-pipeline';

export { buildRealWorldWithOverlay } from './world-builder-core';

const SYNC_SEASON_OVERLAYS: Readonly<Record<SeasonDatabaseId, SeasonOverlayAdapter>> = {
  '26-27': SEASON_26_27_OVERLAY,
  '25-26': SEASON_25_26_OVERLAY,
  '20': SEASON_20_OVERLAY,
  '15': SEASON_15_OVERLAY,
  '10': SEASON_10_OVERLAY,
  '05': SEASON_05_OVERLAY,
  '00': SEASON_00_OVERLAY,
};

/**
 * Synchronous real-world builder for CLI benchmarks, tests, and Node tools.
 * Browser UI code should prefer `loadRealWorldAsync` to lazy-load only the chosen season chunk.
 */
export function buildRealWorld(
  seed: number,
  databaseSeason: SeasonDatabaseId = DEFAULT_SEASON_DATABASE_ID
): ProceduralWorld {
  const normalized = normalizeSeasonDatabaseId(databaseSeason);
  return buildRealWorldWithOverlay(seed, normalized, SYNC_SEASON_OVERLAYS[normalized]);
}
