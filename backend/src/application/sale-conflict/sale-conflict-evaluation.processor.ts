import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { SALE_CONFLICT_EVALUATION_QUEUE } from '../../infrastructure/queue/queue-names';
import { JobRunRecorder } from '../ops-status/job-run.recorder';
import { SALE_CONFLICT_SWEEP_JOB_NAME, SaleEvaluationJobData } from './sale-conflict-scheduler.service';
import { SaleConflictSweepService } from './sale-conflict-sweep.service';
import { SaleIngestionService } from './sale-ingestion.service';

export const SALE_CONFLICT_SWEEP_JOB_KEY = 'sale-conflict-sweep';

/**
 * Läuft im selben Prozess wie der Web-Service (siehe render.yaml). Neben den
 * einzelnen `evaluate`-Jobs verarbeitet dieser Processor auch den
 * periodischen `sweep`-Job (SaleConflictSweepService) — derselbe Queue,
 * damit kein zweiter Redis-Consumer/-Processor nötig ist.
 */
@Processor(SALE_CONFLICT_EVALUATION_QUEUE)
export class SaleConflictEvaluationProcessor extends WorkerHost {
  private readonly logger = new Logger(SaleConflictEvaluationProcessor.name);

  constructor(
    private readonly saleIngestion: SaleIngestionService,
    private readonly sweep: SaleConflictSweepService,
    private readonly runs: JobRunRecorder,
  ) {
    super();
  }

  async process(job: Job<SaleEvaluationJobData>): Promise<void> {
    if (job.name === SALE_CONFLICT_SWEEP_JOB_NAME) {
      const startedAt = new Date();
      try {
        await this.sweep.sweep();
        await this.runs.record({
          jobKey: SALE_CONFLICT_SWEEP_JOB_KEY,
          status: 'succeeded',
          startedAt,
          finishedAt: new Date(),
          error: null,
        });
      } catch (error) {
        await this.runs.record({
          jobKey: SALE_CONFLICT_SWEEP_JOB_KEY,
          status: 'failed',
          startedAt,
          finishedAt: new Date(),
          error: error instanceof Error ? error.message : 'unbekannt',
        });
        throw error;
      }
      return;
    }

    const { ownerType, ownerId } = job.data;
    const outcome =
      ownerType === 'item'
        ? await this.saleIngestion.evaluateItemSaleOutcome(ownerId)
        : await this.saleIngestion.evaluateBundleSaleOutcome(ownerId);
    this.logger.log(`Evaluated sale outcome for ${ownerType} ${ownerId}: ${outcome}`);
  }
}
