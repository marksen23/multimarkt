/**
 * Ausgaben ohne Artikelbezug. Einkauf, Gebühren und Versand eines Artikels
 * stehen am Verkauf und gehören nicht hierher, sonst zählen sie doppelt.
 */

export const EXPENSE_CATEGORY_LABELS = {
  packaging: 'Verpackung',
  travel: 'Fahrtkosten',
  fees: 'Gebühren und Abos',
  equipment: 'Ausstattung',
  other: 'Sonstiges',
} as const;

export type ExpenseCategory = keyof typeof EXPENSE_CATEGORY_LABELS;

export const EXPENSE_CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[];

export interface ExpenseInput {
  spentOn: string;
  amountEur: number;
  category: ExpenseCategory;
  note?: string | null;
}

export interface ExpenseView {
  id: string;
  spentOn: string;
  amountEur: number;
  category: ExpenseCategory;
  note: string | null;
  receiptCount: number;
}

export interface ExpenseSummary {
  totalEur: number;
  /** Null, solange der Gewinn aus den Verkäufen unbekannt ist. */
  profitAfterExpensesEur: number | null;
}

export function summarizeExpenses(
  expenses: ReadonlyArray<{ amountEur: number }>,
  netProfitEur: number | null,
): ExpenseSummary {
  const totalCents = expenses.reduce((sum, expense) => sum + Math.round(expense.amountEur * 100), 0);
  return {
    totalEur: totalCents / 100,
    profitAfterExpensesEur:
      netProfitEur == null ? null : (Math.round(netProfitEur * 100) - totalCents) / 100,
  };
}
