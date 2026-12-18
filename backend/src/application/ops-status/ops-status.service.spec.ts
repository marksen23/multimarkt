import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Queue } from 'bullmq';
import { DataSource, Repository } from 'typeorm';
import { BackupRunEntity } from '../../infrastructure/database/entities/backup-run.entity';
import { EbayConnectionEntity } from '../../infrastructure/database/entities/ebay-connection.entity';
import { JobRunEntity } from '../../infrastructure/database/entities/job-run.entity';
import { ebayAccessTokenClock } from '../../marketplaces/ebay/ebay-access-token-clock';
import { OpsStatusService } from './ops-status.service';

function queue(overrides: Record<string, unknown> = {}): Queue {
  return {
    getJobScheduler: jest.fn().mockResolvedValue(undefined),
    get client() {
      return Promise.reject(new Error('redis down'));
    },
    ...overrides,
  } as unknown as Queue;
}

function serviceWith(input?: {
  jobRuns?: Partial<Repository<JobRunEntity>>;
  backupRuns?: Partial<Repository<BackupRunEntity>>;
  ebay?: Partial<Repository<EbayConnectionEntity>>;
  dataSource?: Partial<DataSource>;
  backupQueue?: Queue;
  offerQueue?: Queue;
}) {
  const jobRuns = {
    findOne: jest.fn().mockRejectedValue(new Error('db down')),
    ...input?.jobRuns,
  };
  const backupRuns = {
    find: jest.fn().mockRejectedValue(new Error('db down')),
    findOne: jest.fn().mockRejectedValue(new Error('db down')),
    ...input?.backupRuns,
  };
  const ebay = {
    findOneBy: jest.fn().mockRejectedValue(new Error('db down')),
    ...input?.ebay,
  };
  const dataSource = {
    query: jest.fn().mockRejectedValue(new Error('db down')),
    ...input?.dataSource,
  };
  const backupQueue = input?.backupQueue ?? queue();
  const offerQueue = input?.offerQueue ?? queue();
  const service = new OpsStatusService(
    jobRuns as unknown as Repository<JobRunEntity>,
    backupRuns as unknown as Repository<BackupRunEntity>,
    ebay as unknown as Repository<EbayConnectionEntity>,
    backupQueue,
    queue(),
    queue(),
    queue(),
    offerQueue,
    dataSource as unknown as DataSource,
  );
  return { service };
}

describe('OpsStatusService', () => {
  const previous = {
    BACKUP_DIR: process.env.BACKUP_DIR,
    UPLOAD_DIR: process.env.UPLOAD_DIR,
    S3_BUCKET: process.env.S3_BUCKET,
    BACKUP_S3_BUCKET: process.env.BACKUP_S3_BUCKET,
    EBAY_REFRESH_TOKEN: process.env.EBAY_REFRESH_TOKEN,
    APP_USER_ID: process.env.APP_USER_ID,
  };

  afterEach(() => {
    ebayAccessTokenClock.clear();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('still returns a status when every check fails', async () => {
    process.env.BACKUP_DIR = '/this/path/does/not/exist';
    process.env.UPLOAD_DIR = '/this/photo/path/does/not/exist';
    delete process.env.S3_BUCKET;
    delete process.env.BACKUP_S3_BUCKET;
    delete process.env.EBAY_REFRESH_TOKEN;
    const { service } = serviceWith();
    const view = await service.status(new Date('2026-06-15T12:00:00.000Z'));
    expect(view.checkedAt).toBe('2026-06-15T12:00:00.000Z');
    expect(view.jobs).toHaveLength(5);
    expect(view.jobs.map((job) => job.key)).toContain('ebay-order-sync');
    expect(view.jobs.map((job) => job.key)).toContain('ebay-offer-sync');
    expect(view.warnings.some((warning) => warning.severity === 'error' || warning.severity === 'warn')).toBe(true);
    expect(view.dependencies.database).toBe('down');
    expect(view.dependencies.redis).toBe('down');
  });

  it('reports a fresh backup and the cached access-token expiry without calling eBay', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ops-status-'));
    process.env.BACKUP_DIR = dir;
    process.env.UPLOAD_DIR = dir;
    delete process.env.S3_BUCKET;
    delete process.env.BACKUP_S3_BUCKET;
    delete process.env.EBAY_REFRESH_TOKEN;
    process.env.APP_USER_ID = '00000000-0000-0000-0000-000000000000';
    ebayAccessTokenClock.noteExpiresIn(3600, Date.parse('2026-06-15T12:00:00.000Z'));

    const now = new Date('2026-06-15T12:00:00.000Z');
    const success = {
      status: 'succeeded',
      startedAt: new Date(now.getTime() - 60 * 60 * 1000),
      finishedAt: new Date(now.getTime() - 59 * 60 * 1000),
      error: null,
    };
    const { service } = serviceWith({
      backupRuns: {
        find: jest.fn().mockResolvedValue([success]),
        findOne: jest.fn().mockImplementation(async (query: { where?: { status?: string } }) => {
          if (query.where?.status === 'succeeded') return success;
          return null;
        }),
      },
      ebay: { findOneBy: jest.fn().mockResolvedValue(null) },
      dataSource: { query: jest.fn().mockResolvedValue([{ '?column?': 1 }]) },
      backupQueue: queue({
        getJobScheduler: jest.fn().mockResolvedValue({ key: 'nightly-backup', name: 'run', pattern: '0 3 * * *', next: now.getTime() + 60_000 }),
        client: Promise.resolve({ info: async () => 'redis_version:7.2.0' }),
      }),
    });

    const view = await service.status(now);
    const backup = view.jobs.find((item) => item.key === 'backup');
    expect(backup?.lastFinishedStatus).toBe('succeeded');
    expect(backup?.nextRunAt).toBe(new Date(now.getTime() + 60_000).toISOString());
    expect(view.ebay.connected).toBe(false);
    expect(view.ebay.accessRemainingMs).toBe(3600 * 1000);
    expect(view.dependencies).toEqual({ database: 'ok', redis: 'ok' });
    expect(view.disks.find((item) => item.id === 'backup')?.freeBytes).toBeGreaterThan(0);
    expect(view.warnings.some((warning) => warning.code === 'job.backup.stale' || warning.code === 'disk.backup.low')).toBe(
      false,
    );
  });

  it('shows offer-sync success, failure and the next run from job_runs', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ops-offer-'));
    process.env.BACKUP_DIR = dir;
    process.env.UPLOAD_DIR = dir;
    delete process.env.S3_BUCKET;
    delete process.env.BACKUP_S3_BUCKET;
    delete process.env.EBAY_REFRESH_TOKEN;
    process.env.APP_USER_ID = '00000000-0000-0000-0000-000000000000';
    const now = new Date('2026-06-15T12:00:00.000Z');
    const successAt = new Date('2026-06-15T09:00:00.000Z');
    const failureAt = new Date('2026-06-15T11:40:00.000Z');
    const next = now.getTime() + 30 * 60 * 1000;
    const { service } = serviceWith({
      jobRuns: {
        findOne: jest.fn().mockImplementation(async (query: { where?: { jobKey?: string; status?: string } }) => {
          if (query.where?.jobKey !== 'ebay-offer-sync') return null;
          if (query.where.status === 'succeeded') return { finishedAt: successAt, error: null, status: 'succeeded' };
          if (query.where.status === 'failed') {
            return { finishedAt: failureAt, error: 'eBay hat die Anfrage abgelehnt (HTTP 500).', status: 'failed' };
          }
          return null;
        }),
      },
      backupRuns: {
        find: jest.fn().mockResolvedValue([]),
        findOne: jest.fn().mockResolvedValue(null),
      },
      ebay: { findOneBy: jest.fn().mockResolvedValue(null) },
      dataSource: { query: jest.fn().mockResolvedValue([{ '?column?': 1 }]) },
      backupQueue: queue({
        client: Promise.resolve({ info: async () => 'redis_version:7.2.0' }),
      }),
      offerQueue: queue({
        getJobScheduler: jest.fn().mockResolvedValue({ every: 30 * 60 * 1000, next }),
      }),
    });

    const view = await service.status(now);
    const job = view.jobs.find((item) => item.key === 'ebay-offer-sync');
    expect(job?.label).toBe('eBay-Angebotsabgleich');
    expect(job?.lastSuccessAt).toBe(successAt.toISOString());
    expect(job?.lastFailureAt).toBe(failureAt.toISOString());
    expect(job?.lastFailureError).toContain('HTTP 500');
    expect(job?.lastFinishedStatus).toBe('failed');
    expect(job?.nextRunAt).toBe(new Date(next).toISOString());
    expect(view.warnings.some((warning) => warning.code === 'job.ebay-offer-sync.failed')).toBe(true);
  });

  it('warns when the last offer sync success is stale', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ops-offer-stale-'));
    process.env.BACKUP_DIR = dir;
    process.env.UPLOAD_DIR = dir;
    delete process.env.S3_BUCKET;
    delete process.env.BACKUP_S3_BUCKET;
    delete process.env.EBAY_REFRESH_TOKEN;
    const now = new Date('2026-06-15T12:00:00.000Z');
    const successAt = new Date(now.getTime() - 3 * 60 * 60 * 1000);
    const { service } = serviceWith({
      jobRuns: {
        findOne: jest.fn().mockImplementation(async (query: { where?: { jobKey?: string; status?: string } }) => {
          if (query.where?.jobKey === 'ebay-offer-sync' && query.where.status === 'succeeded') {
            return { finishedAt: successAt, error: null, status: 'succeeded' };
          }
          return null;
        }),
      },
      backupRuns: { find: jest.fn().mockResolvedValue([]), findOne: jest.fn().mockResolvedValue(null) },
      ebay: { findOneBy: jest.fn().mockResolvedValue(null) },
      dataSource: { query: jest.fn().mockResolvedValue([{ '?column?': 1 }]) },
      backupQueue: queue({ client: Promise.resolve({ info: async () => 'redis_version:7.2.0' }) }),
      offerQueue: queue({
        getJobScheduler: jest.fn().mockResolvedValue({ every: 30 * 60 * 1000, next: now.getTime() + 60_000 }),
      }),
    });
    const view = await service.status(now);
    expect(view.warnings.some((warning) => warning.code === 'job.ebay-offer-sync.stale')).toBe(true);
  });
});
