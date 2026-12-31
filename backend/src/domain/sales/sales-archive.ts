import { EXPENSE_CATEGORY_LABELS, type ExpenseView } from './expense';
import { csvCell, formatCsvAmount, formatCsvDate } from './sales-report';

const MAX_LABEL = 60;

/** Unterlagen eines Zeitraums. Ohne Grenzen alle. */
export function salesArchiveFilename(range: { from: string | null; to: string | null }): string {
  if (range.from == null || range.to == null) return 'unterlagen-alle.zip';
  return `unterlagen-${range.from}_${range.to}.zip`;
}

/**
 * Pfad eines Belegs im Archiv: Tag, wozu er gehört und sein eigener Name.
 * `taken` hält die vergebenen Pfade, gleiche Namen bekommen eine Nummer.
 */
export function receiptPath(
  folder: 'ausgaben' | 'einkauf',
  receipt: { day: string; label: string; filename: string },
  taken: Set<string>,
): string {
  const dot = receipt.filename.lastIndexOf('.');
  const extension = receipt.filename.slice(dot);
  const base = `belege/${folder}/${receipt.day} ${safeLabel(receipt.label)} - ${receipt.filename.slice(0, dot)}`;
  let path = `${base}${extension}`;
  // Windows und macOS unterscheiden Groß- und Kleinschreibung nicht.
  for (let copy = 2; taken.has(path.toLowerCase()); copy += 1) path = `${base} (${copy})${extension}`;
  taken.add(path.toLowerCase());
  return path;
}

/** UTF-8 mit BOM, Semikolon, Dezimalkomma, CRLF, wie die Verkaufs-CSV. */
export function buildExpensesCsv(
  expenses: readonly ExpenseView[],
  receiptPaths: ReadonlyMap<string, readonly string[]>,
): string {
  const lines = ['Datum;Art;Notiz;Betrag EUR;Belege'];
  for (const expense of expenses) {
    lines.push(
      [
        formatCsvDate(expense.spentOn),
        EXPENSE_CATEGORY_LABELS[expense.category],
        csvCell(expense.note ?? ''),
        formatCsvAmount(expense.amountEur),
        csvCell((receiptPaths.get(expense.id) ?? []).join(', ')),
      ].join(';'),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function safeLabel(label: string): string {
  const safe = label
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...safe].slice(0, MAX_LABEL).join('').trim() || 'Ohne Titel';
}
