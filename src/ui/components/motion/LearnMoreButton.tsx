import React from 'react';

interface LearnMoreButtonProps {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
  iconOnlySize?: number;
}

/**
 * Transitions.dev 24-learn-more-hover primitive:
 * Trailing chevron shifts forward and spreads its arms slightly on hover.
 */
export const LearnMoreButton: React.FC<LearnMoreButtonProps> = ({
  children,
  onClick,
  className = '',
  iconOnlySize = 14,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`t-learn inline-flex items-center gap-1.5 ${className}`}
    >
      <span>{children}</span>
      <span className="t-learn-chevron" aria-hidden="true">
        <svg
          width={iconOnlySize}
          height={iconOnlySize}
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path className="t-learn-arm t-learn-arm-top" d="M6 4L10 8" />
          <path className="t-learn-arm t-learn-arm-bot" d="M10 8L6 12" />
        </svg>
      </span>
    </button>
  );
};
