import { IsIn } from 'class-validator';
import { EBAY_CARRIERS } from '../../domain/ebay/shipment';
import type { EbayCarrier } from '../../domain/ebay/shipment';

export class ReportEbayShipmentDto {
  @IsIn(EBAY_CARRIERS)
  carrier: EbayCarrier;
}
