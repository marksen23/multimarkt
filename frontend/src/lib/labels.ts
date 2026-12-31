import type { ItemListEntry } from '../api/types';

/** A4 mit 3 × 8 Etiketten zu je 70 × 37 mm. */
export const LABELS_PER_SHEET = 24;

export interface Label {
  key: string;
  title: string;
  detail: string | null;
  url: string;
}

const fold = (location: string) => location.trim().toLowerCase();

export const sameLocation = (a: string | null, b: string) => a !== null && fold(a) === fold(b);

/** Lagerorte von Ware, die noch da ist, ohne Doppelte durch Groß- und Kleinschreibung. */
export function usedLocations(entries: ItemListEntry[]): string[] {
  const byKey = new Map<string, string>();
  for (const { item } of entries) {
    const location = item.storageLocation?.trim();
    if (!location || ['SOLD', 'ARCHIVED', 'CANCELLED'].includes(item.status)) continue;
    if (!byKey.has(fold(location))) byKey.set(fold(location), location);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
}

export function locationLabel(location: string, origin: string): Label {
  const url = new URL('/bestand', origin);
  url.searchParams.set('ort', location.trim());
  return { key: `ort:${fold(location)}`, title: location.trim(), detail: null, url: url.href };
}

export function itemLabel({ item }: ItemListEntry, origin: string): Label {
  return {
    key: item.id,
    title: item.title ?? 'Unbenannter Artikel',
    detail: item.storageLocation,
    url: new URL(`/items/${item.id}`, origin).href,
  };
}

/** Verteilt die Etiketten auf Blätter. `used` Plätze auf dem ersten Blatt bleiben frei. */
export function labelSheets(labels: Label[], used: number): (Label | null)[][] {
  if (labels.length === 0) return [];
  const cells = [...Array<null>(used).fill(null), ...labels];
  const sheets: (Label | null)[][] = [];
  for (let start = 0; start < cells.length; start += LABELS_PER_SHEET) {
    sheets.push(cells.slice(start, start + LABELS_PER_SHEET));
  }
  return sheets;
}

/** Unter diesen Adressen erreicht ein anderes Gerät den Server nicht. */
export function onlyThisDevice(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '[::1]' || hostname.startsWith('127.');
}
