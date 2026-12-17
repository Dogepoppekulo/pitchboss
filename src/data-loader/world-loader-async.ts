import type { ProceduralWorld } from './procedural-generator';

const cachedWorlds = new Map<number, Promise<ProceduralWorld>>();

/**
 * Dynamically imports `real-world-loader` (and its heavy JSON datasets
 * `real-world-db.json` and `legacy-uefa-hydration.json`) on demand so the
 * initial application bundle and career worker stay lightweight.
 */
export function loadRealWorldAsync(seed: number): Promise<ProceduralWorld> {
  const existing = cachedWorlds.get(seed);
  if (existing) return existing;

  const promise = import('./real-world-loader').then((mod) =>
    mod.buildRealWorld(seed)
  );
  cachedWorlds.set(seed, promise);
  return promise;
}
