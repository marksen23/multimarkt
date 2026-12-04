import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { DataSource, Repository } from 'typeorm';
import {
  BackupRunEntity,
  BackupRunStatus,
  BackupRunTrigger,
} from '../../infrastructure/database/entities/backup-run.entity';
import { BACKUP_QUEUE } from '../../infrastructure/queue/queue-names';
import { redactSecrets } from './backup-redact';
import { executeBackup } from './backup-runner';
import { readBackupSettings, secretsFrom, targetLabel, type BackupSettings } from './backup-settings';
import { BACKUP_RUN_JOB } from './backup-scheduler.service';

const BACKUP_LOCK_A = 8412;
const BACKUP_LOCK_B = 2026;

export interface BackupRunView {
  id: string;
  status: BackupRunStatus;
  trigger: BackupRunTrigger;
  startedAt: string;
  finishedAt: string | null;
  sizeBytes: number | null;
  target: string;
  targetPath: string | null;
  error: string | null;
}

export interface BackupStatusView {
  enabled: boolean;
  cron: string;
  timezone: string;
  target: string;
  latest: BackupRunView | null;
  readError: string | null;
}

/**
 * Plant nichts selbst. Der Scheduler und der Knopf rufen hier an.
 * Ein Fehler wird gespeichert und geloggt. Er verlässt diese Klasse
 * nicht als Wurf, außer der Knopf bekommt Redis nicht zu fassen.
 */
@Injectable()
export class BackupService {
  private readonly logger = new Logger(BackupService.name);

  constructor(
    @InjectRepository(BackupRunEntity) private readonly runs: Repository<BackupRunEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectQueue(BACKUP_QUEUE) private readonly queue: Queue,
  ) {}

  async status(): Promise<BackupStatusView> {
    const settings = readBackupSettings(process.env);
    try {
      return {
        enabled: settings.enabled,
        cron: settings.cron,
        timezone: settings.timezone,
        target: targetLabel(settings),
        latest: await this.latest(),
        readError: null,
      };
    } catch (error) {
      this.logger.error(`Sicherungsstatus nicht lesbar: ${(error as Error).message}`);
      return {
        enabled: settings.enabled,
        cron: settings.cron,
        timezone: settings.timezone,
        target: targetLabel(settings),
        latest: null,
        readError: 'Die letzte Sicherung konnte nicht gelesen werden.',
      };
    }
  }

  async enqueueManual(): Promise<{ message: string }> {
    try {
      await this.queue.add(
        BACKUP_RUN_JOB,
        { trigger: 'manual' },
        { attempts: 1, removeOnComplete: 20, removeOnFail: 50 },
      );
    } catch (error) {
      this.logger.error(`Sicherung nicht gestartet: ${(error as Error).message}`);
      throw new ServiceUnavailableException('Die Sicherung konnte nicht gestartet werden.');
    }
    return { message: 'Die Sicherung wurde gestartet.' };
  }

  async run(trigger: BackupRunTrigger): Promise<BackupRunView> {
    const settings = readBackupSettings(process.env);
    const runner = this.dataSource.createQueryRunner();
    let locked = false;
    try {
      await runner.connect();
      const rows: Array<{ locked?: boolean | string }> = await runner.query(
        'SELECT pg_try_advisory_lock($1, $2) AS locked',
        [BACKUP_LOCK_A, BACKUP_LOCK_B],
      );
      locked = rows[0]?.locked === true || rows[0]?.locked === 't';
      if (!locked) {
        const current = await this.latest().catch((error: Error) => {
          this.logger.error(`Laufende Sicherung nicht lesbar: ${error.message}`);
          return null;
        });
        if (current) return current;
        return this.synthetic(settings, 'running', trigger, null);
      }

      await this.runs.update(
        { status: 'running' },
        {
          status: 'failed',
          finishedAt: new Date(),
          error: 'Die Sicherung wurde unterbrochen.',
        },
      );

      const row = await this.runs.save(
        this.runs.create({
          status: 'running',
          trigger,
          target: targetLabel(settings),
          startedAt: new Date(),
          finishedAt: null,
          sizeBytes: null,
          targetPath: null,
          error: null,
        }),
      );

      try {
        const result = await executeBackup(settings);
        for (const warning of result.warnings) this.logger.warn(warning);
        row.status = 'succeeded';
        row.finishedAt = new Date();
        row.sizeBytes = result.sizeBytes;
        row.target = result.targetLabel;
        row.targetPath = result.targetPath;
        row.error = null;
        await this.runs.save(row);
        return toView(row);
      } catch (error) {
        return await this.markFailed(row, settings, error);
      }
    } catch (error) {
      const message = this.safeMessage(settings, error);
      this.logger.error(`Sicherung fehlgeschlagen: ${message}`);
      try {
        const failed = await this.runs.save(
          this.runs.create({
            status: 'failed',
            trigger,
            target: targetLabel(settings),
            startedAt: new Date(),
            finishedAt: new Date(),
            sizeBytes: null,
            targetPath: null,
            error: message,
          }),
        );
        return toView(failed);
      } catch (saveError) {
        this.logger.error(
          `Sicherungsstatus konnte nicht gespeichert werden: ${(saveError as Error).message}`,
        );
        return this.synthetic(settings, 'failed', trigger, message);
      }
    } finally {
      if (locked) {
        try {
          await runner.query('SELECT pg_advisory_unlock($1, $2)', [BACKUP_LOCK_A, BACKUP_LOCK_B]);
        } catch (error) {
          this.logger.error(`Sicherungssperre blieb hängen: ${(error as Error).message}`);
        }
      }
      try {
        await runner.release();
      } catch (error) {
        this.logger.error(
          `Datenbankverbindung für die Sicherung blieb offen: ${(error as Error).message}`,
        );
      }
    }
  }

  private async markFailed(
    row: BackupRunEntity,
    settings: BackupSettings,
    error: unknown,
  ): Promise<BackupRunView> {
    const message = this.safeMessage(settings, error);
    this.logger.error(`Sicherung fehlgeschlagen: ${message}`);
    row.status = 'failed';
    row.finishedAt = new Date();
    row.error = message;
    try {
      await this.runs.save(row);
    } catch (saveError) {
      this.logger.error(
        `Sicherungsstatus konnte nicht gespeichert werden: ${(saveError as Error).message}`,
      );
    }
    return toView(row);
  }

  private async latest(): Promise<BackupRunView | null> {
    const rows = await this.runs.find({ order: { startedAt: 'DESC' }, take: 1 });
    const row = rows[0];
    if (!row) return null;
    const started = row.startedAt instanceof Date ? row.startedAt.getTime() : new Date(row.startedAt).getTime();
    const stale = row.status === 'running' && Date.now() - started > 3 * 60 * 60 * 1000;
    if (stale) {
      row.status = 'failed';
      row.finishedAt = new Date();
      row.error = 'Die Sicherung wurde unterbrochen.';
      try {
        await this.runs.save(row);
      } catch (error) {
        this.logger.error(`Unterbrochene Sicherung nicht gespeichert: ${(error as Error).message}`);
      }
    }
    return toView(row);
  }

  private safeMessage(settings: BackupSettings, error: unknown): string {
    const message = error instanceof Error ? error.message : 'Unbekannter Fehler';
    return redactSecrets(message, secretsFrom(settings));
  }

  private synthetic(
    settings: BackupSettings,
    status: BackupRunStatus,
    trigger: BackupRunTrigger,
    error: string | null,
  ): BackupRunView {
    const now = new Date().toISOString();
    return {
      id: '',
      status,
      trigger,
      startedAt: now,
      finishedAt: status === 'running' ? null : now,
      sizeBytes: null,
      target: targetLabel(settings),
      targetPath: null,
      error,
    };
  }
}

function toView(row: BackupRunEntity): BackupRunView {
  return {
    id: row.id,
    status: row.status,
    trigger: row.trigger,
    startedAt: asIso(row.startedAt) ?? new Date(0).toISOString(),
    finishedAt: asIso(row.finishedAt),
    sizeBytes: asNumber(row.sizeBytes),
    target: row.target,
    targetPath: row.targetPath,
    error: row.error,
  };
}

function asNumber(value: number | string | null | undefined): number | null {
  if (value == null) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function asIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
