import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { PUSH_NOTICE_QUEUE } from '../../infrastructure/queue/queue-names';

export const PUSH_NOTICE_JOB = 'tick';
const PUSH_NOTICE_SCHEDULER_ID = 'push-notice-recurring';
const INTERVAL_MS = 5 * 60 * 1000;
const REDIS_TIMEOUT_MS = 5_000;

/** Prüft alle fünf Minuten, ob etwas zu melden ist. */
@Injectable()
export class PushNoticeScheduler implements OnModuleInit {
  private readonly logger = new Logger(PushNoticeScheduler.name);

  constructor(@InjectQueue(PUSH_NOTICE_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('redis unavailable')), REDIS_TIMEOUT_MS);
    });
    try {
      const planned = this.queue.upsertJobScheduler(
        PUSH_NOTICE_SCHEDULER_ID,
        { every: INTERVAL_MS },
        { name: PUSH_NOTICE_JOB, data: {}, opts: { removeOnComplete: 20, removeOnFail: 20 } },
      );
      await Promise.race([planned, timeout]);
    } catch (error) {
      this.logger.error(`Mitteilungen nicht geplant: ${(error as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
  }
}
