import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PRODUCT_ANALYSIS_QUEUE } from '../../infrastructure/queue/queue-names';
import { ProductAnalysisModule } from './product-analysis.module';
import { ProductAnalysisQueueService } from './product-analysis-queue.service';

@Module({
  imports: [ProductAnalysisModule, BullModule.registerQueue({ name: PRODUCT_ANALYSIS_QUEUE })],
  providers: [ProductAnalysisQueueService],
  exports: [ProductAnalysisQueueService],
})
export class ProductAnalysisQueueModule {}
