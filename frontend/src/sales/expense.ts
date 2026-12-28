import type { ExpenseCategory } from '../api/expenses';

export const EXPENSE_CATEGORIES: { id: ExpenseCategory; label: string }[] = [
  { id: 'packaging', label: 'Verpackung' },
  { id: 'travel', label: 'Fahrtkosten' },
  { id: 'fees', label: 'Gebühren und Abos' },
  { id: 'equipment', label: 'Ausstattung' },
  { id: 'other', label: 'Sonstiges' },
];

export function expenseCategoryLabel(category: ExpenseCategory): string {
  return EXPENSE_CATEGORIES.find((option) => option.id === category)?.label ?? category;
}

/**
 * Betrag in deutscher Schreibweise. „1.234,56“ und „1.200“ haben Tausenderpunkte,
 * „12.50“ ist ein Dezimalpunkt. Alles andere ist kein Betrag.
 */
export function parseExpenseAmount(raw: string): number | null {
  const text = raw.trim();
  const plain = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text) ? text.replaceAll('.', '') : text;
  if (!/^\d+([.,]\d{1,2})?$/.test(plain)) return null;
  const value = Number(plain.replace(',', '.'));
  return value > 0 ? value : null;
}

/** Liegt der Tag im angezeigten Zeitraum? Ohne Grenzen immer. */
export function inRange(day: string, from: string | null, to: string | null): boolean {
  return (from == null || day >= from) && (to == null || day <= to);
}
