import React, { useRef } from 'react';

interface TiltCardProps {
  children: React.ReactNode;
  maxTilt?: number;
  disabled?: boolean;
  className?: string;
  cardClassName?: string;
}

/**
 * Transitions.dev 19-card-tilt primitive:
 * Outer flat wrapper captures pointer coords so rotating edges never flicker under the cursor.
 */
export const TiltCard: React.FC<TiltCardProps> = ({
  children,
  maxTilt = 10,
  disabled = false,
  className = '',
  cardClassName = '',
}) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  const resetTilt = () => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    outer.classList.remove('is-hover');
    inner.classList.remove('is-tilting');
    inner.style.setProperty('--tilt-rx', '0deg');
    inner.style.setProperty('--tilt-ry', '0deg');
  };

  const trackPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const r = outer.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;

    const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));

    outer.classList.add('is-hover');
    inner.classList.add('is-tilting');
    inner.style.setProperty('--tilt-ry', `${((px - 0.5) * maxTilt).toFixed(2)}deg`);
    inner.style.setProperty('--tilt-rx', `${((0.5 - py) * maxTilt).toFixed(2)}deg`);
    inner.style.setProperty('--tilt-gx', `${(px * 100).toFixed(1)}%`);
    inner.style.setProperty('--tilt-gy', `${(py * 100).toFixed(1)}%`);
  };

  return (
    <div
      ref={outerRef}
      onPointerDown={(e) => {
        if (!disabled && e.pointerType !== 'mouse') {
          try {
            outerRef.current?.setPointerCapture(e.pointerId);
          } catch {
            // ignore unsupported capture
          }
        }
      }}
      onPointerMove={trackPointer}
      onPointerUp={resetTilt}
      onPointerCancel={resetTilt}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') resetTilt();
      }}
      className={`t-tilt ${className}`}
    >
      <div ref={innerRef} className={`t-tilt-card ${cardClassName}`}>
        {children}
        <div className="t-tilt-glare" aria-hidden="true" />
      </div>
    </div>
  );
};
