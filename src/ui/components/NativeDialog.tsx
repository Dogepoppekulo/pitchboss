import React, { useCallback, useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface NativeDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}

let supportsDisplayTransition: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
}

async function closeTopLayer(dlg: HTMLDialogElement): Promise<void> {
  if (!dlg.open) return;
  if (!supportsTopLayerExit()) {
    dlg.setAttribute('data-closing', '');
    const animations = dlg.getAnimations ? dlg.getAnimations({ subtree: true }) : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    }
    if (!dlg.hasAttribute('data-closing')) return;
    dlg.removeAttribute('data-closing');
  }
  if (dlg.open) {
    dlg.close();
  }
}

/**
 * Accessible modal wrapper built on native <dialog> + showModal(),
 * implementing Modern Web Guidance top-layer open/close animations & reduced-motion compliance.
 */
export const NativeDialog: React.FC<NativeDialogProps> = ({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const closingRef = useRef(false);

  const requestAnimatedClose = useCallback(() => {
    const dlg = dialogRef.current;
    if (!dlg || !dlg.open || closingRef.current) return;
    closingRef.current = true;
    void closeTopLayer(dlg).finally(() => {
      closingRef.current = false;
    });
  }, []);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (open && !dlg.open) {
      dlg.removeAttribute('data-closing');
      dlg.showModal();
    } else if (!open && dlg.open) {
      requestAnimatedClose();
    }
  }, [open, requestAnimatedClose]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    const handleClose = () => {
      dlg.returnValue = '';
      dlg.removeAttribute('data-closing');
      onClose();
    };
    const handleCancel = (e: Event) => {
      e.preventDefault();
      requestAnimatedClose();
    };

    dlg.addEventListener('close', handleClose);
    dlg.addEventListener('cancel', handleCancel);

    // Fallback light dismiss when closedBy is unsupported
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!('closedBy' in HTMLDialogElement.prototype)) {
        pressedOutside = isOutside(e);
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!('closedBy' in HTMLDialogElement.prototype) && pressedOutside && isOutside(e)) {
        requestAnimatedClose();
      }
    };

    dlg.addEventListener('pointerdown', onPointerDown);
    dlg.addEventListener('pointerup', onPointerUp);

    return () => {
      dlg.removeEventListener('close', handleClose);
      dlg.removeEventListener('cancel', handleCancel);
      dlg.removeEventListener('pointerdown', onPointerDown);
      dlg.removeEventListener('pointerup', onPointerUp);
    };
  }, [onClose, requestAnimatedClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={size === 'xl' ? 'pb-dialog-xl' : size === 'lg' ? 'pb-dialog-lg' : undefined}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] bg-[#111926] px-6 py-4">
        <div>
          <h1 id={titleId} className="font-display text-2xl font-bold tracking-wide text-white uppercase">
            {title}
          </h1>
          {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={requestAnimatedClose}
          className="rounded-lg border border-white/10 bg-slate-800/80 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
          aria-label="Close modal"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="overflow-y-auto p-6">{children}</div>
    </dialog>
  );
};
