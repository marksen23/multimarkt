import { Module } from '@nestjs/common';
import { CanonicalListingModule } from '../listing/canonical-listing.module';
import { ReviewQueueService } from './review-queue.service';
import { WorklistService } from './worklist.service';

@Module({
  imports: [CanonicalListingModule],
  providers: [WorklistService, ReviewQueueService],
  exports: [WorklistService, ReviewQueueService],
})
export class WorklistModule {}
