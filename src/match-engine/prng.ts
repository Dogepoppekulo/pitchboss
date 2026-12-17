export interface SeededRng {
  nextFloat: () => number;
  nextInt: (min: number, max: number) => number;
  chance: (probability: number) => boolean;
  pick: <T>(items: readonly T[]) => T;
}

/**
 * Deterministic Mulberry32 PRNG for reproducible match simulations and CLI benchmarks.
 */
export function createRng(seed: number): SeededRng {
  let state = seed >>> 0;
  if (state === 0) state = 0x6d2b79f5;

  const nextFloat = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextInt = (min: number, max: number): number => {
    if (max <= min) return min;
    return Math.floor(nextFloat() * (max - min + 1)) + min;
  };

  const chance = (probability: number): boolean => {
    return nextFloat() < probability;
  };

  const pick = <T>(items: readonly T[]): T => {
    return items[Math.floor(nextFloat() * items.length)];
  };

  return { nextFloat, nextInt, chance, pick };
}
