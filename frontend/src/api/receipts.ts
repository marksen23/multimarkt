import { api } from './client';

/** Ein Beleg gehört zu einer Ausgabe oder zum Einkauf eines Artikels. */
export type ReceiptOwner = { expenseId: string } | { itemId: string };

export interface Receipt {
  id: string;
  filename: string;
  mimeType: 'application/pdf' | 'image/jpeg';
  sizeBytes: number;
  createdAt: string;
}

export const receiptsApi = {
  list: (owner: ReceiptOwner) => api.get<Receipt[]>(`/receipts?${new URLSearchParams({ ...owner })}`),
  add: (owner: ReceiptOwner, file: File) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(owner)) form.append(key, value);
    form.append('file', file);
    return api.postForm<Receipt>('/receipts', form);
  },
  file: (id: string) => api.download(`/receipts/${id}/file`),
  remove: (id: string) => api.delete<{ removed: boolean }>(`/receipts/${id}`),
};
