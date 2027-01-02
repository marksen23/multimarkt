import { useEffect, type RefObject } from 'react';

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** Offene Dialoge, der oberste zuletzt. Nur er hält den Fokus fest. */
const open: HTMLElement[] = [];

function focusable(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.getClientRects().length > 0 && !el.closest('[inert]'),
  );
}

/** Der Auslöser, oder bei einem Menüpunkt der Knopf, der das Menü öffnet. */
function returnTarget(trigger: Element | null): HTMLElement | null {
  if (!(trigger instanceof HTMLElement) || !trigger.isConnected) return null;
  const closed = trigger.closest('[inert]');
  if (!closed) return trigger;
  return closed.parentElement?.querySelector<HTMLElement>('[aria-haspopup]') ?? null;
}

/**
 * Tastaturbedienung eines modalen Dialogs: Beim Öffnen wandert der Fokus
 * hinein, Tab bleibt im Dialog, beim Schließen geht der Fokus zurück an den
 * Auslöser. `initial` wählt das Feld, das zuerst den Fokus bekommt; ohne
 * Treffer ist es der Dialog selbst (braucht `tabIndex={-1}`).
 */
export function useDialogFocus(ref: RefObject<HTMLElement | null>, active: boolean, initial?: string): void {
  useEffect(() => {
    const panel = ref.current;
    if (!active || !panel) return;
    const trigger = document.activeElement;
    open.push(panel);
    if (!panel.contains(trigger)) {
      const first = initial ? panel.querySelector<HTMLElement>(initial) : null;
      (first ?? panel).focus();
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || open[open.length - 1] !== panel) return;
      const items = focusable(panel);
      const first = items[0];
      const last = items[items.length - 1];
      const at = document.activeElement;
      if (!first || !last) {
        event.preventDefault();
        panel.focus();
      } else if (!panel.contains(at) || at === panel) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && at === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && at === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      const index = open.lastIndexOf(panel);
      if (index >= 0) open.splice(index, 1);
      returnTarget(trigger)?.focus();
    };
  }, [ref, active, initial]);
}
