import React, { useEffect, useId, useState } from 'react';
import { Club } from '../../core-domain/types';

interface ClubCrestProps {
  club?: Pick<Club, 'name' | 'shortName' | 'logoUrl' | 'primaryColor' | 'secondaryColor'> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'h-5 w-5 text-[8px] rounded',
  sm: 'h-7 w-7 text-[10px] rounded-md',
  md: 'h-9 w-9 text-xs rounded-md',
  lg: 'h-12 w-12 text-sm rounded-lg',
  xl: 'h-14 w-14 text-lg rounded-xl',
  '2xl': 'h-24 w-24 text-2xl rounded-2xl',
  '3xl': 'h-28 w-28 text-3xl rounded-2xl',
};

export const ClubCrest: React.FC<ClubCrestProps> = ({ club, size = 'md', className }) => {
  const [failed, setFailed] = useState(false);
  const rawClipId = useId();
  const clipId = `crest-${rawClipId.replace(/[^A-Za-z0-9_-]/g, '')}`;

  useEffect(() => {
    setFailed(false);
  }, [club?.logoUrl]);

  if (!club) return null;
  const cls = SIZE_CLASSES[size];

  if (club.logoUrl && !failed) {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center ${cls} ${className ?? ''}`}>
        <img
          src={club.logoUrl}
          alt={club.name}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)]"
        />
      </span>
    );
  }

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center font-extrabold select-none ${cls} ${className ?? ''}`}
      title={club.name}
    >
      <svg
        viewBox="0 0 40 44"
        className="h-full w-full drop-shadow-[0_3px_8px_rgba(0,0,0,0.55)]"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M4 4 H36 V22 C36 33 20 41 20 41 C20 41 4 33 4 22 Z" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <rect x="4" y="4" width="32" height="38" fill={club.primaryColor} />
          <polygon points="22,4 36,4 36,42 12,42" fill={club.secondaryColor} opacity="0.28" />
          <rect x="4" y="4" width="32" height="5" fill={club.secondaryColor} opacity="0.85" />
        </g>
        <path
          d="M4 4 H36 V22 C36 33 20 41 20 41 C20 41 4 33 4 22 Z"
          fill="none"
          stroke={club.secondaryColor}
          strokeWidth="2"
          strokeOpacity="0.85"
        />
      </svg>
      <span
        className="absolute inset-0 flex items-center justify-center font-black tracking-tight"
        style={{
          color: '#ffffff',
          textShadow: '0 1px 3px rgba(0,0,0,0.9)',
        }}
      >
        {club.shortName}
      </span>
    </span>
  );
};
