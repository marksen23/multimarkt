import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AnkaufWatchOfferEntity,
  DetectedEbaySaleEntity,
  PushNoticeEntity,
  PushSubscriptionEntity,
} from '../../infrastructure/database/entities';
import { PUSH_NOTICE_QUEUE } from '../../infrastructure/queue/queue-names';
import { OpsStatusModule } from '../ops-status/ops-status.module';
import { PushNoticeScheduler } from './push-notice.scheduler';
import { PushSender } from './push-sender';
import { PushService } from './push.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PushSubscriptionEntity, PushNoticeEntity, DetectedEbaySaleEntity, AnkaufWatchOfferEntity]),
    BullModule.registerQueue({ name: PUSH_NOTICE_QUEUE }),
    OpsStatusModule,
  ],
  providers: [PushSender, PushService, PushNoticeScheduler],
  exports: [PushService],
})
export class PushModule {}
