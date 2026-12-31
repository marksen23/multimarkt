/**
 * Übergabe nach dem Verkauf. Gilt nur für verkaufte Artikel; davor steht
 * jeder Artikel auf `open`. `unknown` sind Verkäufe aus der Zeit vor
 * dieser Funktion.
 */
export type HandoverStatus = 'open' | 'shipped' | 'picked_up' | 'unknown';

export const SETTABLE_HANDOVER_STATUSES = ['open', 'shipped', 'picked_up'] as const;
export type SettableHandoverStatus = (typeof SETTABLE_HANDOVER_STATUSES)[number];

export interface HandoverRow {
  id: string;
  title: string | null;
  storageLocation: string | null;
  privateNote: string | null;
  buyer: string | null;
  portal: string | null;
  pickup: boolean;
  soldOn: string | null;
  bundleId: string | null;
  bundleTitle: string | null;
}

export interface HandoverPart {
  itemId: string;
  title: string | null;
  storageLocation: string | null;
  privateNote: string | null;
}

/** Eine Sendung: ein Artikel oder ein verkauftes Bundle mit allen Artikeln. */
export interface HandoverEntry {
  bundleTitle: string | null;
  parts: HandoverPart[];
  buyer: string | null;
  portal: string | null;
  method: 'shipping' | 'pickup';
  soldOn: string | null;
}

/** Fasst Artikel desselben Bundles zusammen. Die Reihenfolge der Zeilen bleibt. */
export function groupHandovers(rows: HandoverRow[]): HandoverEntry[] {
  const entries = new Map<string, HandoverEntry>();
  for (const row of rows) {
    const key = row.bundleId ?? row.id;
    let entry = entries.get(key);
    if (!entry) {
      entry = {
        bundleTitle: row.bundleTitle,
        parts: [],
        buyer: null,
        portal: null,
        method: 'shipping',
        soldOn: row.soldOn,
      };
      entries.set(key, entry);
    }
    entry.parts.push({
      itemId: row.id,
      title: row.title,
      storageLocation: row.storageLocation,
      privateNote: row.privateNote,
    });
    entry.buyer ??= row.buyer;
    entry.portal ??= row.portal;
    if (row.pickup) entry.method = 'pickup';
  }
  return [...entries.values()];
}
