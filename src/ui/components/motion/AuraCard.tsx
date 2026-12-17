import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { parseHexToRgb } from '../../utils/club-theme';

export function hexToAuraRgba(hex: string | undefined, alpha = 0.24, fallback = '#ffffff'): string {
  const [r, g, b] = parseHexToRgb(hex, fallback);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface BaseAuraCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  auraColor?: string;
  auraSecondary?: string;
  borderColor?: string;
  auraSize?: number;
  breathing?: boolean;
  dualTone?: boolean;
  delayIndex?: number;
  animateEnter?: boolean;
}

interface AuraCardProps extends BaseAuraCardProps {
  as?: 'div' | 'section';
  onClick?: React.MouseEventHandler<HTMLElement>;
}

interface AuraCardButtonProps extends BaseAuraCardProps {
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  ariaLabel?: string;
  disabled?: boolean;
}

function useThrottledAuraPointer(ref: React.RefObject<HTMLElement | null>) {
  const rafRef = useRef<number | null>(null);
  const posRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(
    () => () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    },
    []
  );

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    posRef.current = { x: e.clientX, y: e.clientY };
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      el.style.setProperty('--aura-x', `${(posRef.current.x - rect.left).toFixed(1)}px`);
      el.style.setProperty('--aura-y', `${(posRef.current.y - rect.top).toFixed(1)}px`);
      el.setAttribute('data-aura-active', 'true');
    });
  };

  const onPointerLeave = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    ref.current?.removeAttribute('data-aura-active');
  };

  return { onPointerMove, onPointerLeave };
}

const AuraLayers: React.FC<{
  auraColor?: string;
  auraSecondary?: string;
  breathing?: boolean;
  dualTone?: boolean;
}> = ({ auraColor, auraSecondary, breathing, dualTone }) => (
  <>
    {(breathing || dualTone) && (
      <span
        aria-hidden="true"
        className="pb-aura-ambient"
        style={{
          background: dualTone
            ? `radial-gradient(circle at 18% 52%, ${auraColor ?? 'var(--club-bg-glow, rgba(56, 189, 248, 0.28))'}, transparent 54%), radial-gradient(circle at 82% 52%, ${auraSecondary ?? auraColor ?? 'var(--club-bg-glow-secondary, rgba(255, 255, 255, 0.16))'}, transparent 54%)`
            : `radial-gradient(circle at 50% 18%, ${auraColor ?? 'var(--club-bg-glow, rgba(255, 255, 255, 0.16))'}, transparent 65%)`,
        }}
      />
    )}
    <span aria-hidden="true" className="pb-aura-spotlight" />
    <span aria-hidden="true" className="pb-aura-border" />
  </>
);

function buildAuraVars(
  style: React.CSSProperties | undefined,
  auraColor?: string,
  borderColor?: string,
  auraSize?: number
): React.CSSProperties {
  return {
    ...style,
    ...(auraColor ? ({ '--aura-color': auraColor } as React.CSSProperties) : null),
    ...(borderColor ? ({ '--aura-border-color': borderColor } as React.CSSProperties) : null),
    ...(auraSize ? ({ '--aura-size': `${auraSize}px` } as React.CSSProperties) : null),
  };
}

export const AuraCard: React.FC<AuraCardProps> = ({
  children,
  className = '',
  style,
  auraColor,
  auraSecondary,
  borderColor,
  auraSize = 340,
  breathing = false,
  dualTone = false,
  delayIndex = 0,
  animateEnter = true,
  as = 'section',
  onClick,
}) => {
  const ref = useRef<HTMLElement | null>(null);
  const { onPointerMove, onPointerLeave } = useThrottledAuraPointer(ref);
  const MotionTag = as === 'div' ? motion.div : motion.section;
  const mergedStyle = buildAuraVars(style, auraColor, borderColor, auraSize);

  return (
    <MotionTag
      ref={ref as React.Ref<never>}
      initial={animateEnter ? { opacity: 0, y: 8 } : false}
      animate={animateEnter ? { opacity: 1, y: 0 } : undefined}
      transition={
        animateEnter
          ? { duration: 0.28, delay: Math.min(delayIndex * 0.04, 0.2), ease: [0.16, 1, 0.3, 1] }
          : undefined
      }
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={onClick}
      style={mergedStyle}
      className={`pb-aura-card ${className}`}
    >
      <AuraLayers
        auraColor={auraColor}
        auraSecondary={auraSecondary}
        breathing={breathing}
        dualTone={dualTone}
      />
      {children}
    </MotionTag>
  );
};

export const AuraCardButton: React.FC<AuraCardButtonProps> = ({
  children,
  className = '',
  style,
  auraColor,
  auraSecondary,
  borderColor,
  auraSize = 340,
  breathing = false,
  dualTone = false,
  delayIndex = 0,
  animateEnter = true,
  onClick,
  ariaLabel,
  disabled,
}) => {
  const ref = useRef<HTMLButtonElement | null>(null);
  const { onPointerMove, onPointerLeave } = useThrottledAuraPointer(ref);
  const mergedStyle = buildAuraVars(style, auraColor, borderColor, auraSize);

  return (
    <motion.button
      ref={ref}
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      initial={animateEnter ? { opacity: 0, y: 8 } : false}
      animate={animateEnter ? { opacity: 1, y: 0 } : undefined}
      transition={
        animateEnter
          ? { duration: 0.28, delay: Math.min(delayIndex * 0.04, 0.2), ease: [0.16, 1, 0.3, 1] }
          : undefined
      }
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={onClick}
      style={mergedStyle}
      className={`pb-aura-card ${className}`}
    >
      <AuraLayers
        auraColor={auraColor}
        auraSecondary={auraSecondary}
        breathing={breathing}
        dualTone={dualTone}
      />
      {children}
    </motion.button>
  );
};
