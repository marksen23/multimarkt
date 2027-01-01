import { Module } from '@nestjs/common';
import { CanonicalListingModule } from '../listing/canonical-listing.module';
import { OpsStatusModule } from '../ops-status/ops-status.module';
import { SalesModule } from '../sales/sales.module';
import { WorklistModule } from '../worklist/worklist.module';
import { ReadAccessService } from './read-access.service';

@Module({
  imports: [CanonicalListingModule, OpsStatusModule, SalesModule, WorklistModule],
  providers: [ReadAccessService],
  exports: [ReadAccessService],
})
export class ReadAccessModule {}
