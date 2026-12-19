const KEY = 'resale_os_batch_session';

export interface BatchSessionItem {
  id: string;
  title: string | null;
}

export function readBatchSession(): BatchSessionItem[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BatchSessionItem[];
    return Array.isArray(parsed) ? parsed.filter((row) => row && typeof row.id === 'string') : [];
  } catch {
    return [];
  }
}

export function writeBatchSession(items: BatchSessionItem[]): void {
  sessionStorage.setItem(KEY, JSON.stringify(items));
}

export function rememberBatchItem(item: BatchSessionItem): BatchSessionItem[] {
  const next = [...readBatchSession().filter((row) => row.id !== item.id), item];
  writeBatchSession(next);
  return next;
}

export function batchSessionLabel(count: number): string {
  if (count === 1) return '1 Artikel in dieser Serie erfasst';
  return `${count} Artikel in dieser Serie erfasst`;
}

export function nextReviewId(ids: string[], currentId: string): string | null {
  const index = ids.indexOf(currentId);
  if (index < 0) return ids[0] ?? null;
  return ids[index + 1] ?? null;
}
