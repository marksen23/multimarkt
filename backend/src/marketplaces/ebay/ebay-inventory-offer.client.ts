import { Injectable } from '@nestjs/common';
import type { OfferRead } from '../../domain/ebay/offer-sync';
import type { EbaySellEnv } from '../../domain/listing/ebay-sell-readiness';
import { EbaySellClient } from './ebay-sell.client';

/**
 * getOffer / getOffers. Nest baut die Klasse ohne Argumente;
 * fetch wird nicht injiziert (siehe EbayFulfillmentClient).
 * Der Sell-Client holt das Zugangstoken mit sell.inventory.
 */
@Injectable()
export class EbayInventoryOfferClient {
  private fetchImpl: typeof fetch = fetch;

  bindFetch(fetchImpl: typeof fetch): void {
    this.fetchImpl = fetchImpl;
  }

  readOffer(env: EbaySellEnv, input: { offerId: string | null; sku: string | null }): Promise<OfferRead> {
    return new EbaySellClient(env, this.fetchImpl).readOffer(input);
  }
}
