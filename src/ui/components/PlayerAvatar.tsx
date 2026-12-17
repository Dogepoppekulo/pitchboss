import React, { useEffect, useState } from 'react';
import { Player, getPositionGroup } from '../../core-domain/types';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'card' | 'sub' | 'inspector';

interface PlayerAvatarProps {
  player: Pick<Player, 'firstName' | 'lastName' | 'faceUrl' | 'fallbackFaceUrl' | 'primaryPosition'>;
  size?: AvatarSize;
  variant?: 'circle' | 'cutout';
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-12 w-12 text-sm',
  lg: 'h-16 w-16 text-lg',
  card: 'h-[50px] w-[50px] sm:h-[56px] sm:w-[56px] text-xs',
  sub: 'h-[44px] w-[44px] sm:h-[48px] sm:w-[48px] text-xs',
  inspector: 'h-20 w-20 sm:h-[88px] sm:w-[88px] text-xl',
};

const GROUP_RING: Record<'GK' | 'DEF' | 'MID' | 'FWD', string> = {
  GK: 'border-amber-400/50 bg-amber-500/10 text-amber-200',
  DEF: 'border-sky-400/50 bg-sky-500/10 text-sky-200',
  MID: 'border-emerald-400/50 bg-emerald-500/10 text-emerald-200',
  FWD: 'border-rose-400/50 bg-rose-500/10 text-rose-200',
};

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  player,
  size = 'sm',
  variant = 'circle',
  className = '',
}) => {
  const [srcStage, setSrcStage] = useState<'primary' | 'fallback' | 'failed'>('primary');

  useEffect(() => {
    setSrcStage('primary');
  }, [player.faceUrl, player.fallbackFaceUrl]);

  const group = getPositionGroup(player.primaryPosition);
  const ringCls = GROUP_RING[group];
  const sizeCls = SIZE_CLASSES[size];
  const initials = `${player.firstName.charAt(0)}${player.lastName.charAt(0)}`.toUpperCase();

  const activeSrc =
    srcStage === 'primary'
      ? player.faceUrl || player.fallbackFaceUrl
      : srcStage === 'fallback'
        ? player.fallbackFaceUrl
        : undefined;
  const isEaCutout = Boolean(activeSrc && activeSrc.includes('pulse.ea.com'));

  const handleImageError = () => {
    if (
      srcStage === 'primary' &&
      player.faceUrl &&
      player.fallbackFaceUrl &&
      player.fallbackFaceUrl !== player.faceUrl
    ) {
      setSrcStage('fallback');
    } else {
      setSrcStage('failed');
    }
  };

  if (variant === 'cutout') {
    if (activeSrc) {
      return (
        <span
          className={`relative inline-flex shrink-0 items-end justify-center overflow-hidden bg-transparent ${sizeCls} ${className}`}
        >
          <img
            src={activeSrc}
            alt={`${player.firstName} ${player.lastName}`}
            loading="lazy"
            draggable={false}
            referrerPolicy="no-referrer"
            onError={handleImageError}
            className={
              isEaCutout
                ? 'pointer-events-none select-none h-full w-full object-contain object-top scale-[1.24] origin-top drop-shadow-[0_3px_5px_rgba(0,0,0,0.45)] [mask-image:linear-gradient(to_bottom,black_76%,transparent_100%)]'
                : 'pointer-events-none select-none h-full w-full object-cover object-[50%_14%] scale-[1.42] drop-shadow-[0_3px_5px_rgba(0,0,0,0.45)] [mask-image:radial-gradient(ellipse_38%_42%_at_50%_38%,black_45%,transparent_92%)]'
            }
          />
        </span>
      );
    }

    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center rounded-t-xl bg-white/[0.06] font-display font-extrabold tracking-wider text-slate-200/80 ${sizeCls} ${className}`}
        aria-label={`${player.firstName} ${player.lastName}`}
      >
        {initials}
      </span>
    );
  }

  if (activeSrc) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border ${ringCls} ${
          isEaCutout ? 'bg-transparent' : 'bg-slate-950'
        } shadow-sm ${sizeCls} ${className}`}
      >
        <img
          src={activeSrc}
          alt={`${player.firstName} ${player.lastName}`}
          loading="lazy"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={handleImageError}
          className={
            isEaCutout
              ? 'pointer-events-none select-none h-full w-full object-contain object-top scale-[1.22] origin-top'
              : 'pointer-events-none select-none h-full w-full object-cover object-[50%_16%] scale-[1.28]'
          }
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border font-display font-extrabold tracking-wider ${ringCls} ${sizeCls} ${className}`}
      aria-label={`${player.firstName} ${player.lastName}`}
    >
      {initials}
    </span>
  );
};
