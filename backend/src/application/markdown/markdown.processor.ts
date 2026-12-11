import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PRICE_MARKDOWN_QUEUE } from '../../infrastructure/queue/queue-names';
import { JobRunRecorder } from '../ops-status/job-run.recorder';
import { PRICE_MARKDOWN_TICK_JOB } from './markdown-scheduler.service';
import { MarkdownService } from './markdown.service';

export const PRICE_MARKDOWN_JOB_KEY = 'price-markdown';

@Processor(PRICE_MARKDOWN_QUEUE)
export class MarkdownProcessor extends WorkerHost {
  private readonly logger = new Logger(MarkdownProcessor.name);

  constructor(
    private readonly markdown: MarkdownService,
    private readonly runs: JobRunRecorder,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== PRICE_MARKDOWN_TICK_JOB) return;
    const startedAt = new Date();
    try {
      await this.markdown.runDue(startedAt);
      await this.runs.record({
        jobKey: PRICE_MARKDOWN_JOB_KEY,
        status: 'succeeded',
        startedAt,
        finishedAt: new Date(),
        error: null,
      });
      this.logger.log('Preissenkung geprüft');
    } catch (error) {
      await this.runs.record({
        jobKey: PRICE_MARKDOWN_JOB_KEY,
        status: 'failed',
        startedAt,
        finishedAt: new Date(),
        error: error instanceof Error ? error.message : 'unbekannt',
      });
      throw error;
    }
  }
}
