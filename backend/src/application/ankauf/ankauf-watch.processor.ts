import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ANKAUF_WATCH_QUEUE } from '../../infrastructure/queue/queue-names';
import { ANKAUF_WATCH_JOB } from './ankauf-watch.scheduler';
import { AnkaufWatchService } from './ankauf-watch.service';

@Processor(ANKAUF_WATCH_QUEUE)
export class AnkaufWatchProcessor extends WorkerHost {
  constructor(private readonly watches: AnkaufWatchService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === ANKAUF_WATCH_JOB) await this.watches.checkAll();
  }
}
