import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { BACKUP_QUEUE } from '../../infrastructure/queue/queue-names';
import { BACKUP_RUN_JOB } from './backup-scheduler.service';
import { BackupService } from './backup.service';

@Processor(BACKUP_QUEUE, { concurrency: 1 })
export class BackupProcessor extends WorkerHost {
  private readonly logger = new Logger(BackupProcessor.name);

  constructor(private readonly backups: BackupService) {
    super();
  }

  async process(job: Job<{ trigger?: string }>): Promise<void> {
    if (job.name !== BACKUP_RUN_JOB) return;
    const trigger = job.data?.trigger === 'manual' ? 'manual' : 'schedule';
    try {
      const result = await this.backups.run(trigger);
      if (result.status === 'failed') {
        this.logger.error(`Sicherung fehlgeschlagen: ${result.error ?? 'unbekannt'}`);
        return;
      }
      this.logger.log(`Sicherung ${result.status}${result.targetPath ? `: ${result.targetPath}` : ''}`);
    } catch (error) {
      this.logger.error(`Sicherung abgebrochen: ${(error as Error).message}`);
    }
  }
}
