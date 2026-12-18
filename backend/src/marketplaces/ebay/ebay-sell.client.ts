import { ebayAccessTokenClock } from './ebay-access-token-clock';
import { EbaySellException } from '../../domain/errors/ebay-sell.exception';
import {
  OfferRead,
  pickInventoryOffer,
  readInventoryOffer,
  readInventoryOffers,
} from '../../domain/ebay/offer-sync';
import {
  ebayErrorId,
  germanEbayHttpError,
  offerIdFromExistingOfferError,
} from '../../domain/listing/ebay-api-errors';
import { EbaySellEnv, ebayApiHost } from '../../domain/listing/ebay-sell-readiness';
import { EbayCategorySuggestion, EbaySellTransport } from './ebay-sell.types';

const SELL_SCOPE = [
  'https://api.ebay.com/oauth/api_scope/sell.inventory',
  'https://api.ebay.com/oauth/api_scope/sell.account',
].join(' ');
const APP_SCOPE = 'https://api.ebay.com/oauth/api_scope';
const CATEGORY_TREE_EBAY_DE = '77';

interface TokenCache {
  accessToken: string;
  expiresAt: number;
}

/**
 * HTTP-Client für Identity, Taxonomy und Sell Inventory.
 * `fetch` ist austauschbar, damit Tests aufgezeichnete Antworten einspeisen.
 */
export class EbaySellClient implements EbaySellTransport {
  private userToken: TokenCache | null = null;
  private appToken: TokenCache | null = null;

  constructor(
    private readonly env: EbaySellEnv,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async suggestCategory(query: string): Promise<EbayCategorySuggestion | null> {
    const token = await this.applicationToken();
    const url = new URL(
      `/commerce/taxonomy/v1/category_tree/${CATEGORY_TREE_EBAY_DE}/get_category_suggestions`,
      ebayApiHost(this.env.environment),
    );
    url.searchParams.set('q', query.slice(0, 100));
    const body = await this.send(url, token, 'GET', null, false);
    const suggestions = (body as { categorySuggestions?: { category?: { categoryId?: string; categoryName?: string } }[] })
      ?.categorySuggestions;
    const category = suggestions?.[0]?.category;
    if (!category?.categoryId || !category.categoryName) return null;
    return { categoryId: category.categoryId, categoryName: category.categoryName };
  }

  async aspectsForCategory(categoryId: string): Promise<{ name: string; required: boolean }[]> {
    const token = await this.applicationToken();
    const url = new URL(
      `/commerce/taxonomy/v1/category_tree/${CATEGORY_TREE_EBAY_DE}/get_item_aspects_for_category`,
      ebayApiHost(this.env.environment),
    );
    url.searchParams.set('category_id', categoryId);
    const body = await this.send(url, token, 'GET', null, false);
    const aspects = (body as { aspects?: { localizedAspectName?: string; aspectConstraint?: { aspectRequired?: boolean } }[] })
      ?.aspects;
    return (aspects ?? [])
      .filter((aspect) => aspect.localizedAspectName)
      .map((aspect) => ({
        name: aspect.localizedAspectName!,
        required: aspect.aspectConstraint?.aspectRequired === true,
      }));
  }

  async putInventoryItem(sku: string, body: unknown): Promise<void> {
    const token = await this.userTokenValue();
    const url = new URL(
      `/sell/inventory/v1/inventory_item/${encodeURIComponent(sku)}`,
      ebayApiHost(this.env.environment),
    );
    await this.send(url, token, 'PUT', body, true);
  }

  async createOffer(body: unknown): Promise<{ offerId: string }> {
    const token = await this.userTokenValue();
    const url = new URL('/sell/inventory/v1/offer', ebayApiHost(this.env.environment));
    const created = await this.send(url, token, 'POST', body, true, { acceptExisting: true });
    const offerId = (created as { offerId?: string } | null)?.offerId;
    if (offerId) return { offerId };

    const sku = (body as { sku?: string }).sku;
    if (!sku) {
      throw new EbaySellException('eBay hat keine Angebots-ID zurückgegeben.');
    }
    const existing = await this.offerForSku(sku, token);
    if (!existing) {
      throw new EbaySellException('eBay hat das Angebot weder angelegt noch ein bestehendes gefunden.');
    }
    return existing;
  }

  async publishOffer(offerId: string): Promise<{ listingId: string }> {
    const token = await this.userTokenValue();
    const url = new URL(
      `/sell/inventory/v1/offer/${encodeURIComponent(offerId)}/publish`,
      ebayApiHost(this.env.environment),
    );
    const body = await this.send(url, token, 'POST', {}, true);
    const listingId = (body as { listingId?: string } | null)?.listingId?.trim();
    if (!listingId) {
      throw new EbaySellException('eBay hat das Angebot nicht veröffentlicht: es kam keine Anzeigen-ID zurück.');
    }
    return { listingId };
  }

  async updateOfferPrice(input: { sku: string; offerId: string; priceEur: number }): Promise<void> {
    const token = await this.userTokenValue();
    const url = new URL('/sell/inventory/v1/bulk_update_price_quantity', ebayApiHost(this.env.environment));
    const body = {
      requests: [
        {
          sku: input.sku,
          offers: [
            {
              offerId: input.offerId,
              price: { value: input.priceEur.toFixed(2), currency: 'EUR' },
            },
          ],
        },
      ],
    };
    const parsed = await this.send(url, token, 'POST', body, true);
    const response = (parsed as { responses?: { statusCode?: number; errors?: unknown }[] } | null)
      ?.responses?.[0];
    if (!response) {
      throw new EbaySellException('eBay hat die Preisänderung nicht bestätigt. Der Preis bleibt.');
    }
    const statusCode = response.statusCode ?? 500;
    if (statusCode >= 400) {
      throw new EbaySellException(germanEbayHttpError(statusCode, { errors: response.errors }));
    }
  }

  /**
   * getOffer, bei 404/410 getOffers über die SKU. Nutzt nur sell.inventory.
   * Weg oder leer ist kein Fehler. 401 wirft, damit der Lauf nicht jedes
   * Angebot einzeln gegen einen abgelehnten Zugang hält.
   */
  async readOffer(input: { offerId: string | null; sku: string | null }): Promise<OfferRead> {
    const offerId = input.offerId?.trim() || null;
    const sku = input.sku?.trim() || null;
    if (!offerId && !sku) return { kind: 'missing' };
    const token = await this.userTokenValue();
    if (offerId) {
      const byId = await this.getJson(
        new URL(`/sell/inventory/v1/offer/${encodeURIComponent(offerId)}`, ebayApiHost(this.env.environment)),
        token,
      );
      if (byId.kind === 'ok') {
        const offer = readInventoryOffer(byId.body);
        return offer ? { kind: 'found', offer } : { kind: 'missing' };
      }
      if (byId.kind === 'missing') {
        return sku ? this.readOffersBySku(token, sku, offerId) : { kind: 'missing' };
      }
      return { kind: 'error', status: byId.status, message: byId.message };
    }
    return this.readOffersBySku(token, sku!, offerId);
  }

  async withdrawOffer(offerId: string): Promise<void> {
    const token = await this.userTokenValue();
    const url = new URL(
      `/sell/inventory/v1/offer/${encodeURIComponent(offerId)}/withdraw`,
      ebayApiHost(this.env.environment),
    );
    await this.send(url, token, 'POST', {}, true);
  }

  private async readOffersBySku(token: string, sku: string, offerId: string | null): Promise<OfferRead> {
    const url = new URL('/sell/inventory/v1/offer', ebayApiHost(this.env.environment));
    url.searchParams.set('sku', sku);
    const listed = await this.getJson(url, token);
    if (listed.kind === 'missing') return { kind: 'missing' };
    if (listed.kind === 'error') return { kind: 'error', status: listed.status, message: listed.message };
    const offer = pickInventoryOffer(readInventoryOffers(listed.body), offerId);
    return offer ? { kind: 'found', offer } : { kind: 'missing' };
  }

  private async getJson(
    url: URL,
    token: string,
  ): Promise<{ kind: 'ok'; body: unknown } | { kind: 'missing' } | { kind: 'error'; status: number; message: string }> {
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Content-Language': 'de-DE',
          'X-EBAY-C-MARKETPLACE-ID': 'EBAY_DE',
        },
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      if (name === 'TimeoutError' || name === 'AbortError') {
        return { kind: 'error', status: 0, message: 'eBay hat nicht rechtzeitig geantwortet. Versuch es gleich noch einmal.' };
      }
      return { kind: 'error', status: 0, message: 'eBay ist gerade nicht erreichbar.' };
    }
    const body = await readBody(response);
    if (response.status === 404 || response.status === 410) return { kind: 'missing' };
    if (response.ok) return { kind: 'ok', body };
    if (response.status === 401) {
      throw new EbaySellException(germanEbayHttpError(401, body), { status: 401 }, true);
    }
    return { kind: 'error', status: response.status, message: germanEbayHttpError(response.status, body) };
  }

  private async offerForSku(sku: string, token: string): Promise<{ offerId: string } | null> {
    const url = new URL('/sell/inventory/v1/offer', ebayApiHost(this.env.environment));
    url.searchParams.set('sku', sku);
    const body = await this.send(url, token, 'GET', null, true);
    const offerId = (body as { offers?: { offerId?: string }[] } | null)?.offers?.[0]?.offerId?.trim();
    return offerId ? { offerId } : null;
  }

  private async userTokenValue(): Promise<string> {
    return this.token('refresh_token', SELL_SCOPE, this.env.refreshToken ?? '', 'user');
  }

  private async applicationToken(): Promise<string> {
    return this.token('client_credentials', APP_SCOPE, null, 'app');
  }

  private async token(
    grant: 'refresh_token' | 'client_credentials',
    scope: string,
    refreshToken: string | null,
    cache: 'user' | 'app',
  ): Promise<string> {
    const current = cache === 'user' ? this.userToken : this.appToken;
    if (current && Date.now() < current.expiresAt - 60_000) return current.accessToken;

    const clientId = this.env.clientId ?? '';
    const clientSecret = this.env.clientSecret ?? '';
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const params = new URLSearchParams({ grant_type: grant, scope });
    if (grant === 'refresh_token') params.set('refresh_token', refreshToken ?? '');

    const response = await this.fetchImpl(new URL('/identity/v1/oauth2/token', ebayApiHost(this.env.environment)), {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    const body = await readBody(response);
    if (!response.ok) {
      throw new EbaySellException(germanEbayHttpError(response.status, body));
    }
    const accessToken = (body as { access_token?: string } | null)?.access_token;
    const expiresIn = (body as { expires_in?: number } | null)?.expires_in ?? 0;
    if (!accessToken) {
      throw new EbaySellException('eBay hat kein Zugangstoken geliefert.');
    }
    const next = { accessToken, expiresAt: Date.now() + expiresIn * 1000 };
    if (cache === 'user') {
      this.userToken = next;
      if (expiresIn > 0) ebayAccessTokenClock.note(next.expiresAt);
    } else {
      this.appToken = next;
    }
    return accessToken;
  }

  private async send(
    url: URL,
    token: string,
    method: 'GET' | 'PUT' | 'POST',
    body: unknown,
    userContentLanguage: boolean,
    options?: { acceptExisting?: boolean },
  ): Promise<unknown> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-EBAY-C-MARKETPLACE-ID': 'EBAY_DE',
    };
    if (userContentLanguage) headers['Content-Language'] = 'de-DE';

    const response = await this.fetchImpl(url, {
      method,
      headers,
      body: body == null ? undefined : JSON.stringify(body),
    });
    const parsed = await readBody(response);
    if (response.ok) return parsed;

    if (options?.acceptExisting && ebayErrorId(parsed, 25002)) {
      const offerId = offerIdFromExistingOfferError(parsed);
      if (offerId) return { offerId };
      return null;
    }

    throw new EbaySellException(germanEbayHttpError(response.status, parsed), { status: response.status });
  }
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
