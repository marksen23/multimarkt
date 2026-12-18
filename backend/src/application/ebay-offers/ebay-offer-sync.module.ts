import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { EBAY_OFFER_SYNC_QUEUE } from '../../infrastructure/queue/queue-names';
import { EbayInventoryOfferClient } from '../../marketplaces/ebay/ebay-inventory-offer.client';
import { EbaySetupModule } from '../ebay/ebay-setup.module';
import { JobRunsModule } from '../ops-status/job-runs.module';
import { StateGuardModule } from '../state-guard/state-guard.module';
import { EbayOfferSyncScheduler } from './ebay-offer-sync.scheduler';
import { EbayOfferSyncService } from './ebay-offer-sync.service';

@Module({
  imports: [
    BullModule.registerQueue({ name: EBAY_OFFER_SYNC_QUEUE }),
    EbaySetupModule,
    JobRunsModule,
    StateGuardModule,
  ],
  providers: [EbayInventoryOfferClient, EbayOfferSyncService, EbayOfferSyncScheduler],
  exports: [EbayOfferSyncService],
})
export class EbayOfferSyncModule {}
