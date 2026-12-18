import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BackupRunEntity } from '../../infrastructure/database/entities/backup-run.entity';
import { EbayConnectionEntity } from '../../infrastructure/database/entities/ebay-connection.entity';
import { JobRunEntity } from '../../infrastructure/database/entities/job-run.entity';
import { BACKUP_QUEUE, EBAY_OFFER_SYNC_QUEUE, EBAY_ORDER_SYNC_QUEUE, PRICE_MARKDOWN_QUEUE, SALE_CONFLICT_EVALUATION_QUEUE } from '../../infrastructure/queue/queue-names';
import { OpsStatusService } from './ops-status.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([JobRunEntity, BackupRunEntity, EbayConnectionEntity]),
    BullModule.registerQueue({ name: BACKUP_QUEUE }),
    BullModule.registerQueue({ name: PRICE_MARKDOWN_QUEUE }),
    BullModule.registerQueue({ name: SALE_CONFLICT_EVALUATION_QUEUE }),
    BullModule.registerQueue({ name: EBAY_ORDER_SYNC_QUEUE }),
    BullModule.registerQueue({ name: EBAY_OFFER_SYNC_QUEUE }),
  ],
  providers: [OpsStatusService],
  exports: [OpsStatusService],
})
export class OpsStatusModule {}
