import { ConfigService } from '@nestjs/config';
import type { WatchCriteria, WatchOffer, WatchSearchProvider } from '../../domain/ankauf/watch';
import { EbayBrowseClient, parseMoney, round2, shippingEur, type EbayItemSummary } from '../pricing/ebay-browse-client';

/** „Für Ersatzteile oder defekt“ */
const DEFECT_CONDITION_ID = '7000';
/** Höchstwert der Browse API je Abfrage. */
const PAGE_SIZE = '200';

/**
 * Sofort-Kaufen-Angebote aus Deutschland, neueste zuerst. Auktionen liefert
 * eBay ohne eigenen Filter nicht mit; ihr Gebot sagt auch nichts über den Endpreis.
 */
export class EbayWatchSearchProvider implements WatchSearchProvider {
  private readonly client: EbayBrowseClient;

  constructor(config: ConfigService) {
    this.client = new EbayBrowseClient(config);
  }

  available(): boolean {
    return this.client.hasKeys();
  }

  async findOffers(criteria: WatchCriteria): Promise<WatchOffer[]> {
    const items = await this.client.search(
      new URLSearchParams({
        q: criteria.keywords,
        limit: PAGE_SIZE,
        sort: 'newlyListed',
        filter: `price:[${criteria.minPriceEur ?? ''}..${criteria.maxPriceEur}],priceCurrency:EUR,itemLocationCountry:DE`,
      }),
    );
    const offers = items.map(toOffer).filter((offer): offer is WatchOffer => offer !== null);
    // Der Preisfilter kennt den Versand nicht, deshalb zählt hier der Gesamtpreis.
    const inBudget = offers.filter((offer) => offer.priceEur <= criteria.maxPriceEur);
    return [...new Map(inBudget.map((offer) => [offer.listingId, offer])).values()];
  }
}

function toOffer(item: EbayItemSummary): WatchOffer | null {
  const title = item.title?.trim();
  const amount = parseMoney(item.price?.value);
  const currency = item.price?.currency ?? 'EUR';
  if (!item.itemId || !title || amount === null || currency !== 'EUR' || item.conditionId === DEFECT_CONDITION_ID) {
    return null;
  }
  const shipping = shippingEur(item);
  return {
    listingId: item.itemId,
    title,
    priceEur: round2(amount + (shipping ?? 0)),
    shippingKnown: shipping !== null,
    url: item.itemWebUrl ?? null,
    condition: item.condition?.trim() || null,
  };
}
