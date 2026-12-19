import { Module } from '@nestjs/common';
import { ProductAnalysisProcessor } from './product-analysis.processor';
import { ProductAnalysisQueueModule } from './product-analysis-queue.module';

/** Consumer im Web-Prozess, analog zur Foto-Verbesserung. */
@Module({
  imports: [ProductAnalysisQueueModule],
  providers: [ProductAnalysisProcessor],
})
export class ProductAnalysisWorkerModule {}
