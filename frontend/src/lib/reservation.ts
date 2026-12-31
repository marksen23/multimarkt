import type { Item, ItemListEntry } from '../api/types';

export const RESERVED_FOR_MAX = 100;
export const RESERVATION_MAX_DAYS = 90;

/** Status, in denen sich ein Artikel jemandem zusagen lässt. */
export const RESERVABLE = new Set(['READY', 'LISTED']);

/** Kalendertag auf diesem Gerät, `offset` Tage weiter. */
export function localDay(offset = 0, now = new Date()): string {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

type Reservation = { reservedFor: string; reservedUntil: string };

/** Die Reservierung, solange sie für den Artikel noch etwas bedeutet. */
export function reservationOf(item: Item): Reservation | null {
  if (!RESERVABLE.has(item.status) || !item.reservedFor || !item.reservedUntil) return null;
  return { reservedFor: item.reservedFor, reservedUntil: item.reservedUntil };
}

export function reservationLabel({ reservedFor, reservedUntil }: Reservation, today = localDay()): string {
  const day = reservedUntil.split('-').reverse().join('.');
  if (reservedUntil < today) return `Reservierung für ${reservedFor} ist seit ${day} abgelaufen`;
  if (reservedUntil === today) return `Reserviert für ${reservedFor}, nur noch heute`;
  return `Reserviert für ${reservedFor} bis ${day}`;
}

/** Am letzten Tag und danach muss der Verkäufer entscheiden. Die älteste Frist zuerst. */
export function dueReservations(entries: ItemListEntry[], today = localDay()): ItemListEntry[] {
  return entries
    .filter(({ item }) => (reservationOf(item)?.reservedUntil ?? '9999') <= today)
    .sort((a, b) => a.item.reservedUntil!.localeCompare(b.item.reservedUntil!));
}
