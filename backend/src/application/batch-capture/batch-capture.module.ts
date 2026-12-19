import { Module } from '@nestjs/common';
import { PhotoEnhancementModule } from '../photo-enhancement/photo-enhancement.module';
import { ProductAnalysisQueueModule } from '../product-analysis/product-analysis-queue.module';
import { StateGuardModule } from '../state-guard/state-guard.module';
import { StorageModule } from '../../infrastructure/storage/storage.module';
import { BatchCaptureService } from './batch-capture.service';

@Module({
  imports: [StateGuardModule, PhotoEnhancementModule, ProductAnalysisQueueModule, StorageModule],
  providers: [BatchCaptureService],
  exports: [BatchCaptureService],
})
export class BatchCaptureModule {}
