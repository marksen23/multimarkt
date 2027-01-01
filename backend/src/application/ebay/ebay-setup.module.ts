import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EbayConnectionEntity, EbayOauthStateEntity } from '../../infrastructure/database/entities';
import { EbaySetupClient } from '../../marketplaces/ebay/ebay-setup.client';
import { EbayMessageClient } from '../../marketplaces/ebay/ebay-message.client';
import { EbayQuestionService } from './ebay-question.service';
import { EbaySetupService } from './ebay-setup.service';
import { EbaySetupStore, TypeOrmEbaySetupStore } from './ebay-setup.store';

@Module({
  imports: [TypeOrmModule.forFeature([EbayConnectionEntity, EbayOauthStateEntity])],
  providers: [
    EbaySetupClient,
    EbayMessageClient,
    TypeOrmEbaySetupStore,
    { provide: EbaySetupStore, useExisting: TypeOrmEbaySetupStore },
    EbaySetupService,
    EbayQuestionService,
  ],
  exports: [EbaySetupService, EbayQuestionService],
})
export class EbaySetupModule {}
