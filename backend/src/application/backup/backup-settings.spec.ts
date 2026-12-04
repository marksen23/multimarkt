import { readBackupSettings, targetLabel } from './backup-settings';
import { redactSecrets } from './backup-redact';
import { pgDumpArgs, pgProcessEnv } from './backup-pg';
import { parseManifest } from './backup-manifest';

describe('readBackupSettings', () => {
  it('defaults to a nightly Berlin backup in /data/backups', () => {
    const settings = readBackupSettings({}, '/app');
    expect(settings.enabled).toBe(true);
    expect(settings.cron).toBe('0 3 * * *');
    expect(settings.timezone).toBe('Europe/Berlin');
    expect(settings.backupDir).toBe('/data/backups');
    expect(settings.retainDaily).toBe(7);
    expect(settings.retainWeekly).toBe(4);
    expect(settings.photoMode).toBe('archive');
    expect(settings.s3).toBeNull();
    expect(settings.uploadDir).toBe('/app/uploads');
    expect(targetLabel(settings)).toBe('Ordner /data/backups');
  });

  it('treats false, 0, off and no as disabled, and an empty directory as no local copy', () => {
    for (const value of ['false', '0', 'off', 'no', ' FALSE ']) {
      expect(readBackupSettings({ BACKUP_ENABLED: value }).enabled).toBe(false);
    }
    const settings = readBackupSettings({
      BACKUP_DIR: '  ',
      BACKUP_S3_BUCKET: 'backups',
      BACKUP_S3_ACCESS_KEY_ID: 'key',
      BACKUP_S3_SECRET_ACCESS_KEY: 'secret',
      BACKUP_S3_ENDPOINT: 'https://example.r2.cloudflarestorage.com',
    });
    expect(settings.backupDir).toBe('');
    expect(settings.s3?.complete).toBe(true);
    expect(settings.s3?.prefix).toBe('resaleos-backups/');
    expect(targetLabel(settings)).toBe('S3 (backups)');
  });

  it('keeps an incomplete S3 target so the run can say which value is missing', () => {
    const settings = readBackupSettings({ BACKUP_S3_BUCKET: 'backups' });
    expect(settings.s3).toMatchObject({ bucket: 'backups', complete: false });
    expect(targetLabel(settings)).toBe('Ordner /data/backups und S3 (backups)');
  });

  it('switches photos to a manifest when S3_BUCKET is set', () => {
    expect(readBackupSettings({ S3_BUCKET: 'photos' }).photoMode).toBe('s3-manifest');
  });

  it('replaces a broken cron or timezone instead of refusing to start', () => {
    const settings = readBackupSettings({
      BACKUP_CRON: 'not a cron',
      BACKUP_TIMEZONE: 'Mars/Olympus',
      BACKUP_RETAIN_DAILY: '0',
      BACKUP_RETAIN_WEEKLY: 'viel',
    });
    expect(settings.cronReplaced).toBe(true);
    expect(settings.cron).toBe('0 3 * * *');
    expect(settings.timezoneReplaced).toBe(true);
    expect(settings.timezone).toBe('Europe/Berlin');
    expect(settings.retainDaily).toBe(7);
    expect(settings.retainWeekly).toBe(4);
  });
});

describe('pgProcessEnv', () => {
  it('keeps the password out of the dump arguments', () => {
    const { env, database } = pgProcessEnv(
      'postgres://resale:supersecret@db.internal:5432/resale_os?sslmode=require',
      { PATH: '/usr/bin' },
    );
    expect(database).toBe('resale_os');
    expect(env.PGPASSWORD).toBe('supersecret');
    expect(env.PGHOST).toBe('db.internal');
    expect(env.PGSSLMODE).toBe('require');
    expect(pgDumpArgs(database, '/tmp/database.dump').join(' ')).not.toContain('supersecret');
  });

  it('rejects a URL that is not postgres', () => {
    expect(() => pgProcessEnv('mysql://localhost/db')).toThrow(/postgres:\/\//);
  });
});

describe('redactSecrets', () => {
  it('removes the database URL before a shorter password inside it', () => {
    const text = redactSecrets('failed postgres://resale:supersecret@localhost/db password supersecret', [
      'postgres://resale:supersecret@localhost/db',
      'supersecret',
    ]);
    expect(text).not.toContain('supersecret');
    expect(text).toContain('***');
  });
});

describe('parseManifest', () => {
  it('rejects a dump path that is not the fixed file name', () => {
    expect(() =>
      parseManifest({ format: 1, photoMode: 'archive', databaseFile: '../database.dump', photoKeys: [] }),
    ).toThrow(/Datenbank-Dump/);
  });

  it('drops unsafe photo keys', () => {
    const manifest = parseManifest({
      format: 1,
      photoMode: 's3-manifest',
      databaseFile: 'database.dump',
      photoBucket: 'photos',
      photoKeys: ['ok.jpg', '../secret', 'a b.jpg'],
    });
    expect(manifest.photoKeys).toEqual(['ok.jpg']);
    expect(manifest.photosDir).toBeNull();
  });
});
