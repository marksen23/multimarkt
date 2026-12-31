import type { Item, ItemListEntry } from '../api/types';
import { localDay } from './reservation';

const GONE = new Set<Item['status']>(['SOLD', 'ARCHIVED', 'CANCELLED']);
const DAY_MS = 86_400_000;

export interface TiedArticle {
  id: string;
  title: string;
  priceEur: number;
  days: number;
}

export interface TiedCapital {
  totalEur: number;
  /** Unverkaufte Artikel mit Einkaufspreis. */
  counted: number;
  /** Unverkaufte Artikel ohne Einkaufspreis, in der Summe nicht enthalten. */
  missing: number;
  /** Am längsten liegende zuerst. Artikel für 0 € binden nichts und fehlen hier. */
  longest: TiedArticle[];
}

/** Tage seit dem Einkauf. Ohne Einkaufsdatum zählt der Tag, an dem der Artikel angelegt wurde. */
function daysLying(item: Item, now: Date): number {
  const start = item.purchaseDate?.slice(0, 10) ?? localDay(0, new Date(item.createdAt));
  return Math.max(0, Math.round((Date.parse(localDay(0, now)) - Date.parse(start)) / DAY_MS));
}

export function tiedCapital(entries: ItemListEntry[], limit = 5, now = new Date()): TiedCapital {
  const unsold = entries.map(({ item }) => item).filter((item) => !GONE.has(item.status));
  const priced = unsold.flatMap((item) =>
    item.purchasePriceEur == null
      ? []
      : [
          {
            id: item.id,
            title: item.title ?? 'Unbenannter Artikel',
            priceEur: item.purchasePriceEur,
            days: daysLying(item, now),
          },
        ],
  );
  return {
    totalEur: priced.reduce((cents, { priceEur }) => cents + Math.round(priceEur * 100), 0) / 100,
    counted: priced.length,
    missing: unsold.length - priced.length,
    longest: priced
      .filter(({ priceEur }) => priceEur > 0)
      .sort((a, b) => b.days - a.days || b.priceEur - a.priceEur)
      .slice(0, limit),
  };
}
