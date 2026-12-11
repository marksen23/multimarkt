import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { BACKUP_QUEUE } from '../../infrastructure/queue/queue-names';
import { readBackupSettings } from './backup-settings';

export const BACKUP_RUN_JOB = 'run';
export const BACKUP_SCHEDULER_ID = 'nightly-backup';

/**
 * Nächtlicher Takt, derselbe Weg wie die Preissenkung: ein BullMQ-Scheduler,
 * den ein Neustart nur aktualisiert. Redis darf den Start nicht blockieren.
 */
@Injectable()
export class BackupSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(BackupSchedulerService.name);

  constructor(@InjectQueue(BACKUP_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    await this.register(process.env);
  }

  async register(env: NodeJS.ProcessEnv): Promise<void> {
    const settings = readBackupSettings(env);
    if (settings.cronReplaced) {
      this.logger.error(`BACKUP_CRON ist ungültig. Es gilt ${settings.cron}.`);
    }
    if (settings.timezoneReplaced) {
      this.logger.error(`BACKUP_TIMEZONE ist ungültig. Es gilt ${settings.timezone}.`);
    }

    const withTimeout = <T>(work: Promise<T>, ms: number): Promise<T> => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('redis unavailable')), ms);
      });
      return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
    };

    try {
      if (!settings.enabled) {
        await withTimeout(this.queue.removeJobScheduler(BACKUP_SCHEDULER_ID), 5_000);
        this.logger.log('Automatische Sicherung ist aus.');
        return;
      }
      await withTimeout(
        this.queue.upsertJobScheduler(
          BACKUP_SCHEDULER_ID,
          { pattern: settings.cron, tz: settings.timezone },
          {
            name: BACKUP_RUN_JOB,
            data: { trigger: 'schedule' },
            opts: { attempts: 1, removeOnComplete: 20, removeOnFail: 50 },
          },
        ),
        5_000,
      );
    } catch (error) {
      this.logger.error(`Sicherung nicht geplant: ${(error as Error).message}`);
    }
  }
}
