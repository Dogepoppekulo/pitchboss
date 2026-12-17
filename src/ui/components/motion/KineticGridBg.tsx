import React, { useRef } from 'react';

interface KineticGridBgProps {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  style?: React.CSSProperties;
}

/**
 * OriginKit Kinetic Grid (free MIT/open-source React + Tailwind pattern):
 * Architectural coordinate grid whose radial mask subtly tracks cursor movement.
 */
export const KineticGridBg: React.FC<KineticGridBgProps> = ({
  children,
  className = '',
  contentClassName = '',
  style,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = (((e.clientX - r.left) / r.width) * 100).toFixed(1);
    const y = (((e.clientY - r.top) / r.height) * 100).toFixed(1);
    el.style.setProperty('--kg-x', `${x}%`);
    el.style.setProperty('--kg-y', `${y}%`);
  };

  return (
    <div ref={wrapRef} style={style} onPointerMove={handlePointerMove} className={`pb-kinetic-grid ${className}`}>
      <div className="pb-kinetic-grid-layer" aria-hidden="true" />
      <div className={`relative ${contentClassName}`}>{children}</div>
    </div>
  );
};
