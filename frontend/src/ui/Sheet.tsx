import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { useDialogFocus } from './useDialogFocus';

/** Dauer der Schließ-Animation; entspricht --dur-fade in index.css. */
const CLOSE_MS = 140;

/** Bottom-Sheet (mobil) bzw. zentrierter Dialog (Desktop) für Bestätigungen. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  // Nach `open=false` bleibt das Sheet noch CLOSE_MS gemountet, damit es
  // ausblenden kann, statt hart zu verschwinden.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open || !mounted) return;
    const t = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => clearTimeout(t);
  }, [open, mounted]);

  useDialogFocus(panelRef, open, 'input, textarea, select, button[data-autofocus]');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!mounted) return null;
  const state = open ? 'open' : 'closed';

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" inert={!open}>
      <div
        className="tw-surface absolute inset-0 bg-black/40 animate-fade-in"
        data-state={state}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-state={state}
        className="tw-surface tw-sheet outline-none relative w-full sm:max-w-md max-h-[92dvh] overflow-y-auto bg-surface rounded-t-card sm:rounded-card shadow-float p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] animate-sheet-in sm:animate-fade-in"
      >
        <div className="sm:hidden mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-line" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-title text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="tw-press tw-flat w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-ink-faint hover:text-ink"
            aria-label="Schließen"
          >
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
