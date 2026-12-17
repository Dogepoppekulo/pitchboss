import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface DonutSegment {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  color: string;
}

interface MorphDonutChartProps {
  segments: DonutSegment[];
  centerValue: string;
  centerLabel: string;
  size?: number;
  thickness?: number;
}

function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  return (t: number) => {
    let lo = 0;
    let hi = 1;
    let u = t;
    for (let i = 0; i < 24; i++) {
      u = (lo + hi) / 2;
      const x = 3 * u * (1 - u) * (1 - u) * x1 + 3 * u * u * (1 - u) * x2 + u * u * u;
      if (x < t) lo = u;
      else hi = u;
    }
    return 3 * u * (1 - u) * (1 - u) * y1 + 3 * u * u * (1 - u) * y2 + u * u * u;
  };
}

function ringPath(
  cx: number,
  cy: number,
  ro: number,
  ri: number,
  a0: number,
  a1: number,
  gap: number,
  cr: number
): string {
  const Ro = ro - cr;
  const Ri = ri + cr;
  const h = gap / 2 + cr;
  if (Ro <= Ri || Ro <= 0 || Ri <= 0) return '';
  const dO = Math.asin(Math.min(1, h / Ro));
  const dI = Math.asin(Math.min(1, h / Ri));
  const o0 = a0 + dO;
  const o1 = a1 - dO;
  const i0 = a0 + dI;
  const i1 = a1 - dI;
  if (i1 - i0 <= 0 || o1 - o0 <= 0) return '';
  const pt = (r: number, a: number) =>
    `${(cx + r * Math.sin(a)).toFixed(3)} ${(cy - r * Math.cos(a)).toFixed(3)}`;
  const lo = o1 - o0 > Math.PI ? 1 : 0;
  const li = i1 - i0 > Math.PI ? 1 : 0;
  return `M${pt(Ro, o0)}A${Ro} ${Ro} 0 ${lo} 1 ${pt(Ro, o1)}L${pt(Ri, i1)}A${Ri} ${Ri} 0 ${li} 0 ${pt(Ri, i0)}Z`;
}

/**
 * Transitions.dev 35-donut-chart primitive:
 * Ring sectors with parallel gaps and rounded corners that smoothly morph between values.
 */
export const MorphDonutChart: React.FC<MorphDonutChartProps> = ({
  segments,
  centerValue,
  centerLabel,
  size = 156,
  thickness = 16,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [renderedValues, setRenderedValues] = useState<number[]>(() =>
    segments.map((s) => Math.max(0, s.value))
  );
  const currentRef = useRef<number[]>(segments.map((s) => Math.max(0, s.value)));
  const rafRef = useRef<number>(0);

  const targetKey = segments.map((s) => s.value).join('|');
  const targetValues = useMemo(() => segments.map((s) => Math.max(0, s.value)), [targetKey]);

  useEffect(() => {
    cancelAnimationFrame(rafRef.current);
    const from = currentRef.current;
    const to = targetValues;
    const styles = getComputedStyle(document.documentElement);
    const dur = parseFloat(styles.getPropertyValue('--chart-morph-dur')) || 400;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (from.length !== to.length || !dur || reduce) {
      currentRef.current = to;
      setRenderedValues(to);
      return;
    }

    const easeRaw = styles.getPropertyValue('--chart-morph-ease').trim();
    const match = /cubic-bezier\(([^)]+)\)/.exec(easeRaw);
    const ease = match
      ? (() => {
          const [a, b, c, d] = match[1].split(',').map((n) => parseFloat(n.trim()));
          return cubicBezier(a, b, c, d);
        })()
      : (t: number) => t;

    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = ease(t);
      const interpolated = from.map((f, idx) => f + (to[idx] - f) * e);
      currentRef.current = interpolated;
      setRenderedValues(interpolated);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      }
    };
    rafRef.current = requestAnimationFrame(step);

    return () => cancelAnimationFrame(rafRef.current);
  }, [targetValues]);

  const total = renderedValues.reduce((a, b) => a + b, 0);
  const cx = size / 2;
  const cy = size / 2;
  const ro = Math.min(cx, cy) - 2;
  const ri = ro - thickness;
  const gap = 3;
  const corner = 2;

  let angleCursor = 0;
  const paths = segments.map((seg, idx) => {
    const val = renderedValues[idx] ?? 0;
    const span = total > 0 ? (val / total) * Math.PI * 2 : (Math.PI * 2) / Math.max(1, segments.length);
    const d = ringPath(cx, cy, ro, ri, angleCursor, angleCursor + span, gap, corner);
    angleCursor += span;
    return { seg, d };
  });

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="t-donut shrink-0" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          {paths.map(({ seg, d }) =>
            d ? (
              <path
                key={seg.id}
                d={d}
                className={`t-donut-seg cursor-pointer ${
                  hoveredId && hoveredId !== seg.id ? 'is-dim' : ''
                }`}
                style={{ fill: seg.color, stroke: seg.color, strokeWidth: corner * 2 }}
                onMouseEnter={() => setHoveredId(seg.id)}
                onMouseLeave={() => setHoveredId(null)}
              />
            ) : null
          )}
        </svg>
        <div className="t-donut-center px-4">
          <span className="font-mono-num text-base font-extrabold text-white leading-tight">
            {centerValue}
          </span>
          <span className="text-[10px] uppercase tracking-wider text-slate-400 mt-0.5">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {segments.map((seg) => {
          const share = total > 0 ? Math.round((Math.max(0, seg.value) / total) * 100) : 0;
          const dimmed = hoveredId && hoveredId !== seg.id;
          return (
            <div
              key={seg.id}
              onMouseEnter={() => setHoveredId(seg.id)}
              onMouseLeave={() => setHoveredId(null)}
              className={`flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-slate-900/50 px-3 py-2 text-xs transition-opacity ${
                dimmed ? 'opacity-40' : 'opacity-100'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="text-slate-200 font-medium truncate">{seg.label}</span>
              </span>
              <span className="shrink-0 font-mono-num font-bold text-white">
                {seg.displayValue}{' '}
                <span className="text-[10px] text-slate-400 font-normal">({share}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
