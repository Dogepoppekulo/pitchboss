import React from 'react';

export function handleAuraButtonPointerMove(e: React.PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  el.style.setProperty('--btn-x', `${(e.clientX - rect.left).toFixed(1)}px`);
  el.style.setProperty('--btn-y', `${(e.clientY - rect.top).toFixed(1)}px`);
}

interface AuraButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
}

export const AuraButton: React.FC<AuraButtonProps> = ({
  children,
  className = '',
  onPointerMove,
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    onPointerMove={(e) => {
      handleAuraButtonPointerMove(e);
      onPointerMove?.(e);
    }}
    className={`pb-aura-btn ${className}`}
    {...rest}
  >
    {children}
  </button>
);
