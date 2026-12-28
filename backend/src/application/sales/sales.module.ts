import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExpenseEntity } from '../../infrastructure/database/entities';
import { StateGuardModule } from '../state-guard/state-guard.module';
import { ExpenseService } from './expense.service';
import { HandoverService } from './handover.service';
import { ReceiptService } from './receipt.service';
import { SaleCloseoutService } from './sale-closeout.service';
import { SaleRefundService } from './sale-refund.service';
import { SalesOverviewService } from './sales-overview.service';

@Module({
  imports: [StateGuardModule, TypeOrmModule.forFeature([ExpenseEntity])],
  providers: [SaleCloseoutService, SaleRefundService, SalesOverviewService, HandoverService, ExpenseService, ReceiptService],
  exports: [SaleCloseoutService, SaleRefundService, SalesOverviewService, HandoverService, ExpenseService, ReceiptService],
})
export class SalesModule {}
