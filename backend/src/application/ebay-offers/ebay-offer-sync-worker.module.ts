import { Module } from '@nestjs/common';
import { EbayOfferSyncModule } from './ebay-offer-sync.module';
import { EbayOfferSyncProcessor } from './ebay-offer-sync.processor';

/** Consumer. Läuft im Web-Prozess und bleibt im optionalen Worker registriert. */
@Module({
  imports: [EbayOfferSyncModule],
  providers: [EbayOfferSyncProcessor],
})
export class EbayOfferSyncWorkerModule {}
