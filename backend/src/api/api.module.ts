import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CanonicalListingEntity,
  ItemAttributeEntity,
  ItemEntity,
  MarketplaceProjectionEntity,
  SaleEventEntity,
} from '../infrastructure/database/entities';
import { AnkaufModule } from '../application/ankauf/ankauf.module';
import { BundleAssignmentModule } from '../application/bundle/bundle-assignment.module';
import { CanonicalListingModule } from '../application/listing/canonical-listing.module';
import { NegotiationModule } from '../application/negotiation/negotiation.module';
import { CapabilityCheckModule } from '../application/capability-check/capability-check.module';
import { ConflictResolutionModule } from '../application/conflict-resolution/conflict-resolution.module';
import { AccountDeletionModule } from '../application/deletion/account-deletion.module';
import { DispositionEngineModule } from '../application/disposition/disposition-engine.module';
import { ImageOptimizationModule } from '../application/image-optimization/image-optimization.module';
import { MarketplacePublishingModule } from '../application/listing/marketplace-publishing.module';
import { PhotoEnhancementModule } from '../application/photo-enhancement/photo-enhancement.module';
import { PhotoQualityModule } from '../application/photo-quality/photo-quality.module';
import { PriceTriangulationModule } from '../application/pricing/price-triangulation.module';
import { ProductAnalysisModule } from '../application/product-analysis/product-analysis.module';
import { TitleGenerationModule } from '../application/title-generation/title-generation.module';
import { StorageModule } from '../infrastructure/storage/storage.module';
import { SaleIngestionModule } from '../application/sale-conflict/sale-ingestion.module';
import { BackupExportModule } from '../application/export/backup-export.module';
import { SalesModule } from '../application/sales/sales.module';
import { StateGuardModule } from '../application/state-guard/state-guard.module';
import { WorklistModule } from '../application/worklist/worklist.module';
import { BatchCaptureModule } from '../application/batch-capture/batch-capture.module';
import { ProductAnalysisQueueModule } from '../application/product-analysis/product-analysis-queue.module';
import { ListingTemplateModule } from '../application/listing/listing-template.module';
import { ListingTemplatesController } from './controllers/listing-templates.controller';
import { MarkdownModule } from '../application/markdown/markdown.module';
import { EbaySetupModule } from '../application/ebay/ebay-setup.module';
import { EbayOrderSyncModule } from '../application/ebay-orders/ebay-order-sync.module';
import { EbayOfferSyncModule } from '../application/ebay-offers/ebay-offer-sync.module';
import { BackupModule } from '../application/backup/backup.module';
import { OpsStatusModule } from '../application/ops-status/ops-status.module';
import { PushModule } from '../application/push/push.module';
import { AccountController } from './controllers/account.controller';
import { ExportController } from './controllers/export.controller';
import { AnkaufController } from './controllers/ankauf.controller';
import { BundlesController } from './controllers/bundles.controller';
import { FollowUpsController } from './controllers/follow-ups.controller';
import { MarkdownController } from './controllers/markdown.controller';
import { ItemsController } from './controllers/items.controller';
import { ListingsController } from './controllers/listings.controller';
import { SaleEventsController } from './controllers/sale-events.controller';
import { ExpensesController } from './controllers/expenses.controller';
import { ReceiptsController } from './controllers/receipts.controller';
import { SalesController } from './controllers/sales.controller';
import { StorageController } from './controllers/storage.controller';
import { EbaySetupController } from './controllers/ebay-setup.controller';
import { EbayOrdersController } from './controllers/ebay-orders.controller';
import { EbayOffersController } from './controllers/ebay-offers.controller';
import { SystemController } from './controllers/system.controller';
import { PushController } from './controllers/push.controller';
import { WorklistController } from './controllers/worklist.controller';
import { McpController } from './controllers/mcp.controller';
import { ReadAccessModule } from '../application/read-access/read-access.module';
import { WebhooksModule } from './webhooks/webhooks.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ItemEntity,
      ItemAttributeEntity,
      CanonicalListingEntity,
      MarketplaceProjectionEntity,
      SaleEventEntity,
    ]),
    StateGuardModule,
    ProductAnalysisModule,
    CapabilityCheckModule,
    DispositionEngineModule,
    PriceTriangulationModule,
    ImageOptimizationModule,
    PhotoQualityModule,
    PhotoEnhancementModule,
    TitleGenerationModule,
    AnkaufModule,
    BundleAssignmentModule,
    CanonicalListingModule,
    MarketplacePublishingModule,
    ConflictResolutionModule,
    SaleIngestionModule,
    SalesModule,
    BackupExportModule,
    NegotiationModule,
    AccountDeletionModule,
    WebhooksModule,
    StorageModule,
    WorklistModule,
    BatchCaptureModule,
    ListingTemplateModule,
    ProductAnalysisQueueModule,
    MarkdownModule,
    EbaySetupModule,
    EbayOrderSyncModule,
    EbayOfferSyncModule,
    BackupModule,
    OpsStatusModule,
    PushModule,
    ReadAccessModule,
  ],
  controllers: [
    ItemsController,
    FollowUpsController,
    MarkdownController,
    ListingsController,
    BundlesController,
    SaleEventsController,
    SalesController,
    ExpensesController,
    ReceiptsController,
    ExportController,
    StorageController,
    AccountController,
    AnkaufController,
    WorklistController,
    ListingTemplatesController,
    SystemController,
    EbaySetupController,
    EbayOrdersController,
    EbayOffersController,
    PushController,
    McpController,
  ],
})
export class ApiModule {}
