import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BackupRunEntity } from '../../infrastructure/database/entities/backup-run.entity';
import { BACKUP_QUEUE } from '../../infrastructure/queue/queue-names';
import { BackupSchedulerService } from './backup-scheduler.service';
import { BackupService } from './backup.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([BackupRunEntity]),
    BullModule.registerQueue({
      name: BACKUP_QUEUE,
      defaultJobOptions: { attempts: 1, removeOnComplete: 20, removeOnFail: 50 },
    }),
  ],
  providers: [BackupService, BackupSchedulerService],
  exports: [BackupService],
})
export class BackupModule {}
