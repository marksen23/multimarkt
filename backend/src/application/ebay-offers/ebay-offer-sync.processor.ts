import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { EBAY_OFFER_SYNC_QUEUE } from '../../infrastructure/queue/queue-names';
import { EbayOfferSyncService } from './ebay-offer-sync.service';
import { EBAY_OFFER_SYNC_JOB } from './ebay-offer-sync.scheduler';

@Processor(EBAY_OFFER_SYNC_QUEUE)
export class EbayOfferSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(EbayOfferSyncProcessor.name);

  constructor(private readonly sync: EbayOfferSyncService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== EBAY_OFFER_SYNC_JOB) return;
    const result = await this.sync.run();
    this.logger.log(`eBay-Angebotsabgleich: ${result.status} (${result.message})`);
  }
}
