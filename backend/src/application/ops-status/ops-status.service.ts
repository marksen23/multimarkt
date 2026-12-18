import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { DataSource, Repository } from 'typeorm';
import { BackupRunEntity } from '../../infrastructure/database/entities/backup-run.entity';
import { EbayConnectionEntity } from '../../infrastructure/database/entities/ebay-connection.entity';
import { JobRunEntity } from '../../infrastructure/database/entities/job-run.entity';
import { resolveFulfillmentScope } from '../../domain/ebay/fulfillment-scope';
import { readEbayOfferSyncSettings } from '../../domain/ebay/offer-sync';
import { readEbayOrderSyncSettings } from '../../domain/ebay/order-sync-settings';
import { BACKUP_QUEUE, EBAY_OFFER_SYNC_QUEUE, EBAY_ORDER_SYNC_QUEUE, PRICE_MARKDOWN_QUEUE, SALE_CONFLICT_EVALUATION_QUEUE } from '../../infrastructure/queue/queue-names';
import { EBAY_OFFER_SYNC_SCHEDULER_ID } from '../ebay-offers/ebay-offer-sync.scheduler';
import { EBAY_ORDER_SYNC_SCHEDULER_ID } from '../ebay-orders/ebay-order-sync.scheduler';
import { ebayValueConfigured } from '../../domain/listing/ebay-sell-readiness';
import { BACKUP_SCHEDULER_ID } from '../backup/backup-scheduler.service';
import { readBackupSettings, type BackupSettings } from '../backup/backup-settings';
import { PRICE_MARKDOWN_SCHEDULER_ID } from '../markdown/markdown-scheduler.service';
import { SALE_CONFLICT_SWEEP_SCHEDULER_ID } from '../sale-conflict/sale-conflict-scheduler.service';
import { readLocalDisk } from './disk-space';
import { ebayAccessTokenClock } from '../../marketplaces/ebay/ebay-access-token-clock';
import {
  buildOpsStatus,
  configuredIntervalMs,
  minimumCronIntervalMs,
  readOpsThresholds,
  readRevision,
  type DiskFacts,
  type EbayFacts,
  type JobFacts,
  type OpsStatusView,
} from './ops-status.logic';

const CHECK_TIMEOUT_MS = 2_500;
const STUCK_BACKUP_MS = 3 * 60 * 60 * 1000;

interface ScheduledJobDef {
  key: string;
  label: string;
  schedulerId: string;
}

const SCHEDULED_JOBS: readonly ScheduledJobDef[] = [
  { key: 'backup', label: 'Nächtliche Sicherung', schedulerId: BACKUP_SCHEDULER_ID },
  { key: 'price-markdown', label: 'Preissenkung', schedulerId: PRICE_MARKDOWN_SCHEDULER_ID },
  { key: 'sale-conflict-sweep', label: 'Verkaufsabgleich', schedulerId: SALE_CONFLICT_SWEEP_SCHEDULER_ID },
  { key: 'ebay-order-sync', label: 'eBay-Bestellabgleich', schedulerId: EBAY_ORDER_SYNC_SCHEDULER_ID },
  { key: 'ebay-offer-sync', label: 'eBay-Angebotsabgleich', schedulerId: EBAY_OFFER_SYNC_SCHEDULER_ID },
];

const UNKNOWN_EBAY: EbayFacts = {
  known: false,
  connected: false,
  source: null,
  health: 'unknown',
  healthMessage: null,
  refreshExpiresAt: null,
  accessExpiresAt: null,
  accessRemainingMs: null,
  fulfillmentScope: 'unknown',
};

/**
 * Liest den Betriebsstatus. Jede Prüfung fängt ihren eigenen Fehler.
 * Der Endpunkt soll auch dann eine Antwort liefern, wenn Platte,
 * Redis oder die Datenbank gerade nicht mitspielen.
 */
@Injectable()
export class OpsStatusService {
  private readonly logger = new Logger(OpsStatusService.name);

  constructor(
    @InjectRepository(JobRunEntity) private readonly jobRuns: Repository<JobRunEntity>,
    @InjectRepository(BackupRunEntity) private readonly backupRuns: Repository<BackupRunEntity>,
    @InjectRepository(EbayConnectionEntity) private readonly ebayConnections: Repository<EbayConnectionEntity>,
    @InjectQueue(BACKUP_QUEUE) private readonly backupQueue: Queue,
    @InjectQueue(PRICE_MARKDOWN_QUEUE) private readonly markdownQueue: Queue,
    @InjectQueue(SALE_CONFLICT_EVALUATION_QUEUE) private readonly saleQueue: Queue,
    @InjectQueue(EBAY_ORDER_SYNC_QUEUE) private readonly ebayOrderQueue: Queue,
    @InjectQueue(EBAY_OFFER_SYNC_QUEUE) private readonly ebayOfferQueue: Queue,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async status(now = new Date()): Promise<OpsStatusView> {
    try {
      const [jobState, ebay, disks, database, redis] = await Promise.all([
        this.collectJobs(now),
        this.collectEbay(now),
        this.collectDisks(),
        this.pingDatabase(),
        this.pingRedis(),
      ]);
      return buildOpsStatus(
        {
          now,
          jobs: jobState.jobs,
          jobsUnreadable: jobState.jobsUnreadable,
          ebay,
          disks,
          database,
          redis,
          ...readRevision(process.env),
        },
        readOpsThresholds(process.env),
      );
    } catch (error) {
      this.logger.error(`Betriebsstatus: ${(error as Error).message}`);
      return this.fallback(now);
    }
  }

  private async collectJobs(now: Date): Promise<{ jobs: JobFacts[]; jobsUnreadable: boolean }> {
    const settings = readBackupSettings(process.env);
    const jobs: JobFacts[] = [];
    let jobsUnreadable = false;
    for (const def of SCHEDULED_JOBS) {
      try {
        const facts = await this.oneJob(def, settings, now);
        jobs.push(facts);
        if (!facts.historyKnown) jobsUnreadable = true;
      } catch (error) {
        this.logger.error(`Job ${def.key}: ${(error as Error).message}`);
        jobs.push(emptyJob(def));
        jobsUnreadable = true;
      }
    }
    return { jobs, jobsUnreadable };
  }

  private async oneJob(def: ScheduledJobDef, settings: BackupSettings, now: Date): Promise<JobFacts> {
    const enabled = this.jobEnabled(def.key, settings);
    const [history, schedule] = await Promise.all([
      this.history(def.key, now),
      this.scheduler(this.queueFor(def.key), def.schedulerId),
    ]);
    const intervalFromSchedule =
      schedule.every != null && schedule.every > 0
        ? schedule.every
        : schedule.pattern
          ? minimumCronIntervalMs(schedule.pattern)
          : null;
    return {
      key: def.key,
      label: def.label,
      enabled,
      intervalMs: intervalFromSchedule ?? configuredIntervalMs(def.key, process.env),
      nextRunAt: enabled && schedule.next != null ? new Date(schedule.next).toISOString() : null,
      schedulerPresent: schedule.present,
      ...history,
    };
  }

  private async history(key: string, now: Date): Promise<Omit<JobFacts, 'key' | 'label' | 'enabled' | 'intervalMs' | 'nextRunAt' | 'schedulerPresent'>> {
    try {
      if (key === 'backup') return await this.backupHistory(now);
      return await this.jobHistory(key);
    } catch (error) {
      this.logger.error(`Laufliste ${key}: ${(error as Error).message}`);
      return { historyKnown: false, lastSuccessAt: null, lastFailureAt: null, lastFailureError: null, running: false };
    }
  }

  private async jobHistory(key: string): Promise<Omit<JobFacts, 'key' | 'label' | 'enabled' | 'intervalMs' | 'nextRunAt' | 'schedulerPresent'>> {
    const [success, failure] = await Promise.all([
      this.jobRuns.findOne({ where: { jobKey: key, status: 'succeeded' }, order: { finishedAt: 'DESC' } }),
      this.jobRuns.findOne({ where: { jobKey: key, status: 'failed' }, order: { finishedAt: 'DESC' } }),
    ]);
    return {
      historyKnown: true,
      lastSuccessAt: iso(success?.finishedAt ?? null),
      lastFailureAt: iso(failure?.finishedAt ?? null),
      lastFailureError: failure?.error ?? null,
      running: false,
    };
  }

  private async backupHistory(now: Date): Promise<Omit<JobFacts, 'key' | 'label' | 'enabled' | 'intervalMs' | 'nextRunAt' | 'schedulerPresent'>> {
    const [latestRows, success, failure] = await Promise.all([
      this.backupRuns.find({ order: { startedAt: 'DESC' }, take: 1 }),
      this.backupRuns.findOne({ where: { status: 'succeeded' }, order: { startedAt: 'DESC' } }),
      this.backupRuns.findOne({ where: { status: 'failed' }, order: { startedAt: 'DESC' } }),
    ]);
    const latest = latestRows[0];
    const started = latest ? timeOf(latest.startedAt) : null;
    const stuck =
      latest?.status === 'running' && started != null && now.getTime() - started > STUCK_BACKUP_MS;
    let lastFailureAt = iso(failure?.finishedAt ?? failure?.startedAt ?? null);
    let lastFailureError = failure?.error ?? null;
    if (stuck && (lastFailureAt == null || (timeOf(lastFailureAt) ?? 0) < (started ?? 0))) {
      lastFailureAt = new Date(started! + STUCK_BACKUP_MS).toISOString();
      lastFailureError = 'Die Sicherung wurde unterbrochen.';
    }
    return {
      historyKnown: true,
      lastSuccessAt: iso(success?.finishedAt ?? success?.startedAt ?? null),
      lastFailureAt,
      lastFailureError,
      running: latest?.status === 'running' && !stuck,
    };
  }

  private async scheduler(
    queue: Queue,
    id: string,
  ): Promise<{ present: boolean | null; every: number | null; pattern: string | null; next: number | null }> {
    try {
      const row = await withTimeout(queue.getJobScheduler(id), CHECK_TIMEOUT_MS);
      if (!row) return { present: false, every: null, pattern: null, next: null };
      return {
        present: true,
        every: typeof row.every === 'number' ? row.every : null,
        pattern: row.pattern ?? null,
        next: typeof row.next === 'number' ? row.next : null,
      };
    } catch (error) {
      this.logger.error(`Zeitplan ${id}: ${(error as Error).message}`);
      return { present: null, every: null, pattern: null, next: null };
    }
  }

  private async collectEbay(now: Date): Promise<EbayFacts> {
    const access = ebayAccessTokenClock.peek(now.getTime());
    try {
      const envToken = ebayValueConfigured(process.env.EBAY_REFRESH_TOKEN);
      const userId = process.env.APP_USER_ID?.trim() ?? '';
      const row = userId ? await this.ebayConnections.findOneBy({ userId }) : null;
      const dbConnected = Boolean(row?.refreshTokenCiphertext);
      const source = dbConnected ? 'database' : envToken ? 'environment' : null;
      const health = source === 'database' && row ? normalizeHealth(row.health) : 'unknown';
      return {
        known: true,
        connected: source != null,
        source,
        health,
        healthMessage: source === 'database' ? row?.healthMessage ?? null : null,
        refreshExpiresAt:
          source === 'database' && row?.refreshTokenExpiresAt ? iso(row.refreshTokenExpiresAt) : null,
        accessExpiresAt: access?.expiresAt ?? null,
        accessRemainingMs: access?.remainingMs ?? null,
        fulfillmentScope: resolveFulfillmentScope({
          fulfillmentScope: row?.fulfillmentScope,
          grantedScopes: row?.grantedScopes,
          connectionSource: source,
        }),
      };
    } catch (error) {
      this.logger.error(`eBay-Status: ${(error as Error).message}`);
      return {
        ...UNKNOWN_EBAY,
        accessExpiresAt: access?.expiresAt ?? null,
        accessRemainingMs: access?.remainingMs ?? null,
      };
    }
  }

  private async collectDisks(): Promise<DiskFacts[]> {
    try {
      const settings = readBackupSettings(process.env);
      const photos: DiskFacts = settings.photoBucket
        ? { id: 'photos', label: 'Fotos', kind: 's3', path: settings.photoBucket, freeBytes: null, totalBytes: null, problem: null }
        : await this.localDisk('photos', 'Fotos', settings.uploadDir);
      const backup = await this.backupDisk(settings);
      return [backup, photos];
    } catch (error) {
      this.logger.error(`Speicherplatz: ${(error as Error).message}`);
      return [
        { id: 'backup', label: 'Sicherungen', kind: 'local', path: null, freeBytes: null, totalBytes: null, problem: 'unreadable' },
        { id: 'photos', label: 'Fotos', kind: 'local', path: null, freeBytes: null, totalBytes: null, problem: 'unreadable' },
      ];
    }
  }

  private async backupDisk(settings: BackupSettings): Promise<DiskFacts> {
    if (settings.backupDir) return this.localDisk('backup', 'Sicherungen', settings.backupDir);
    if (settings.s3?.bucket) {
      return {
        id: 'backup',
        label: 'Sicherungen',
        kind: 's3',
        path: settings.s3.bucket,
        freeBytes: null,
        totalBytes: null,
        problem: null,
      };
    }
    return {
      id: 'backup',
      label: 'Sicherungen',
      kind: 'none',
      path: null,
      freeBytes: null,
      totalBytes: null,
      problem: settings.enabled ? 'missing' : null,
    };
  }

  private async localDisk(id: 'backup' | 'photos', label: string, path: string): Promise<DiskFacts> {
    const read = await readLocalDisk(path);
    return {
      id,
      label,
      kind: 'local',
      path,
      freeBytes: read.freeBytes,
      totalBytes: read.totalBytes,
      problem: read.problem,
    };
  }

  private async pingDatabase(): Promise<'ok' | 'down'> {
    try {
      await withTimeout(this.dataSource.query('SELECT 1'), CHECK_TIMEOUT_MS);
      return 'ok';
    } catch (error) {
      this.logger.error(`Datenbank: ${(error as Error).message}`);
      return 'down';
    }
  }

  private async pingRedis(): Promise<'ok' | 'down'> {
    try {
      const client = await withTimeout(this.backupQueue.client, CHECK_TIMEOUT_MS);
      const info = await withTimeout(client.info(), CHECK_TIMEOUT_MS);
      return typeof info === 'string' && info.length > 0 ? 'ok' : 'down';
    } catch (error) {
      this.logger.error(`Redis: ${(error as Error).message}`);
      return 'down';
    }
  }

  private jobEnabled(key: string, settings: BackupSettings): boolean {
    if (key === 'backup') return settings.enabled;
    if (key === 'ebay-order-sync') return readEbayOrderSyncSettings(process.env).enabled;
    if (key === 'ebay-offer-sync') return readEbayOfferSyncSettings(process.env).enabled;
    return true;
  }

  private queueFor(key: string): Queue {
    if (key === 'backup') return this.backupQueue;
    if (key === 'price-markdown') return this.markdownQueue;
    if (key === 'ebay-order-sync') return this.ebayOrderQueue;
    if (key === 'ebay-offer-sync') return this.ebayOfferQueue;
    return this.saleQueue;
  }

  private fallback(now: Date): OpsStatusView {
    try {
      return buildOpsStatus(
        {
          now,
          jobs: SCHEDULED_JOBS.map(emptyJob),
          jobsUnreadable: true,
          ebay: UNKNOWN_EBAY,
          disks: [],
          database: 'unknown',
          redis: 'unknown',
          version: null,
          commit: null,
        },
        readOpsThresholds({}),
      );
    } catch (error) {
      this.logger.error(`Betriebsstatus Ersatz: ${(error as Error).message}`);
      return {
        checkedAt: now.toISOString(),
        version: null,
        commit: null,
        jobs: [],
        ebay: {
          connected: false,
          source: null,
          health: 'unknown',
          refreshExpiresAt: null,
          refreshRemainingMs: null,
          accessExpiresAt: null,
          accessRemainingMs: null,
        },
        disks: [],
        dependencies: { database: 'unknown', redis: 'unknown' },
        warnings: [
          {
            code: 'check.failed',
            severity: 'error',
            message: 'Der Betriebsstatus konnte nicht gelesen werden.',
          },
        ],
      };
    }
  }
}

function emptyJob(def: ScheduledJobDef): JobFacts {
  return {
    key: def.key,
    label: def.label,
    enabled: true,
    intervalMs: null,
    nextRunAt: null,
    schedulerPresent: null,
    historyKnown: false,
    lastSuccessAt: null,
    lastFailureAt: null,
    lastFailureError: null,
    running: false,
  };
}

function normalizeHealth(value: string | null | undefined): 'ok' | 'error' | 'unknown' {
  if (value === 'ok' || value === 'error') return value;
  return 'unknown';
}

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function timeOf(value: Date | string | null | undefined): number | null {
  const text = iso(value);
  return text ? new Date(text).getTime() : null;
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}
