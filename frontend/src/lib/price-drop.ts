import type { PriceDropPreview, PriceDropResult } from '../api/markdown';

/** Prozent zwischen 1 und 90, auch mit Komma. Alles andere ist keine Senkung. */
export function parsePercent(raw: string): number | null {
  const text = raw.trim();
  if (!/^\d{1,2}([.,]\d{1,2})?$/.test(text)) return null;
  const value = Number(text.replace(',', '.'));
  return value >= 1 && value <= 90 ? value : null;
}

/** Nur diese Artikel bekommen einen neuen Preis oder eine Aufgabe. */
export function droppable(preview: PriceDropPreview[]): (PriceDropPreview & { currentPrice: number; nextPrice: number })[] {
  return preview.filter(
    (row): row is PriceDropPreview & { currentPrice: number; nextPrice: number } =>
      row.nextPrice !== null && row.currentPrice !== null,
  );
}

/** Eine Zeile für das Ende, zum Beispiel „2 gesenkt, 1 als Aufgabe auf Heute“. */
export function dropSummary(results: PriceDropResult[]): string {
  const count = (status: PriceDropResult['status']) => results.filter((result) => result.status === status).length;
  const parts = [
    [count('lowered'), 'gesenkt'],
    [count('task'), 'als Aufgabe auf Heute'],
    [count('skipped'), 'nicht geändert'],
    [count('failed'), 'fehlgeschlagen'],
  ] as const;
  return parts
    .filter(([number]) => number > 0)
    .map(([number, label]) => `${number} ${label}`)
    .join(', ');
}
