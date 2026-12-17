import React, { useLayoutEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number | string;
  mode?: 'pop' | 'subtle';
  className?: string;
}

/**
 * Transitions.dev 02-number-pop-in & 36-number-subtle-change primitive:
 * Animates only the digits that changed while keeping shared digits stationary.
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  mode = 'subtle',
  className = '',
}) => {
  const nextStr = String(value);
  const groupRef = useRef<HTMLSpanElement>(null);
  const [snapshot, setSnapshot] = useState<{
    prev: string;
    curr: string;
    dir: 1 | -1;
    changed: boolean;
  }>({
    prev: nextStr,
    curr: nextStr,
    dir: 1,
    changed: false,
  });

  useLayoutEffect(() => {
    setSnapshot((old) => {
      if (old.curr === nextStr) return old;
      const oldNum = Number(String(old.curr).replace(/[^0-9.-]/g, ''));
      const newNum = Number(String(nextStr).replace(/[^0-9.-]/g, ''));
      const dir: 1 | -1 =
        Number.isFinite(oldNum) && Number.isFinite(newNum) ? (newNum >= oldNum ? 1 : -1) : 1;
      return {
        prev: old.curr,
        curr: nextStr,
        dir,
        changed: true,
      };
    });
  }, [nextStr]);

  useLayoutEffect(() => {
    const el = groupRef.current;
    if (!el || !snapshot.changed) return;
    el.classList.remove('is-animating');
    void el.offsetHeight;
    el.classList.add('is-animating');
  }, [snapshot]);

  const { prev, curr, dir, changed } = snapshot;

  if (mode === 'pop') {
    let same = 0;
    while (same < prev.length && same < curr.length && prev[same] === curr[same]) {
      same++;
    }
    const chars = [...curr];
    return (
      <span ref={groupRef} className={`t-digit-group ${className}`} aria-label={curr}>
        {chars.map((ch, i) => {
          if (!changed || i < same || !/\d/.test(ch)) {
            return (
              <span key={`${i}-${ch}`} className="t-digit" data-same="">
                {ch}
              </span>
            );
          }
          const fromEnd = chars.length - 1 - i;
          const staggerAttr = fromEnd === 1 ? '1' : fromEnd === 0 ? '2' : undefined;
          const oldCh = prev[prev.length - (chars.length - i)];
          return (
            <span
              key={`${i}-${ch}-${prev}`}
              className="t-digit-slot"
              {...(staggerAttr ? { 'data-stagger': staggerAttr } : {})}
            >
              {oldCh && /\d/.test(oldCh) && (
                <span className="t-digit-old" aria-hidden="true">
                  {oldCh}
                </span>
              )}
              <span className="t-digit">{ch}</span>
            </span>
          );
        })}
      </span>
    );
  }

  const sameLen = prev.length === curr.length;
  const chars = [...curr];
  return (
    <span
      ref={groupRef}
      style={{ '--subtle-dir': dir } as React.CSSProperties}
      className={`t-subtle-number ${className}`}
      aria-label={curr}
    >
      {chars.map((ch, i) => {
        if (!changed || (sameLen && prev[i] === ch)) {
          return <React.Fragment key={i}>{ch}</React.Fragment>;
        }
        return (
          <span key={`${i}-${ch}-${prev}`} className="t-subtle-slot">
            {sameLen && (
              <span className="t-subtle-old" aria-hidden="true">
                {prev[i]}
              </span>
            )}
            <span className="t-subtle-new">{ch}</span>
          </span>
        );
      })}
    </span>
  );
};
