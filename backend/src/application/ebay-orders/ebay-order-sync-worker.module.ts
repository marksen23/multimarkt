import { Module } from '@nestjs/common';
import { EbayOrderSyncModule } from './ebay-order-sync.module';
import { EbayOrderSyncProcessor } from './ebay-order-sync.processor';

/** Consumer. Läuft im Web-Prozess und bleibt im optionalen Worker registriert. */
@Module({
  imports: [EbayOrderSyncModule],
  providers: [EbayOrderSyncProcessor],
})
export class EbayOrderSyncWorkerModule {}
