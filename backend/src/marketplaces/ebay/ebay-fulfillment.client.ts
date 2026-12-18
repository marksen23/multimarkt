import { Injectable } from '@nestjs/common';
import { readFulfillmentOrders, readFulfillmentTotal } from '../../domain/ebay/fulfillment-orders';
import type { NormalizedEbayLine } from '../../domain/ebay/ebay-order-match';
import { isFulfillmentScopeDenial } from '../../domain/ebay/fulfillment-scope';
import { EbayFulfillmentScopeError } from '../../domain/errors/ebay-fulfillment-scope.error';
import { EbaySellException } from '../../domain/errors/ebay-sell.exception';
import { germanEbayHttpError } from '../../domain/listing/ebay-api-errors';
import { ebayApiHost } from '../../domain/listing/ebay-sell-readiness';

const PAGE_LIMIT = 50;
const MAX_PAGES = 10;

/**
 * Sell Fulfillment getOrders. Nest baut die Klasse ohne Argumente;
 * fetch wird nicht injiziert (siehe EbaySetupClient).
 */
@Injectable()
export class EbayFulfillmentClient {
  private fetchImpl: typeof fetch = fetch;

  bindFetch(fetchImpl: typeof fetch): void {
    this.fetchImpl = fetchImpl;
  }

  async listOrders(input: {
    environment?: string | null;
    accessToken: string;
    from: Date;
    to: Date;
  }): Promise<NormalizedEbayLine[]> {
    const lines: NormalizedEbayLine[] = [];
    let offset = 0;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const url = new URL('/sell/fulfillment/v1/order', ebayApiHost(input.environment));
      url.searchParams.set('filter', `lastmodifieddate:[${input.from.toISOString()}..${input.to.toISOString()}]`);
      url.searchParams.set('limit', String(PAGE_LIMIT));
      url.searchParams.set('offset', String(offset));
      const result = await this.call(url, input.accessToken);
      if (isFulfillmentScopeDenial(result.status, result.body)) {
        throw new EbayFulfillmentScopeError();
      }
      if (result.status < 200 || result.status >= 300) {
        throw new EbaySellException(germanEbayHttpError(result.status, result.body), {}, result.status === 401);
      }
      const batch = readFulfillmentOrders(result.body);
      lines.push(...batch);
      const total = readFulfillmentTotal(result.body);
      offset += PAGE_LIMIT;
      if (batch.length < PAGE_LIMIT || (total != null && offset >= total)) break;
    }
    return lines;
  }

  private async call(url: URL, accessToken: string): Promise<{ status: number; body: unknown }> {
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'Content-Language': 'de-DE',
          'X-EBAY-C-MARKETPLACE-ID': 'EBAY_DE',
        },
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new EbaySellException('eBay hat nicht rechtzeitig geantwortet. Versuch es gleich noch einmal.');
      }
      throw new EbaySellException('eBay ist gerade nicht erreichbar.');
    }
    const text = await response.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text) as unknown;
      } catch {
        body = null;
      }
    }
    return { status: response.status, body };
  }
}
