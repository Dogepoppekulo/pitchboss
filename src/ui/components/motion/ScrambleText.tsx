import React, { useEffect, useRef, useState } from 'react';

interface ScrambleTextProps {
  text: string;
  className?: string;
  animateOnMount?: boolean;
  durationMs?: number;
}

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/**
 * OriginKit Scramble Text (free open-source React pattern):
 * Crisp, short broadcast settle effect when status/headline labels change.
 */
export const ScrambleText: React.FC<ScrambleTextProps> = ({
  text,
  className = '',
  animateOnMount = false,
  durationMs = 220,
}) => {
  const [display, setDisplay] = useState(text);
  const mountedRef = useRef(false);

  useEffect(() => {
    const shouldSkip =
      (!animateOnMount && !mountedRef.current) ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    mountedRef.current = true;

    if (shouldSkip) {
      setDisplay(text);
      return;
    }

    let frameId = 0;
    const start = performance.now();
    const chars = [...text];

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const settled = Math.floor(progress * chars.length);

      const next = chars
        .map((ch, idx) => {
          if (ch === ' ' || idx < settled) return ch;
          return GLYPHS[Math.floor((idx * 7 + now * 0.08) % GLYPHS.length)];
        })
        .join('');

      setDisplay(next);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setDisplay(text);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [text, animateOnMount, durationMs]);

  return <span className={className}>{display}</span>;
};
