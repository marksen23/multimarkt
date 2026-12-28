import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { selectComparableListings } from '../../domain/pricing/comparable-listings';
import {
  ComparableListing,
  MarketDistributionProvider,
  MarketDistributionQuery,
  MarketDistributionResult,
} from '../../domain/pricing/market-distribution-provider.interface';
import { EBAY_UNAVAILABLE_MESSAGE, MarketSearchError } from '../../domain/pricing/market-search-error';
import {
  EBAY_MARKETPLACE_ID as MARKETPLACE_ID,
  EbayBrowseClient,
  parseMoney,
  round2,
  shippingEur,
  type EbayItemSummary,
} from './ebay-browse-client';

// 3000 Used, 4000 Very Good, 5000 Good, 6000 Acceptable.
// 2000/2500 sind generalüberholt, nicht „Gut“ / „Sehr gut“.
const USED_CONDITION_FILTER = 'conditionIds:{3000|4000|5000|6000}';

interface SearchAttempt {
  conditionFilter: string | null;
  country: boolean;
}

/**
 * Aktive Angebotspreise auf eBay.de. Die Browse API liefert keine
 * abgeschlossenen Verkäufe. Der Faktor 0,87 sitzt deshalb erst in der
 * Preisempfehlung, nicht hier.
 */
@Injectable()
export class RealEbayBrowseProvider implements MarketDistributionProvider {
  private readonly logger = new Logger(RealEbayBrowseProvider.name);
  private readonly client: EbayBrowseClient;

  constructor(config: ConfigService) {
    this.client = new EbayBrowseClient(config);
  }

  async search(query: MarketDistributionQuery): Promise<MarketDistributionResult | null> {
    if (!query.keywords.trim()) return null;
    this.client.assertKeys();

    try {
      const filtered = await this.searchAttempts(query);
      if (!filtered || filtered.kept.length < 1 || filtered.median == null || filtered.p25 == null || filtered.p75 == null) {
        return null;
      }

      return {
        median: filtered.median,
        p25: filtered.p25,
        p75: filtered.p75,
        sampleSize: filtered.kept.length,
        currency: 'EUR',
        providerLabel: 'eBay Browse API',
        comparableListings: filtered.kept.slice(0, 20),
        priceKind: 'ASKING',
        marketplace: MARKETPLACE_ID,
        excludedCount: filtered.excludedCount,
        filterNote: filtered.filterNote,
      };
    } catch (error) {
      if (error instanceof MarketSearchError) throw error;
      this.logger.warn(`eBay Browse search failed: ${(error as Error).message}`);
      throw new MarketSearchError('UNAVAILABLE', EBAY_UNAVAILABLE_MESSAGE);
    }
  }

  private async searchAttempts(
    query: MarketDistributionQuery,
  ): Promise<ReturnType<typeof selectComparableListings> | null> {
    const attempts: SearchAttempt[] = [
      { conditionFilter: USED_CONDITION_FILTER, country: true },
      { conditionFilter: USED_CONDITION_FILTER, country: false },
      { conditionFilter: null, country: true },
    ];
    let best: ReturnType<typeof selectComparableListings> | null = null;
    let sawOk = false;
    let lastError: MarketSearchError | null = null;

    for (const attempt of attempts) {
      let raw: ComparableListing[];
      try {
        raw = await this.fetchListings(query, attempt);
        sawOk = true;
      } catch (error) {
        if (error instanceof MarketSearchError && (error.code === 'AUTH' || error.code === 'RATE_LIMIT')) {
          throw error;
        }
        lastError =
          error instanceof MarketSearchError ? error : new MarketSearchError('UNAVAILABLE', EBAY_UNAVAILABLE_MESSAGE);
        continue;
      }

      const filtered = selectComparableListings(raw, {
        keywords: query.keywords,
        brand: query.brand,
        model: query.model,
        product: query.product,
        itemCondition: query.condition,
        requireModel: query.requireModel,
        requireBrand: query.requireBrand,
      });
      if (!best || filtered.kept.length > best.kept.length) best = filtered;
      if (filtered.kept.length >= 3) break;
    }

    if (!best && !sawOk && lastError) throw lastError;
    return best;
  }

  private async fetchListings(query: MarketDistributionQuery, attempt: SearchAttempt): Promise<ComparableListing[]> {
    const params = new URLSearchParams({ q: query.keywords, limit: '50' });
    const filter = ebayFilter(attempt);
    if (filter) params.set('filter', filter);

    const items = await this.client.search(params, query.postalCode);
    return items.flatMap((item) => {
      const listing = toListing(item);
      return listing ? [listing] : [];
    });
  }
}

function ebayFilter(attempt: SearchAttempt): string | null {
  const parts: string[] = [];
  if (attempt.conditionFilter) parts.push(attempt.conditionFilter);
  if (attempt.country) parts.push('itemLocationCountry:DE');
  return parts.length > 0 ? parts.join(',') : null;
}

function toListing(item: EbayItemSummary): ComparableListing | null {
  const title = item.title?.trim();
  const amount = parseMoney(item.price?.value);
  if (!title || amount == null) return null;
  const shipping = shippingEur(item);
  const price = shipping != null && shipping > 0 ? round2(amount + shipping) : amount;
  return {
    title,
    price,
    url: item.itemWebUrl ?? null,
    condition: item.condition?.trim() || null,
    shippingEur: shipping,
    currency: item.price?.currency?.trim() || 'EUR',
  };
}
