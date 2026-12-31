import { addDays, berlinIsoDate } from '../sales/recent-weeks';
import { isRealCalendarDay } from '../sales/sale-date';
import type { ItemLifecycleState } from '../state-vocabulary';

/** Nur was noch zu verkaufen ist, lässt sich jemandem zusagen. */
export const RESERVABLE_STATUSES: ItemLifecycleState[] = ['READY', 'LISTED'];

export const RESERVED_FOR_MAX = 100;
const MAX_DAYS = 90;

/** Der letzte Tag zählt noch mit. */
export function isReserved(reservedUntil: string | null, now: Date): boolean {
  return reservedUntil != null && reservedUntil >= berlinIsoDate(now);
}

/** Fehlermeldung zur Frist oder null, wenn sie passt. */
export function reservationDateError(day: string, now: Date): string | null {
  if (!isRealCalendarDay(day)) return 'Die Frist muss ein gültiger Tag sein.';
  const today = berlinIsoDate(now);
  if (day < today) return 'Die Frist liegt in der Vergangenheit.';
  if (day > addDays(today, MAX_DAYS)) return `Die Frist darf höchstens ${MAX_DAYS} Tage entfernt sein.`;
  return null;
}
