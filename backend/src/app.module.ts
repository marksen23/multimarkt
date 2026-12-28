import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './infrastructure/database/database.module';
import { QueueModule } from './infrastructure/queue/bullmq.module';
import { StateGuardModule } from './application/state-guard/state-guard.module';
import { ProductAnalysisModule } from './application/product-analysis/product-analysis.module';
import { CapabilityCheckModule } from './application/capability-check/capability-check.module';
import { DispositionEngineModule } from './application/disposition/disposition-engine.module';
import { SaleIngestionModule } from './application/sale-conflict/sale-ingestion.module';
import { SaleConflictWorkerModule } from './application/sale-conflict/sale-conflict-worker.module';
import { MarkdownWorkerModule } from './application/markdown/markdown-worker.module';
import { BackupWorkerModule } from './application/backup/backup-worker.module';
import { EbayOrderSyncWorkerModule } from './application/ebay-orders/ebay-order-sync-worker.module';
import { EbayOfferSyncWorkerModule } from './application/ebay-offers/ebay-offer-sync-worker.module';
import { AnkaufWatchWorkerModule } from './application/ankauf/ankauf-watch-worker.module';
import { PushWorkerModule } from './application/push/push-worker.module';
import { PhotoEnhancementWorkerModule } from './application/photo-enhancement/photo-enhancement-worker.module';
import { ProductAnalysisWorkerModule } from './application/product-analysis/product-analysis-worker.module';
import { ApiModule } from './api/api.module';
import { HealthModule } from './health/health.module';

/**
 * Free-Tier-Anpassung (render.yaml, September 2026): Render Background
 * Worker unterstützen KEINEN kostenlosen Plan (nur Web Services, Postgres,
 * Key Value — siehe render.com/docs/free). `SaleConflictWorkerModule`
 * (BullMQ-Consumer) läuft deshalb hier im selben Prozess wie die HTTP-API,
 * statt in einem separaten `worker.ts`-Prozess. `worker.ts`/`worker.module.ts`
 * bleiben im Repo nutzbar, falls später auf einen bezahlten Plan mit
 * getrenntem Worker umgestellt wird.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),
    DatabaseModule,
    QueueModule,
    HealthModule,
    StateGuardModule,
    ProductAnalysisModule,
    CapabilityCheckModule,
    DispositionEngineModule,
    SaleIngestionModule,
    SaleConflictWorkerModule,
    MarkdownWorkerModule,
    PhotoEnhancementWorkerModule,
    ProductAnalysisWorkerModule,
    BackupWorkerModule,
    EbayOrderSyncWorkerModule,
    EbayOfferSyncWorkerModule,
    PushWorkerModule,
    AnkaufWatchWorkerModule,
    ApiModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
