import { access, statfs } from 'node:fs/promises';
import { constants } from 'node:fs';

export type DiskProblem = 'missing' | 'unreadable';

export type LocalDisk =
  | { freeBytes: number; totalBytes: number; problem: null }
  | { freeBytes: null; totalBytes: null; problem: DiskProblem };

const DISK_TIMEOUT_MS = 2_000;

/**
 * Freier Platz des Dateisystems, auf dem der Ordner liegt.
 * Ein fehlender Ordner oder ein hängender Aufruf wird zu einem
 * Problem, nie zu einer Exception für den Aufrufer.
 */
export async function readLocalDisk(path: string): Promise<LocalDisk> {
  try {
    await withTimeout(access(path, constants.R_OK), DISK_TIMEOUT_MS);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return { freeBytes: null, totalBytes: null, problem: code === 'ENOENT' ? 'missing' : 'unreadable' };
  }
  try {
    const stats = await withTimeout(statfs(path), DISK_TIMEOUT_MS);
    const free = Number(stats.bavail) * Number(stats.bsize);
    const total = Number(stats.blocks) * Number(stats.bsize);
    if (!Number.isFinite(free) || !Number.isFinite(total) || free < 0 || total <= 0) {
      return { freeBytes: null, totalBytes: null, problem: 'unreadable' };
    }
    return { freeBytes: free, totalBytes: total, problem: null };
  } catch {
    return { freeBytes: null, totalBytes: null, problem: 'unreadable' };
  }
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}
