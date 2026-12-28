import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PUSH_NOTICE_QUEUE } from '../../infrastructure/queue/queue-names';
import { PUSH_NOTICE_JOB } from './push-notice.scheduler';
import { PushService } from './push.service';

@Processor(PUSH_NOTICE_QUEUE)
export class PushNoticeProcessor extends WorkerHost {
  private readonly logger = new Logger(PushNoticeProcessor.name);

  constructor(private readonly push: PushService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== PUSH_NOTICE_JOB) return;
    const sent = await this.push.notifyDue();
    if (sent > 0) this.logger.log(`${sent} Mitteilungen verschickt.`);
  }
}
