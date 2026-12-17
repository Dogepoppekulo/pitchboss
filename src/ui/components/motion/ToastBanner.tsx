import React from 'react';
import { CheckCircle2, X } from 'lucide-react';

interface ToastBannerProps {
  open: boolean;
  message: string;
  onDismiss: () => void;
}

/**
 * Transitions.dev 22-toast primitive:
 * Bottom-right status notification with asymmetric open (350ms) / close (250ms) timing.
 */
export const ToastBanner: React.FC<ToastBannerProps> = ({ open, message, onDismiss }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`t-toast pb-toast pb-preserve-dark flex items-center gap-2.5 max-w-sm ${open ? 'is-open' : ''}`}
    >
      <CheckCircle2 className="h-4 w-4 text-white shrink-0" />
      <span className="text-xs text-slate-100 leading-snug">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-1 rounded p-0.5 text-slate-400 hover:text-white transition-colors"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
