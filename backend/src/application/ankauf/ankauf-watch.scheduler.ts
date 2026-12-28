import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { ANKAUF_WATCH_INTERVAL_MS } from '../../domain/ankauf/watch';
import { ANKAUF_WATCH_QUEUE } from '../../infrastructure/queue/queue-names';

export const ANKAUF_WATCH_JOB = 'tick';
const ANKAUF_WATCH_SCHEDULER_ID = 'ankauf-watch-recurring';
const REDIS_TIMEOUT_MS = 5_000;

/** Lässt die Suchaufträge alle 30 Minuten laufen. */
@Injectable()
export class AnkaufWatchScheduler implements OnModuleInit {
  private readonly logger = new Logger(AnkaufWatchScheduler.name);

  constructor(@InjectQueue(ANKAUF_WATCH_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('redis unavailable')), REDIS_TIMEOUT_MS);
    });
    try {
      const planned = this.queue.upsertJobScheduler(
        ANKAUF_WATCH_SCHEDULER_ID,
        { every: ANKAUF_WATCH_INTERVAL_MS },
        { name: ANKAUF_WATCH_JOB, data: {}, opts: { removeOnComplete: 20, removeOnFail: 20 } },
      );
      await Promise.race([planned, timeout]);
    } catch (error) {
      this.logger.error(`Suchaufträge nicht geplant: ${(error as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
  }
}
