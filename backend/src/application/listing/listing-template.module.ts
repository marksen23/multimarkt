import { Module } from '@nestjs/common';
import { ListingTemplateService } from './listing-template.service';

@Module({
  providers: [ListingTemplateService],
  exports: [ListingTemplateService],
})
export class ListingTemplateModule {}
