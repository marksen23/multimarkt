import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './infrastructure/database/database.module';
import { QueueModule } from './infrastructure/queue/bullmq.module';
import { SaleConflictWorkerModule } from './application/sale-conflict/sale-conflict-worker.module';
import { MarkdownWorkerModule } from './application/markdown/markdown-worker.module';
import { PhotoEnhancementWorkerModule } from './application/photo-enhancement/photo-enhancement-worker.module';
import { ProductAnalysisWorkerModule } from './application/product-analysis/product-analysis-worker.module';
import { BackupWorkerModule } from './application/backup/backup-worker.module';
import { EbayOrderSyncWorkerModule } from './application/ebay-orders/ebay-order-sync-worker.module';
import { EbayOfferSyncWorkerModule } from './application/ebay-offers/ebay-offer-sync-worker.module';
import { AnkaufWatchWorkerModule } from './application/ankauf/ankauf-watch-worker.module';
import { PushWorkerModule } from './application/push/push-worker.module';

/**
 * Root-Modul für den Render "Background Worker" Service (BullMQ-Consumer).
 * Bewusst getrennt von AppModule: enthält keine Controller/HTTP-Schicht,
 * dafür alle BullMQ-Processor-Module (aktuell: Sale-Conflict-Auswertung,
 * Schritt 4/5). Künftige Worker (Publishing-Retries, S3-Garbage-Collection)
 * werden hier ergänzt.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env'] }),
    DatabaseModule,
    QueueModule,
    SaleConflictWorkerModule,
    MarkdownWorkerModule,
    PhotoEnhancementWorkerModule,
    ProductAnalysisWorkerModule,
    BackupWorkerModule,
    EbayOrderSyncWorkerModule,
    EbayOfferSyncWorkerModule,
    PushWorkerModule,
    AnkaufWatchWorkerModule,
  ],
})
export class WorkerModule {}
