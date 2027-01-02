import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

/** Dauer der Schließ-Animation; entspricht --dur-fade in index.css. */
const CLOSE_MS = 140;

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** Hält Tab und Umschalt+Tab im Dialog, auch wenn der Fokus daneben liegt. */
function keepFocusInside(panel: HTMLElement, e: KeyboardEvent) {
  const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) {
    e.preventDefault();
    return;
  }
  const active = document.activeElement;
  const outside = !panel.contains(active);
  if (e.shiftKey ? outside || active === first || active === panel : outside || active === last) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
}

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
  // Der Auslöser wird beim Öffnen gemerkt, bevor ein autoFocus im Inhalt greift.
  const [trigger, setTrigger] = useState<Element | null>(() => (open ? document.activeElement : null));
  if (open && !mounted) {
    setMounted(true);
    setTrigger(document.activeElement);
  }

  // Aufrufer übergeben onClose oft als neue Funktion je Render. Über die Ref läuft
  // der Öffnen-Effekt trotzdem nur beim Öffnen und setzt den Fokus nicht neu.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (open || !mounted) return;
    const t = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => clearTimeout(t);
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key === 'Tab' && panel) keepFocusInside(panel, e);
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (panel && !panel.contains(document.activeElement)) {
      (panel.querySelector<HTMLElement>('input, textarea, select, button[data-autofocus]') ?? panel).focus();
    }
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      // Nur zurückholen, wenn der Fokus noch im Dialog oder nirgends liegt.
      const active = document.activeElement;
      const free = !active || active === document.body || panel?.contains(active);
      if (free && trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open, trigger]);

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
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-state={state}
        className="tw-surface tw-sheet outline-none relative w-full sm:max-w-md max-h-[92dvh] overflow-y-auto bg-surface rounded-t-card sm:rounded-card shadow-float p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] animate-sheet-in sm:animate-fade-in"
      >
        <div className="sm:hidden mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-line" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-title text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="tw-press tw-flat w-9 h-9 -mr-2 rounded-full flex items-center justify-center text-ink-faint hover:text-ink"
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
