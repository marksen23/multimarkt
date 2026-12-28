import { api } from './client';

export type ExpenseCategory = 'packaging' | 'travel' | 'fees' | 'equipment' | 'other';

export interface ExpenseInput {
  /** Kalendertag, JJJJ-MM-TT. */
  spentOn: string;
  amountEur: number;
  category: ExpenseCategory;
  note: string | null;
}

export interface Expense extends ExpenseInput {
  id: string;
  receiptCount: number;
}

/** Die Liste je Zeitraum steht in `salesApi.overview`. */
export const expensesApi = {
  create: (body: ExpenseInput) => api.post<Expense>('/expenses', body),
  update: (id: string, body: ExpenseInput) => api.patch<Expense>(`/expenses/${id}`, body),
  remove: (id: string) => api.delete<{ removed: boolean }>(`/expenses/${id}`),
};
