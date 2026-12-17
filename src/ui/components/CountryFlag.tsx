import React, { useEffect, useId, useState } from 'react';
import { Globe } from 'lucide-react';

export type FlagSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const FLAG_SIZE_CLASSES: Record<FlagSize, string> = {
  xs: 'h-3.5 w-[21px] rounded-[2px]',
  sm: 'h-4 w-6 rounded-[3px]',
  md: 'h-5 w-[30px] rounded-[4px]',
  lg: 'h-7 w-[42px] rounded-[5px]',
  xl: 'h-9 w-[54px] rounded-[6px]',
};

function renderFlagArtwork(country: string): React.ReactNode | null {
  switch (country.trim().toLowerCase()) {
    case 'italy':
      return (
        <>
          <rect x="0" y="0" width="12" height="24" fill="#009246" />
          <rect x="12" y="0" width="12" height="24" fill="#ffffff" />
          <rect x="24" y="0" width="12" height="24" fill="#ce2b37" />
        </>
      );
    case 'england':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#ffffff" />
          <rect x="15.5" y="0" width="5" height="24" fill="#cf142b" />
          <rect x="0" y="9.5" width="36" height="5" fill="#cf142b" />
        </>
      );
    case 'spain':
      return (
        <>
          <rect x="0" y="0" width="36" height="6" fill="#aa151b" />
          <rect x="0" y="6" width="36" height="12" fill="#f1bf00" />
          <rect x="0" y="18" width="36" height="6" fill="#aa151b" />
          <rect x="8.5" y="9" width="4" height="6" rx="1.2" fill="#aa151b" />
          <rect x="9.3" y="9.8" width="2.4" height="2.4" fill="#f1bf00" />
        </>
      );
    case 'germany':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#141414" />
          <rect x="0" y="8" width="36" height="8" fill="#dd0000" />
          <rect x="0" y="16" width="36" height="8" fill="#ffce00" />
        </>
      );
    case 'france':
      return (
        <>
          <rect x="0" y="0" width="12" height="24" fill="#002395" />
          <rect x="12" y="0" width="12" height="24" fill="#ffffff" />
          <rect x="24" y="0" width="12" height="24" fill="#ed2939" />
        </>
      );
    case 'netherlands':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#ae1c28" />
          <rect x="0" y="8" width="36" height="8" fill="#ffffff" />
          <rect x="0" y="16" width="36" height="8" fill="#21468b" />
        </>
      );
    case 'portugal':
      return (
        <>
          <rect x="0" y="0" width="14" height="24" fill="#006600" />
          <rect x="14" y="0" width="22" height="24" fill="#e60000" />
          <circle cx="14" cy="12" r="4.5" fill="#ffcc00" />
          <rect x="12.2" y="10" width="3.6" height="4" rx="1" fill="#ffffff" stroke="#e60000" strokeWidth="0.9" />
        </>
      );
    case 'belgium':
      return (
        <>
          <rect x="0" y="0" width="12" height="24" fill="#141414" />
          <rect x="12" y="0" width="12" height="24" fill="#fae042" />
          <rect x="24" y="0" width="12" height="24" fill="#ed2939" />
        </>
      );
    case 'turkey':
    case 'türkiye':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#e30a17" />
          <circle cx="14" cy="12" r="5.5" fill="#ffffff" />
          <circle cx="15.4" cy="12" r="4.4" fill="#e30a17" />
          <polygon
            points="22.8,12 24.4,12.5 23.4,13.9 23.5,12.2 21.8,11.6 23.4,11.1 23.4,9.5 24.4,10.8 26,10.3 25,11.7"
            fill="#ffffff"
          />
        </>
      );
    case 'greece':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#0d5eaf" />
          <rect x="0" y="2.66" width="36" height="2.66" fill="#ffffff" />
          <rect x="0" y="8" width="36" height="2.66" fill="#ffffff" />
          <rect x="0" y="13.33" width="36" height="2.66" fill="#ffffff" />
          <rect x="0" y="18.66" width="36" height="2.66" fill="#ffffff" />
          <rect x="0" y="0" width="13.5" height="13.33" fill="#0d5eaf" />
          <rect x="5.4" y="0" width="2.7" height="13.33" fill="#ffffff" />
          <rect x="0" y="5.33" width="13.5" height="2.66" fill="#ffffff" />
        </>
      );
    case 'scotland':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#005eb8" />
          <line x1="-2" y1="-1" x2="38" y2="25" stroke="#ffffff" strokeWidth="4.4" />
          <line x1="38" y1="-1" x2="-2" y2="25" stroke="#ffffff" strokeWidth="4.4" />
        </>
      );
    case 'switzerland':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#d52b1e" />
          <rect x="15.5" y="4.5" width="5" height="15" fill="#ffffff" />
          <rect x="10.5" y="9.5" width="15" height="5" fill="#ffffff" />
        </>
      );
    case 'sweden':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#006aa7" />
          <rect x="10" y="0" width="4.5" height="24" fill="#fecc00" />
          <rect x="0" y="9.75" width="36" height="4.5" fill="#fecc00" />
        </>
      );
    case 'argentina':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#74acdf" />
          <rect x="0" y="8" width="36" height="8" fill="#ffffff" />
          <rect x="0" y="16" width="36" height="8" fill="#74acdf" />
          <circle cx="18" cy="12" r="2.6" fill="#f6b40e" />
        </>
      );
    case 'brazil':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#009c3b" />
          <polygon points="18,3 32,12 18,21 4,12" fill="#ffdf00" />
          <circle cx="18" cy="12" r="4.6" fill="#002776" />
        </>
      );
    case 'croatia':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#ff0000" />
          <rect x="0" y="8" width="36" height="8" fill="#ffffff" />
          <rect x="0" y="16" width="36" height="8" fill="#171796" />
          <rect x="15" y="7.5" width="6" height="7" rx="1" fill="#ff0000" stroke="#ffffff" strokeWidth="0.8" />
        </>
      );
    case 'romania':
      return (
        <>
          <rect x="0" y="0" width="12" height="24" fill="#002b7f" />
          <rect x="12" y="0" width="12" height="24" fill="#fcd116" />
          <rect x="24" y="0" width="12" height="24" fill="#ce1126" />
        </>
      );
    case 'uruguay':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#ffffff" />
          <rect x="0" y="3" width="36" height="3" fill="#0038a8" />
          <rect x="0" y="9" width="36" height="3" fill="#0038a8" />
          <rect x="0" y="15" width="36" height="3" fill="#0038a8" />
          <rect x="0" y="21" width="36" height="3" fill="#0038a8" />
          <rect x="0" y="0" width="13" height="12" fill="#ffffff" />
          <circle cx="6.5" cy="6" r="3" fill="#fcd116" />
        </>
      );
    case 'colombia':
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill="#fcd116" />
          <rect x="0" y="12" width="36" height="6" fill="#003893" />
          <rect x="0" y="18" width="36" height="6" fill="#ce1126" />
        </>
      );
    case 'denmark':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#c8102e" />
          <rect x="10.5" y="0" width="4" height="24" fill="#ffffff" />
          <rect x="0" y="10" width="36" height="4" fill="#ffffff" />
        </>
      );
    case 'norway':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#ba0c2f" />
          <rect x="9.5" y="0" width="6" height="24" fill="#ffffff" />
          <rect x="0" y="9" width="36" height="6" fill="#ffffff" />
          <rect x="11" y="0" width="3" height="24" fill="#00205b" />
          <rect x="0" y="10.5" width="36" height="3" fill="#00205b" />
        </>
      );
    case 'poland':
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill="#ffffff" />
          <rect x="0" y="12" width="36" height="12" fill="#dc143c" />
        </>
      );
    case 'austria':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#ed2939" />
          <rect x="0" y="8" width="36" height="8" fill="#ffffff" />
          <rect x="0" y="16" width="36" height="8" fill="#ed2939" />
        </>
      );
    case 'serbia':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#c6363c" />
          <rect x="0" y="8" width="36" height="8" fill="#0c4076" />
          <rect x="0" y="16" width="36" height="8" fill="#ffffff" />
        </>
      );
    case 'usa':
    case 'united states':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#ffffff" />
          <rect x="0" y="0" width="36" height="3.4" fill="#b22234" />
          <rect x="0" y="6.8" width="36" height="3.4" fill="#b22234" />
          <rect x="0" y="13.6" width="36" height="3.4" fill="#b22234" />
          <rect x="0" y="20.4" width="36" height="3.6" fill="#b22234" />
          <rect x="0" y="0" width="15" height="13.6" fill="#3c3b6e" />
        </>
      );
    case 'japan':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#ffffff" />
          <circle cx="18" cy="12" r="6" fill="#bc002d" />
        </>
      );
    case 'czechia':
    case 'czech republic':
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill="#ffffff" />
          <rect x="0" y="12" width="36" height="12" fill="#d7141a" />
          <polygon points="0,0 18,12 0,24" fill="#11457e" />
        </>
      );
    case 'ireland':
    case 'republic of ireland':
      return (
        <>
          <rect x="0" y="0" width="12" height="24" fill="#169b62" />
          <rect x="12" y="0" width="12" height="24" fill="#ffffff" />
          <rect x="24" y="0" width="12" height="24" fill="#ff883e" />
        </>
      );
    case 'northern ireland':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#ffffff" />
          <rect x="15.5" y="0" width="5" height="24" fill="#ce1126" />
          <rect x="0" y="9.5" width="36" height="5" fill="#ce1126" />
          <circle cx="18" cy="12" r="2.8" fill="#ffffff" stroke="#ce1126" strokeWidth="1" />
        </>
      );
    case 'san marino':
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill="#ffffff" />
          <rect x="0" y="12" width="36" height="12" fill="#5eb6e4" />
          <circle cx="18" cy="12" r="3.4" fill="#f1bf00" />
        </>
      );
    case 'cyprus':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#ffffff" />
          <ellipse cx="18" cy="11" rx="7" ry="4" fill="#d57800" />
          <rect x="12" y="17" width="12" height="2" rx="1" fill="#4e5b31" />
        </>
      );
    case 'ukraine':
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill="#0057b7" />
          <rect x="0" y="12" width="36" height="12" fill="#ffd700" />
        </>
      );
    case 'hungary':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#cd2a3e" />
          <rect x="0" y="8" width="36" height="8" fill="#ffffff" />
          <rect x="0" y="16" width="36" height="8" fill="#436f4d" />
        </>
      );
    case 'slovakia':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#ffffff" />
          <rect x="0" y="8" width="36" height="8" fill="#0b4ea2" />
          <rect x="0" y="16" width="36" height="8" fill="#ee1c25" />
          <rect x="8" y="7" width="6" height="9" rx="2" fill="#ee1c25" stroke="#ffffff" strokeWidth="0.9" />
        </>
      );
    case 'slovenia':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#ffffff" />
          <rect x="0" y="8" width="36" height="8" fill="#005da4" />
          <rect x="0" y="16" width="36" height="8" fill="#ed1c24" />
          <rect x="7" y="5.5" width="5" height="6" rx="1.2" fill="#005da4" stroke="#ffffff" strokeWidth="0.7" />
        </>
      );
    case 'bulgaria':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#ffffff" />
          <rect x="0" y="8" width="36" height="8" fill="#00966e" />
          <rect x="0" y="16" width="36" height="8" fill="#d62612" />
        </>
      );
    case 'israel':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#ffffff" />
          <rect x="0" y="2.5" width="36" height="3.5" fill="#0038b8" />
          <rect x="0" y="18" width="36" height="3.5" fill="#0038b8" />
          <circle cx="18" cy="12" r="3.6" fill="none" stroke="#0038b8" strokeWidth="1.3" />
        </>
      );
    case 'azerbaijan':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#0092bc" />
          <rect x="0" y="8" width="36" height="8" fill="#e4002b" />
          <rect x="0" y="16" width="36" height="8" fill="#00af66" />
          <circle cx="17" cy="12" r="2.8" fill="#ffffff" />
          <circle cx="18" cy="12" r="2.2" fill="#e4002b" />
        </>
      );
    case 'kazakhstan':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#00afca" />
          <circle cx="18" cy="11" r="4" fill="#fec50c" />
        </>
      );
    case 'armenia':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#d90012" />
          <rect x="0" y="8" width="36" height="8" fill="#0033a0" />
          <rect x="0" y="16" width="36" height="8" fill="#f2a800" />
        </>
      );
    case 'georgia':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#ffffff" />
          <rect x="15.5" y="0" width="5" height="24" fill="#ff0000" />
          <rect x="0" y="9.5" width="36" height="5" fill="#ff0000" />
        </>
      );
    case 'bosnia-herzegovina':
    case 'bosnia and herzegovina':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#002395" />
          <polygon points="10,0 26,0 26,24" fill="#fecb00" />
        </>
      );
    case 'albania':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#e41e20" />
          <circle cx="18" cy="12" r="4.5" fill="#111111" />
        </>
      );
    case 'latvia':
      return (
        <>
          <rect x="0" y="0" width="36" height="9.5" fill="#9e3039" />
          <rect x="0" y="9.5" width="36" height="5" fill="#ffffff" />
          <rect x="0" y="14.5" width="36" height="9.5" fill="#9e3039" />
        </>
      );
    case 'lithuania':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#fdb913" />
          <rect x="0" y="8" width="36" height="8" fill="#006a44" />
          <rect x="0" y="16" width="36" height="8" fill="#c1272d" />
        </>
      );
    case 'finland':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#ffffff" />
          <rect x="10" y="0" width="5" height="24" fill="#003580" />
          <rect x="0" y="9.5" width="36" height="5" fill="#003580" />
        </>
      );
    case 'andorra':
      return (
        <>
          <rect x="0" y="0" width="12" height="24" fill="#10069f" />
          <rect x="12" y="0" width="12" height="24" fill="#fedd00" />
          <rect x="24" y="0" width="12" height="24" fill="#d50032" />
        </>
      );
    case 'gibraltar':
      return (
        <>
          <rect x="0" y="0" width="36" height="16" fill="#ffffff" />
          <rect x="0" y="16" width="36" height="8" fill="#da000c" />
          <rect x="14" y="7" width="8" height="9" fill="#da000c" />
        </>
      );
    case 'iceland':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#02529c" />
          <rect x="9.5" y="0" width="6" height="24" fill="#ffffff" />
          <rect x="0" y="9" width="36" height="6" fill="#ffffff" />
          <rect x="11" y="0" width="3" height="24" fill="#dc1e35" />
          <rect x="0" y="10.5" width="36" height="3" fill="#dc1e35" />
        </>
      );
    case 'moldova':
      return (
        <>
          <rect x="0" y="0" width="12" height="24" fill="#0046ae" />
          <rect x="12" y="0" width="12" height="24" fill="#ffd200" />
          <rect x="24" y="0" width="12" height="24" fill="#cc092f" />
        </>
      );
    case 'kosovo':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#244aa5" />
          <circle cx="18" cy="13" r="4" fill="#d0a650" />
        </>
      );
    case 'north macedonia':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#d20000" />
          <circle cx="18" cy="12" r="4.5" fill="#ffe600" />
        </>
      );
    case 'montenegro':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#c40308" stroke="#d4af37" strokeWidth="2.5" />
          <circle cx="18" cy="12" r="4" fill="#d4af37" />
        </>
      );
    case 'luxembourg':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#ea141d" />
          <rect x="0" y="8" width="36" height="8" fill="#ffffff" />
          <rect x="0" y="16" width="36" height="8" fill="#00a1de" />
        </>
      );
    case 'estonia':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill="#0072ce" />
          <rect x="0" y="8" width="36" height="8" fill="#111111" />
          <rect x="0" y="16" width="36" height="8" fill="#ffffff" />
        </>
      );
    case 'belarus':
      return (
        <>
          <rect x="0" y="0" width="36" height="16" fill="#c8313e" />
          <rect x="0" y="16" width="36" height="8" fill="#4aa657" />
          <rect x="0" y="0" width="6" height="24" fill="#ffffff" />
        </>
      );
    case 'wales':
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill="#ffffff" />
          <rect x="0" y="12" width="36" height="12" fill="#00ab39" />
          <circle cx="18" cy="12" r="4.2" fill="#d30731" />
        </>
      );
    case 'faroe islands':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill="#ffffff" />
          <rect x="9.5" y="0" width="6" height="24" fill="#005eb9" />
          <rect x="0" y="9" width="36" height="6" fill="#005eb9" />
          <rect x="11" y="0" width="3" height="24" fill="#ef3340" />
          <rect x="0" y="10.5" width="36" height="3" fill="#ef3340" />
        </>
      );
    case 'malta':
      return (
        <>
          <rect x="0" y="0" width="18" height="24" fill="#ffffff" />
          <rect x="18" y="0" width="18" height="24" fill="#cf142b" />
          <rect x="4" y="4" width="4" height="4" fill="#9ca3af" />
        </>
      );
    default:
      return null;
  }
}

export const CountryFlag: React.FC<{
  country: string;
  size?: FlagSize;
  className?: string;
}> = ({ country, size = 'sm', className = '' }) => {
  const clipId = useId();
  const artwork = renderFlagArtwork(country);
  const sizeCls = FLAG_SIZE_CLASSES[size];

  if (!artwork) {
    return (
      <span
        title={country}
        aria-label={country}
        className={`inline-flex shrink-0 items-center justify-center bg-slate-800/90 border border-white/15 text-slate-200 ${sizeCls} ${className}`}
      >
        <Globe className="h-3/4 w-3/4" />
      </span>
    );
  }

  return (
    <svg
      viewBox="0 0 36 24"
      role="img"
      aria-label={country}
      className={`inline-block shrink-0 shadow-sm ring-1 ring-white/20 ${sizeCls} ${className}`}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width="36" height="24" rx="2" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>{artwork}</g>
    </svg>
  );
};

export const LeagueLogoBadge: React.FC<{
  logoUrl?: string;
  name: string;
  shortName: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ logoUrl, name, shortName, size = 'md', className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  const boxCls =
    size === 'sm'
      ? 'h-7 w-7 rounded-lg p-1'
      : size === 'lg'
        ? 'h-12 w-12 sm:h-14 sm:w-14 rounded-xl p-1.5'
        : 'h-9 w-9 rounded-lg p-1';

  return (
    <span
      className={`pb-preserve-dark inline-flex shrink-0 items-center justify-center bg-white/95 shadow-sm ${boxCls} ${className}`}
    >
      {logoUrl && !failed ? (
        <img
          src={logoUrl}
          alt={name}
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain pointer-events-none select-none"
        />
      ) : (
        <span className="relative inline-flex items-center justify-center h-full w-full">
          <svg viewBox="0 0 36 40" className="h-full w-full" aria-hidden="true">
            <path
              d="M3 4 H33 V20 C33 30 18 37 18 37 C18 37 3 30 3 20 Z"
              fill="#0f172a"
              stroke="#334155"
              strokeWidth="2"
            />
            <path d="M5 6 H31 V11 H5 Z" fill="#ffffff" opacity="0.9" />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center pt-1 text-[8px] font-black tracking-tight text-white">
            {shortName}
          </span>
        </span>
      )}
    </span>
  );
};
