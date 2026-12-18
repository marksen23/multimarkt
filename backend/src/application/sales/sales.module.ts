import { Module } from '@nestjs/common';
import { StateGuardModule } from '../state-guard/state-guard.module';
import { SaleCloseoutService } from './sale-closeout.service';
import { SaleRefundService } from './sale-refund.service';
import { SalesOverviewService } from './sales-overview.service';

@Module({
  imports: [StateGuardModule],
  providers: [SaleCloseoutService, SaleRefundService, SalesOverviewService],
  exports: [SaleCloseoutService, SaleRefundService, SalesOverviewService],
})
export class SalesModule {}
