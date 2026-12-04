const ARCHIVE_NAME =
  /^resaleos-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z(?:-[A-Za-z0-9]+)?\.tar\.gz$/;

/** UTC-Stempel, damit der Dateiname sortierbar ist. Beispiel: resaleos-20261204T020000Z.tar.gz */
export function backupArchiveName(now: Date, suffix?: string): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const extra = suffix ? `-${suffix}` : '';
  return `resaleos-${stamp}${extra}.tar.gz`;
}

/** tar -tzf. Absolute Pfade und `..` kommen nicht aus diesem Programm. */
export function assertSafeArchiveEntries(listing: string): void {
  for (const line of listing.split('\n')) {
    const name = line.trim();
    if (!name) continue;
    if (name.startsWith('/') || name.split('/').includes('..')) {
      throw new Error('Die Sicherung enthält einen unsicheren Pfad.');
    }
  }
}

export function parseBackupInstant(name: string): Date | null {
  const match = ARCHIVE_NAME.exec(name);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const instant = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    Number.isNaN(instant.getTime()) ||
    instant.getUTCFullYear() !== year ||
    instant.getUTCMonth() !== month - 1 ||
    instant.getUTCDate() !== day
  ) {
    return null;
  }
  return instant;
}
