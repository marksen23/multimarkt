import { assertSafeArchiveEntries, backupArchiveName, parseBackupInstant } from './backup-names';
import { berlinIsoWeek, selectBackupsToDelete } from './backup-retention';

function at(iso: string): { name: string; createdAt: Date } {
  const createdAt = new Date(iso);
  return { name: backupArchiveName(createdAt), createdAt };
}

describe('backup retention', () => {
  it('keeps 7 daily copies and the newest of the 4 latest Berlin weeks', () => {
    const artifacts = [
      at('2026-12-04T02:00:00Z'),
      at('2026-12-03T02:00:00Z'),
      at('2026-12-02T02:00:00Z'),
      at('2026-12-01T02:00:00Z'),
      at('2026-11-30T02:00:00Z'),
      at('2026-11-29T02:00:00Z'),
      at('2026-11-28T02:00:00Z'),
      at('2026-11-27T02:00:00Z'),
      at('2026-11-22T02:00:00Z'),
      at('2026-11-15T02:00:00Z'),
      at('2026-11-08T02:00:00Z'),
      at('2026-11-01T02:00:00Z'),
    ];
    expect(berlinIsoWeek(new Date('2026-11-29T02:00:00Z'))).toBe('2026-W48');
    expect(berlinIsoWeek(new Date('2026-11-30T02:00:00Z'))).toBe('2026-W49');

    const doomed = selectBackupsToDelete(artifacts, { retainDaily: 7, retainWeekly: 4 }).map(
      (item) => item.createdAt.toISOString(),
    );
    expect(doomed.sort()).toEqual(
      [
        '2026-11-01T02:00:00.000Z',
        '2026-11-08T02:00:00.000Z',
        '2026-11-27T02:00:00.000Z',
      ].sort(),
    );
  });

  it('deletes nothing while fewer copies exist than the daily window', () => {
    const artifacts = [at('2026-12-04T02:00:00Z'), at('2026-12-03T02:00:00Z')];
    expect(selectBackupsToDelete(artifacts, { retainDaily: 7, retainWeekly: 4 })).toEqual([]);
  });

  it('rejects archive entries that leave the folder', () => {
    expect(() => assertSafeArchiveEntries('manifest.json\ndatabase.dump\nphotos/ok.jpg\n')).not.toThrow();
    expect(() => assertSafeArchiveEntries('photos/../../etc/passwd\n')).toThrow(/unsicheren Pfad/);
    expect(() => assertSafeArchiveEntries('/tmp/database.dump\n')).toThrow(/unsicheren Pfad/);
  });

  it('ignores names that are not backup archives', () => {
    expect(parseBackupInstant('notes.txt')).toBeNull();
    expect(parseBackupInstant('resaleos-20261204T020000Z-ab12cd.tar.gz')?.toISOString()).toBe(
      '2026-12-04T02:00:00.000Z',
    );
    expect(parseBackupInstant('resaleos-20261304T020000Z.tar.gz')).toBeNull();
  });
});
