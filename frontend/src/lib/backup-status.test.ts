import { describe, expect, it } from 'vitest';
import type { BackupStatus } from '../api/system';
import {
  backupStatusLabel,
  backupTarget,
  formatBackupSize,
  formatBackupTime,
  scheduleLabel,
} from './backup-status';

describe('backup status text', () => {
  it('describes the nightly schedule and a custom cron in German', () => {
    expect(scheduleLabel('0 3 * * *', 'Europe/Berlin')).toBe('Jede Nacht um 03:00 Uhr (Europe/Berlin).');
    expect(scheduleLabel('15 4 * * 1', 'Europe/Berlin')).toBe('Zeitplan 15 4 * * 1 (Europe/Berlin).');
  });

  it('names the states without inventing a success', () => {
    expect(backupStatusLabel(null)).toBe('Noch keine');
    expect(backupStatusLabel('succeeded')).toBe('Erfolgreich');
    expect(backupStatusLabel('failed')).toBe('Fehlgeschlagen');
    expect(backupStatusLabel('running')).toBe('Läuft gerade');
  });

  it('formats size and Berlin time', () => {
    expect(formatBackupSize(null)).toBe('—');
    expect(formatBackupSize(12)).toBe('12 B');
    expect(formatBackupSize(1536)).toBe('1,5 KB');
    expect(formatBackupTime(null)).toBe('Noch keine Sicherung');
    expect(formatBackupTime('2026-12-04T02:00:00.000Z')).toContain('03:00');
    expect(formatBackupTime('2026-12-04T02:00:00.000Z')).toContain('2026');
  });

  it('shows the last run target, and the configured target before the first run', () => {
    const base: BackupStatus = {
      enabled: true,
      cron: '0 3 * * *',
      timezone: 'Europe/Berlin',
      target: 'Ordner /data/backups',
      latest: null,
      readError: null,
    };
    expect(backupTarget(base)).toBe('Ordner /data/backups');
    expect(
      backupTarget({
        ...base,
        latest: {
          id: '1',
          status: 'succeeded',
          trigger: 'schedule',
          startedAt: '2026-12-04T02:00:00.000Z',
          finishedAt: '2026-12-04T02:00:05.000Z',
          sizeBytes: 10,
          target: 'Ordner /data/backups und S3 (kopien)',
          targetPath: '/data/backups/a.tar.gz',
          error: null,
        },
      }),
    ).toBe('Ordner /data/backups und S3 (kopien)');
  });
});
