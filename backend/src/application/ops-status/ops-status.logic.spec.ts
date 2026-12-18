import {
  buildOpsStatus,
  configuredIntervalMs,
  formatBytes,
  jobAllowedAgeMs,
  minimumCronIntervalMs,
  readOpsThresholds,
  type DiskFacts,
  type EbayFacts,
  type JobFacts,
  type OpsFacts,
  type OpsThresholds,
} from './ops-status.logic';

const NOW = new Date('2026-06-15T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

function thresholds(patch: Partial<OpsThresholds> = {}): OpsThresholds {
  return { ...readOpsThresholds({}), ...patch };
}

function job(patch: Partial<JobFacts> = {}): JobFacts {
  return {
    key: 'price-markdown',
    label: 'Preissenkung',
    enabled: true,
    intervalMs: HOUR,
    nextRunAt: new Date(NOW.getTime() + 30 * 60 * 1000).toISOString(),
    schedulerPresent: true,
    historyKnown: true,
    lastSuccessAt: new Date(NOW.getTime() - 30 * 60 * 1000).toISOString(),
    lastFailureAt: null,
    lastFailureError: null,
    running: false,
    ...patch,
  };
}

function ebay(patch: Partial<EbayFacts> = {}): EbayFacts {
  return {
    known: true,
    connected: true,
    source: 'database',
    health: 'ok',
    healthMessage: null,
    refreshExpiresAt: new Date(NOW.getTime() + 200 * DAY).toISOString(),
    accessExpiresAt: new Date(NOW.getTime() + 90 * 60 * 1000).toISOString(),
    accessRemainingMs: 90 * 60 * 1000,
    fulfillmentScope: 'granted',
    ...patch,
  };
}

function disk(patch: Partial<DiskFacts> = {}): DiskFacts {
  return {
    id: 'backup',
    label: 'Sicherungen',
    kind: 'local',
    path: '/data/backups',
    freeBytes: 40 * 1024 * 1024 * 1024,
    totalBytes: 100 * 1024 * 1024 * 1024,
    problem: null,
    ...patch,
  };
}

function facts(patch: Partial<OpsFacts> = {}): OpsFacts {
  return {
    now: NOW,
    jobs: [job()],
    jobsUnreadable: false,
    ebay: ebay(),
    disks: [
      disk(),
      disk({ id: 'photos', label: 'Fotos', path: '/app/uploads' }),
    ],
    database: 'ok',
    redis: 'ok',
    version: null,
    commit: null,
    ...patch,
  };
}

function codes(view: { warnings: { code: string; severity: string }[] }): string[] {
  return view.warnings.map((warning) => `${warning.severity}:${warning.code}`);
}

describe('ops status warnings', () => {
  it('stays quiet when the last run succeeded inside the interval', () => {
    const view = buildOpsStatus(facts(), thresholds());
    expect(view.warnings.filter((warning) => warning.severity !== 'info')).toEqual([]);
    expect(view.jobs[0].lastFinishedStatus).toBe('succeeded');
  });

  it('warns with the error text when the last finished run failed', () => {
    const view = buildOpsStatus(
      facts({
        jobs: [
          job({
            lastSuccessAt: new Date(NOW.getTime() - 2 * HOUR).toISOString(),
            lastFailureAt: new Date(NOW.getTime() - 10 * 60 * 1000).toISOString(),
            lastFailureError: 'Datenbank nicht erreichbar',
          }),
        ],
      }),
      thresholds(),
    );
    const failed = view.warnings.find((warning) => warning.code === 'job.price-markdown.failed');
    expect(failed?.severity).toBe('error');
    expect(failed?.message).toContain('Datenbank nicht erreichbar');
    expect(view.warnings.some((warning) => warning.code === 'job.price-markdown.stale')).toBe(false);
  });

  it('does not treat an older failure as the last run after a later success', () => {
    const view = buildOpsStatus(
      facts({
        jobs: [
          job({
            lastSuccessAt: new Date(NOW.getTime() - 20 * 60 * 1000).toISOString(),
            lastFailureAt: new Date(NOW.getTime() - 2 * HOUR).toISOString(),
            lastFailureError: 'früher',
          }),
        ],
      }),
      thresholds(),
    );
    expect(view.jobs[0].lastFinishedStatus).toBe('succeeded');
    expect(view.jobs[0].lastFailureError).toBe('früher');
    expect(view.warnings.some((warning) => warning.code.endsWith('.failed'))).toBe(false);
  });

  it('warns when the last success is older than the allowed age', () => {
    const view = buildOpsStatus(
      facts({
        jobs: [job({ lastSuccessAt: new Date(NOW.getTime() - 2 * HOUR).toISOString() })],
      }),
      thresholds(),
    );
    const stale = view.warnings.find((warning) => warning.code === 'job.price-markdown.stale');
    expect(stale?.severity).toBe('warn');
    expect(stale?.message).toContain('Preissenkung');
    expect(stale?.message).toContain('her');
  });

  it('does not warn about a disabled backup that is simply old', () => {
    const view = buildOpsStatus(
      facts({
        jobs: [
          job({
            key: 'backup',
            label: 'Nächtliche Sicherung',
            enabled: false,
            intervalMs: DAY,
            schedulerPresent: false,
            lastSuccessAt: new Date(NOW.getTime() - 10 * DAY).toISOString(),
            nextRunAt: null,
          }),
        ],
      }),
      thresholds(),
    );
    expect(codes(view)).toContain('info:job.backup.disabled');
    expect(view.warnings.some((warning) => warning.severity === 'warn' || warning.severity === 'error')).toBe(false);
    expect(view.jobs[0].nextRunAt).toBeNull();
  });

  it('still reports a failed backup when the schedule is off', () => {
    const view = buildOpsStatus(
      facts({
        jobs: [
          job({
            key: 'backup',
            label: 'Nächtliche Sicherung',
            enabled: false,
            lastSuccessAt: null,
            lastFailureAt: NOW.toISOString(),
            lastFailureError: 'Platte voll',
          }),
        ],
      }),
      thresholds(),
    );
    expect(view.warnings.find((warning) => warning.code === 'job.backup.failed')?.message).toContain('Platte voll');
  });

  it('uses about 26 hours for the nightly backup and a tighter window for a shorter cron', () => {
    const limits = thresholds();
    expect(jobAllowedAgeMs({ key: 'backup', intervalMs: DAY }, limits)).toBe(26 * HOUR);
    expect(jobAllowedAgeMs({ key: 'backup', intervalMs: 6 * HOUR }, limits)).toBe(6 * HOUR * 1.25);
    expect(jobAllowedAgeMs({ key: 'backup', intervalMs: 7 * DAY }, limits)).toBe(7 * DAY + 2 * HOUR);
    expect(jobAllowedAgeMs({ key: 'sale-conflict-sweep', intervalMs: 5 * 60 * 1000 }, limits)).toBe(
      5 * 60 * 1000 * 1.25,
    );
  });

  it('flags a nightly backup older than 26 hours and keeps one just inside', () => {
    const fresh = buildOpsStatus(
      facts({
        jobs: [
          job({
            key: 'backup',
            label: 'Nächtliche Sicherung',
            intervalMs: DAY,
            lastSuccessAt: new Date(NOW.getTime() - 25 * HOUR).toISOString(),
          }),
        ],
      }),
      thresholds(),
    );
    const late = buildOpsStatus(
      facts({
        jobs: [
          job({
            key: 'backup',
            label: 'Nächtliche Sicherung',
            intervalMs: DAY,
            lastSuccessAt: new Date(NOW.getTime() - 27 * HOUR).toISOString(),
          }),
        ],
      }),
      thresholds(),
    );
    expect(fresh.warnings.some((warning) => warning.code === 'job.backup.stale')).toBe(false);
    const stale = late.warnings.find((warning) => warning.code === 'job.backup.stale');
    expect(stale?.severity).toBe('warn');
    expect(stale?.message).toContain('26 Stunden');
  });

  it('warns when an enabled schedule is missing and redis is up', () => {
    const view = buildOpsStatus(
      facts({ jobs: [job({ schedulerPresent: false })] }),
      thresholds(),
    );
    expect(view.warnings.find((warning) => warning.code === 'job.price-markdown.unscheduled')?.severity).toBe('warn');
  });

  it('does not add an unscheduled warning when redis itself is down', () => {
    const view = buildOpsStatus(
      facts({
        redis: 'down',
        jobs: [job({ schedulerPresent: null })],
      }),
      thresholds(),
    );
    expect(view.warnings.map((warning) => warning.code)).toContain('dependency.redis');
    expect(view.warnings.some((warning) => warning.code.endsWith('.unscheduled'))).toBe(false);
  });

  it('asks to reconnect in Einrichtung when the refresh token expires soon, is expired, or is invalid', () => {
    const soon = buildOpsStatus(
      facts({ ebay: ebay({ refreshExpiresAt: new Date(NOW.getTime() + 10 * DAY).toISOString() }) }),
      thresholds(),
    );
    const expired = buildOpsStatus(
      facts({ ebay: ebay({ refreshExpiresAt: new Date(NOW.getTime() - HOUR).toISOString(), health: 'error' }) }),
      thresholds(),
    );
    const invalid = buildOpsStatus(
      facts({
        ebay: ebay({
          refreshExpiresAt: new Date(NOW.getTime() + 200 * DAY).toISOString(),
          health: 'error',
          healthMessage: 'eBay hat den Zugang abgelehnt.',
        }),
      }),
      thresholds(),
    );
    const healthy = buildOpsStatus(
      facts({ ebay: ebay({ refreshExpiresAt: new Date(NOW.getTime() + 20 * DAY).toISOString() }) }),
      thresholds(),
    );

    expect(soon.warnings.find((warning) => warning.code === 'ebay.refresh_soon')).toMatchObject({
      severity: 'warn',
    });
    expect(soon.warnings.find((warning) => warning.code === 'ebay.refresh_soon')?.message).toContain(
      'In der Einrichtung neu verbinden.',
    );
    expect(expired.warnings.filter((warning) => warning.code.startsWith('ebay.')).map((warning) => warning.code)).toEqual([
      'ebay.refresh_expired',
    ]);
    expect(expired.warnings[0].message).toContain('In der Einrichtung neu verbinden.');
    expect(invalid.warnings.find((warning) => warning.code === 'ebay.invalid')?.message).toContain(
      'eBay hat den Zugang abgelehnt.',
    );
    expect(healthy.warnings.some((warning) => warning.code.startsWith('ebay.refresh'))).toBe(false);
    expect(soon.ebay.refreshRemainingMs).toBe(10 * DAY);
  });

  it('keeps a missing eBay connection as info, without a badge-level warning', () => {
    const view = buildOpsStatus(facts({ ebay: ebay({ connected: false, source: null, refreshExpiresAt: null }) }), thresholds());
    expect(view.warnings).toEqual([
      expect.objectContaining({
        code: 'ebay.disconnected',
        severity: 'info',
        message: expect.stringContaining('Einrichtung'),
      }),
    ]);
  });

  it('mentions an environment refresh token has no stored expiry', () => {
    const view = buildOpsStatus(
      facts({ ebay: ebay({ source: 'environment', refreshExpiresAt: null, accessExpiresAt: null, accessRemainingMs: null }) }),
      thresholds(),
    );
    expect(view.warnings.find((warning) => warning.code === 'ebay.refresh_unknown')?.severity).toBe('info');
    expect(view.ebay.accessRemainingMs).toBeNull();
  });

  it('warns below 5 GiB and errors below 1 GiB, and skips object storage', () => {
    const low = buildOpsStatus(
      facts({
        disks: [
          disk({ freeBytes: 4 * 1024 * 1024 * 1024 }),
          disk({ id: 'photos', label: 'Fotos', kind: 's3', path: 'foto-bucket', freeBytes: null, totalBytes: null }),
        ],
      }),
      thresholds(),
    );
    const critical = buildOpsStatus(
      facts({ disks: [disk({ id: 'photos', label: 'Fotos', path: '/app/uploads', freeBytes: 500 * 1024 * 1024 })] }),
      thresholds(),
    );
    expect(low.warnings.find((warning) => warning.code === 'disk.backup.low')).toMatchObject({ severity: 'warn' });
    expect(low.warnings.find((warning) => warning.code === 'disk.backup.low')?.message).toContain('4,0 GB');
    expect(low.warnings.some((warning) => warning.code.startsWith('disk.photos'))).toBe(false);
    expect(low.disks[1].note).toContain('foto-bucket');
    expect(critical.warnings.find((warning) => warning.code === 'disk.photos.low')?.severity).toBe('error');
  });

  it('flags a missing backup directory and a missing photo directory', () => {
    const view = buildOpsStatus(
      facts({
        disks: [
          disk({ freeBytes: null, totalBytes: null, problem: 'missing' }),
          disk({ id: 'photos', label: 'Fotos', path: '/app/uploads', freeBytes: null, totalBytes: null, problem: 'unreadable' }),
        ],
      }),
      thresholds(),
    );
    expect(view.warnings.map((warning) => warning.code)).toEqual(
      expect.arrayContaining(['disk.backup.missing', 'disk.photos.unreadable']),
    );
  });

  it('keeps other checks when one section failed', () => {
    const view = buildOpsStatus(
      facts({
        jobsUnreadable: true,
        jobs: [job({ historyKnown: false, lastSuccessAt: null, lastFailureAt: new Date(0).toISOString(), lastFailureError: 'db' })],
        ebay: ebay({ known: false, connected: false, refreshExpiresAt: null }),
        database: 'ok',
        disks: [disk({ freeBytes: 100 * 1024 * 1024 })],
      }),
      thresholds(),
    );
    const found = view.warnings.map((warning) => warning.code);
    expect(found).toEqual(expect.arrayContaining(['check.jobs', 'check.ebay', 'disk.backup.low']));
    expect(found).not.toContain('job.price-markdown.failed');
  });

  it('does not repeat a job-history warning when the database is already down', () => {
    const view = buildOpsStatus(facts({ database: 'down', jobsUnreadable: true, ebay: ebay({ known: false }) }), thresholds());
    expect(view.warnings.map((warning) => warning.code)).toContain('dependency.database');
    expect(view.warnings.map((warning) => warning.code)).not.toContain('check.jobs');
    expect(view.warnings.map((warning) => warning.code)).not.toContain('check.ebay');
  });

  it('sorts errors before warnings before info', () => {
    const view = buildOpsStatus(
      facts({
        redis: 'down',
        ebay: ebay({ connected: false, source: null, refreshExpiresAt: null }),
        disks: [disk({ freeBytes: 2 * 1024 * 1024 * 1024 })],
      }),
      thresholds(),
    );
    expect(view.warnings.map((warning) => warning.severity)).toEqual(['error', 'warn', 'info']);
  });

  it('falls back when a threshold is missing or nonsense', () => {
    const parsed = readOpsThresholds({
      STATUS_DISK_WARN_BYTES: 'nope',
      STATUS_DISK_ERROR_BYTES: '999999999999',
      STATUS_BACKUP_MAX_AGE_HOURS: '0',
      STATUS_EBAY_REFRESH_WARN_DAYS: '',
      STATUS_JOB_GRACE_RATIO: '99',
    });
    expect(parsed.diskWarnBytes).toBe(5 * 1024 * 1024 * 1024);
    expect(parsed.diskErrorBytes).toBeLessThan(parsed.diskWarnBytes);
    expect(parsed.backupMaxAgeMs).toBe(26 * HOUR);
    expect(parsed.ebayRefreshWarnMs).toBe(14 * DAY);
    expect(parsed.jobGraceRatio).toBe(0.25);
  });

  it('reads the schedules the process actually uses', () => {
    expect(minimumCronIntervalMs('0 3 * * *')).toBe(DAY);
    expect(minimumCronIntervalMs('*/5 * * * *')).toBe(5 * 60 * 1000);
    expect(minimumCronIntervalMs('0 */6 * * *')).toBe(6 * HOUR);
    expect(minimumCronIntervalMs('15 4 * * 1')).toBe(7 * DAY);
    expect(minimumCronIntervalMs('not a cron')).toBeNull();
    expect(configuredIntervalMs('price-markdown', {})).toBe(HOUR);
    expect(configuredIntervalMs('sale-conflict-sweep', { SALE_CONFLICT_SWEEP_INTERVAL_MS: '120000' })).toBe(120_000);
    expect(configuredIntervalMs('backup', { BACKUP_CRON: '0 3 * * *' })).toBe(DAY);
    expect(configuredIntervalMs('ebay-order-sync', {})).toBe(15 * 60 * 1000);
    expect(configuredIntervalMs('ebay-order-sync', { EBAY_ORDER_SYNC_ENABLED: 'off' })).toBeNull();
    expect(configuredIntervalMs('ebay-offer-sync', {})).toBe(30 * 60 * 1000);
    expect(configuredIntervalMs('ebay-offer-sync', { EBAY_OFFER_SYNC_ENABLED: 'off' })).toBeNull();
    expect(configuredIntervalMs('ebay-offer-sync', { EBAY_OFFER_SYNC_INTERVAL_MS: '120000' })).toBe(120_000);
  });

  it('warns when eBay orders cannot be read and when the order sync failed', () => {
    const missing = buildOpsStatus(facts({ ebay: ebay({ fulfillmentScope: 'missing' }) }), thresholds());
    const scope = missing.warnings.find((warning) => warning.code === 'ebay.fulfillment_scope');
    expect(scope?.severity).toBe('warn');
    expect(scope?.message).toContain('einmal neu verbinden');

    const failed = buildOpsStatus(
      facts({
        jobs: [
          job({
            key: 'ebay-order-sync',
            label: 'eBay-Bestellabgleich',
            lastSuccessAt: null,
            lastFailureAt: new Date(NOW.getTime() - 60_000).toISOString(),
            lastFailureError: 'eBay ist gerade nicht erreichbar.',
          }),
        ],
      }),
      thresholds(),
    );
    expect(failed.warnings.find((warning) => warning.code === 'job.ebay-order-sync.failed')?.message).toContain(
      'nicht erreichbar',
    );
    expect(failed.jobs[0]?.key).toBe('ebay-order-sync');
    expect(failed.jobs[0]?.lastFailureError).toContain('nicht erreichbar');
  });

  it('formats sizes without depending on the system locale', () => {
    expect(formatBytes(4 * 1024 * 1024 * 1024)).toBe('4,0 GB');
    expect(formatBytes(500 * 1024 * 1024)).toBe('500 MB');
  });
});
