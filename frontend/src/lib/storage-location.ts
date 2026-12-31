import type { ItemListEntry } from '../api/types';
import { channelSearchText } from './channel-status';

export const STORAGE_LOCATION_MAX = 120;

const KEY = 'resale_os_batch_location';

/** Letzter Lagerort der Serienerfassung, damit er beim nächsten Artikel stehen bleibt. */
export function readBatchLocation(): string {
  try {
    return sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function rememberBatchLocation(location: string): void {
  try {
    sessionStorage.setItem(KEY, location.trim());
  } catch {
    /* Der Ort bleibt dann nur stehen, solange die Seite offen ist */
  }
}

/** Suche im Bestand: Titel, Zustand, Lagerort, Notiz, Reservierung und Portal. */
export function matchesSearch(entry: ItemListEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const { title, condition, storageLocation, privateNote, reservedFor } = entry.item;
  return `${title ?? ''} ${condition ?? ''} ${storageLocation ?? ''} ${privateNote ?? ''} ${reservedFor ?? ''} ${channelSearchText(entry.listings)}`
    .toLowerCase()
    .includes(q);
}
