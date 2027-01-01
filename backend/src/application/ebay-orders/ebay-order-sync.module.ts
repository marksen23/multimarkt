import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CanonicalListingEntity,
  DetectedEbaySaleEntity,
  ItemEntity,
  MarketplaceProjectionEntity,
  UserEntity,
} from '../../infrastructure/database/entities';
import { EBAY_ORDER_SYNC_QUEUE } from '../../infrastructure/queue/queue-names';
import { EbayFulfillmentClient } from '../../marketplaces/ebay/ebay-fulfillment.client';
import { EbaySetupModule } from '../ebay/ebay-setup.module';
import { JobRunsModule } from '../ops-status/job-runs.module';
import { SaleIngestionModule } from '../sale-conflict/sale-ingestion.module';
import { SalesModule } from '../sales/sales.module';
import { EbayOrderSyncScheduler } from './ebay-order-sync.scheduler';
import { EbayOrderSyncService } from './ebay-order-sync.service';
import { EbayShipmentService } from './ebay-shipment.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DetectedEbaySaleEntity,
      MarketplaceProjectionEntity,
      CanonicalListingEntity,
      ItemEntity,
      UserEntity,
    ]),
    BullModule.registerQueue({ name: EBAY_ORDER_SYNC_QUEUE }),
    EbaySetupModule,
    SaleIngestionModule,
    SalesModule,
    JobRunsModule,
  ],
  providers: [EbayFulfillmentClient, EbayOrderSyncService, EbayShipmentService, EbayOrderSyncScheduler],
  exports: [EbayOrderSyncService, EbayShipmentService],
})
export class EbayOrderSyncModule {}
