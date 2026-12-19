import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PRODUCT_ANALYSIS_QUEUE } from '../../infrastructure/queue/queue-names';
import { ProductAnalysisJob, ProductAnalysisQueueService } from './product-analysis-queue.service';

/**
 * Letzter Versuch schreibt „fehlgeschlagen“. Frühere Versuche bleiben
 * „läuft“, damit BullMQ neu ansetzt. Der Artikel geht dabei nicht verloren.
 */
@Processor(PRODUCT_ANALYSIS_QUEUE)
export class ProductAnalysisProcessor extends WorkerHost {
  private readonly logger = new Logger(ProductAnalysisProcessor.name);

  constructor(private readonly analysisQueue: ProductAnalysisQueueService) {
    super();
  }

  async process(job: Job<ProductAnalysisJob>): Promise<void> {
    const itemId = job.data.itemId;
    try {
      await this.analysisQueue.runJob(itemId, job.data.hint);
    } catch (error) {
      const attempts = job.opts.attempts ?? 1;
      const made = job.attemptsMade ?? 0;
      const message = error instanceof Error ? error.message : 'Die Analyse ist fehlgeschlagen.';
      if (made >= attempts) {
        await this.analysisQueue.markFailed(itemId, message);
        this.logger.warn(`Analyse fehlgeschlagen für ${itemId}: ${message}`);
      } else {
        await this.analysisQueue.markRetry(itemId);
      }
      throw error;
    }
  }
}
