import { Injectable } from '@nestjs/common';
import { readBuyerMessages, type BuyerMessage } from '../../domain/ebay/messages';
import { EbaySellException } from '../../domain/errors/ebay-sell.exception';
import { germanEbayHttpError } from '../../domain/listing/ebay-api-errors';
import { ebayApiHost } from '../../domain/listing/ebay-sell-readiness';

/** Commerce Message getConversations. fetch wird nicht injiziert (siehe EbaySetupClient). */
@Injectable()
export class EbayMessageClient {
  private fetchImpl: typeof fetch = fetch;

  bindFetch(fetchImpl: typeof fetch): void {
    this.fetchImpl = fetchImpl;
  }

  /** Ungelesene Nachrichten von Käufern. Das Lesen hier ändert den Lesestand bei eBay nicht. */
  async listUnread(input: {
    environment?: string | null;
    accessToken: string;
    ownUsername: string | null;
  }): Promise<BuyerMessage[]> {
    const url = new URL('/commerce/message/v1/conversation', ebayApiHost(input.environment));
    url.searchParams.set('conversation_type', 'FROM_MEMBERS');
    url.searchParams.set('conversation_status', 'UNREAD');
    url.searchParams.set('limit', '50');
    const response = await this.fetchImpl(url, {
      headers: { Authorization: `Bearer ${input.accessToken}`, 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_DE' },
      signal: AbortSignal.timeout(20_000),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) throw new EbaySellException(germanEbayHttpError(response.status, body));
    return readBuyerMessages(body, input.ownUsername);
  }
}
