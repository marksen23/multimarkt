import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { EBAY_ORDER_SYNC_QUEUE } from '../../infrastructure/queue/queue-names';
import { EbayOrderSyncService } from './ebay-order-sync.service';
import { EBAY_ORDER_SYNC_JOB } from './ebay-order-sync.scheduler';

@Processor(EBAY_ORDER_SYNC_QUEUE)
export class EbayOrderSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(EbayOrderSyncProcessor.name);

  constructor(private readonly sync: EbayOrderSyncService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== EBAY_ORDER_SYNC_JOB) return;
    const result = await this.sync.run();
    this.logger.log(`eBay-Bestellabgleich: ${result.status}`);
  }
}
