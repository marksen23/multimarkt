import type { HandoverEntry, HandoverMethod } from '../api/types';
import { portalLabel } from '../margin/sale-closeout';

/** Statuswechsel, den der Haupt-Button auslöst. */
export function doneStatus(method: HandoverMethod): 'shipped' | 'picked_up' {
  return method === 'pickup' ? 'picked_up' : 'shipped';
}

export function doneLabel(method: HandoverMethod): string {
  return method === 'pickup' ? 'Übergeben' : 'Verschickt';
}

export function germanDay(iso: string): string {
  return iso.slice(0, 10).split('-').reverse().join('.');
}

/** „Abholung · Max · eBay · verkauft am 24.12.2026“, ohne Lücken für fehlende Angaben. */
export function handoverMeta(entry: HandoverEntry): string {
  return [
    entry.method === 'pickup' ? 'Abholung' : 'Versand',
    entry.buyer,
    entry.portal ? portalLabel(entry.portal) : null,
    entry.soldOn ? `verkauft am ${germanDay(entry.soldOn)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function handoverToast(status: 'open' | 'shipped' | 'picked_up', itemCount: number): string {
  const text =
    status === 'shipped' ? 'Als verschickt markiert.' : status === 'picked_up' ? 'Als übergeben markiert.' : 'Wieder offen.';
  return itemCount > 1 ? `${text} Gilt für alle ${itemCount} Artikel im Bundle.` : text;
}
