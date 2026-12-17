import { createRng, SeededRng } from '../prng';
import { SimCurve } from './types';

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Pure, deterministic evaluation of a normalized FC FloatCurve.
 * Clamps x to [minX, maxX] and interpolates linearly or via cubic Hermite spline.
 */
export function evalCurve(curve: SimCurve, x: number): number {
  const pts = curve.points;
  if (pts.length === 0) return 0;

  const minX = Math.min(curve.minX, curve.maxX);
  const maxX = Math.max(curve.minX, curve.maxX);
  const cx = clamp(x, minX, maxX);

  if (pts.length === 1 || cx <= pts[0].x) {
    return Number.isFinite(pts[0].y) ? pts[0].y : 0;
  }
  const last = pts[pts.length - 1];
  if (cx >= last.x) {
    return Number.isFinite(last.y) ? last.y : 0;
  }

  let idx = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    if (cx <= pts[i + 1].x) {
      idx = i;
      break;
    }
  }

  const p0 = pts[idx];
  const p1 = pts[idx + 1];
  const dx = p1.x - p0.x;
  if (dx <= 1e-9) {
    return Number.isFinite(p1.y) ? p1.y : 0;
  }

  const t = clamp((cx - p0.x) / dx, 0, 1);

  if (p0.curveType === 'linear' && p1.curveType === 'linear') {
    const val = p0.y + (p1.y - p0.y) * t;
    return Number.isFinite(val) ? val : p0.y;
  }

  // Cubic Hermite spline using tangent slopes (dy / dx)
  const m0 = Math.abs(p0.outTangentX) > 1e-6 ? p0.outTangentY / p0.outTangentX : 0;
  const m1 = Math.abs(p1.inTangentX) > 1e-6 ? p1.inTangentY / p1.inTangentX : 0;

  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  const result = h00 * p0.y + h10 * dx * m0 + h01 * p1.y + h11 * dx * m1;
  return Number.isFinite(result) ? result : p0.y;
}

/**
 * Deterministic 32-bit seed derived from matchId, minute, tickIndex, and optional salt.
 * Uses FNV-1a followed by a Murmur3/SplitMix finalizer avalanche.
 */
export function deriveTickSeed(
  matchId: string,
  minute: number,
  tickIndex: number,
  salt = 'default'
): number {
  const key = `${matchId}|${minute}|${tickIndex}|${salt}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  const seed = h >>> 0;
  return seed === 0 ? 0x6d2b79f5 : seed;
}

export function createDerivedTickRng(
  matchId: string,
  minute: number,
  tickIndex: number,
  salt = 'default'
): SeededRng {
  return createRng(deriveTickSeed(matchId, minute, tickIndex, salt));
}
