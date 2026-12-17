import React from 'react';
import { AnimatePresence, motion } from 'motion/react';

export type FcTransitionDirection = 'vertical' | 'horizontal' | 'slide-left' | 'slide-right';

interface FcViewTransitionProps {
  viewKey: string;
  direction?: FcTransitionDirection;
  className?: string;
  children: React.ReactNode;
}

/**
 * GPU-composited view switcher using transform + opacity only (no full-screen blur),
 * avoiding rasterization stalls over backdrop-filter Arena panels.
 */
export const FcViewTransition: React.FC<FcViewTransitionProps> = ({
  viewKey,
  direction = 'vertical',
  className = 'flex-1 min-h-0 flex flex-col',
  children,
}) => {
  const isLeft = direction === 'slide-left';
  const isHoriz = direction === 'horizontal' || direction === 'slide-right' || isLeft;

  const initial = isHoriz
    ? { opacity: 0, x: isLeft ? -14 : 14, scale: 0.996 }
    : { opacity: 0, y: 10, scale: 0.995 };

  const exit = isHoriz
    ? { opacity: 0, x: isLeft ? 12 : -12, scale: 0.996 }
    : { opacity: 0, y: -6, scale: 0.997 };

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={viewKey}
        initial={initial}
        animate={{
          opacity: 1,
          x: 0,
          y: 0,
          scale: 1,
          transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] },
        }}
        exit={{
          ...exit,
          transition: { duration: 0.13, ease: [0.22, 1, 0.36, 1] },
        }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};
