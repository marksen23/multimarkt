import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EBAY_AUTH_MESSAGE,
  EBAY_MISSING_KEYS_MESSAGE,
  EBAY_UNAVAILABLE_MESSAGE,
  MarketSearchError,
  ebayHttpError,
} from '../../domain/pricing/market-search-error';

// Dieselbe Markierung wie integration-status.ts. Ein Platzhalter ist kein Schlüssel.
const KEY_PLACEHOLDER = 'unused-mock-provider-active';

const TOKEN_ENDPOINT = 'https://api.ebay.com/identity/v1/oauth2/token';
const SEARCH_ENDPOINT = 'https://api.ebay.com/buy/browse/v1/item_summary/search';
const OAUTH_SCOPE = 'https://api.ebay.com/oauth/api_scope';
const TIMEOUT_MS = 20_000;

export const EBAY_MARKETPLACE_ID = 'EBAY_DE';

export interface EbayMoney {
  value?: string;
  currency?: string;
}

export interface EbayItemSummary {
  itemId?: string;
  title?: string;
  price?: EbayMoney;
  itemWebUrl?: string;
  condition?: string;
  conditionId?: string;
  shippingOptions?: Array<{
    shippingCost?: EbayMoney;
    shippingCostType?: string;
  }>;
}

interface TokenCache {
  accessToken: string;
  expiresAt: number;
}

/** Zugang zur eBay-Suche (Browse API): Schlüssel, Zugangstoken und der eine Suchaufruf. */
export class EbayBrowseClient {
  private readonly logger = new Logger(EbayBrowseClient.name);
  private tokenCache: TokenCache | null = null;

  constructor(private readonly config: ConfigService) {}

  hasKeys(): boolean {
    return (
      isRealKey(this.config.get<string>('EBAY_CLIENT_ID')) && isRealKey(this.config.get<string>('EBAY_CLIENT_SECRET'))
    );
  }

  assertKeys(): void {
    if (!this.hasKeys()) throw new MarketSearchError('MISSING_KEYS', EBAY_MISSING_KEYS_MESSAGE);
  }

  async search(params: URLSearchParams, postalCode?: string | null): Promise<EbayItemSummary[]> {
    this.assertKeys();
    const token = await this.getAccessToken();
    const res = await request(`${SEARCH_ENDPOINT}?${params}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-EBAY-C-MARKETPLACE-ID': EBAY_MARKETPLACE_ID,
        'X-EBAY-C-ENDUSERCTX': endUserContext(postalCode),
        'Accept-Language': 'de-DE',
      },
    });
    if (!res.ok) {
      this.logger.warn(`eBay Browse search HTTP ${res.status} for "${params.get('q')}"`);
      throw ebayHttpError(res.status);
    }
    const data = (await res.json()) as { itemSummaries?: EbayItemSummary[] };
    return data.itemSummaries ?? [];
  }

  private async getAccessToken(): Promise<string> {
    if (this.tokenCache && Date.now() < this.tokenCache.expiresAt - 60_000) {
      return this.tokenCache.accessToken;
    }

    const clientId = this.config.get<string>('EBAY_CLIENT_ID')!;
    const clientSecret = this.config.get<string>('EBAY_CLIENT_SECRET')!;
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const res = await request(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ grant_type: 'client_credentials', scope: OAUTH_SCOPE }).toString(),
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) throw new MarketSearchError('AUTH', EBAY_AUTH_MESSAGE);
      throw ebayHttpError(res.status);
    }

    const data = (await res.json()) as { access_token: string; expires_in: number };
    this.tokenCache = { accessToken: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
    return data.access_token;
  }
}

async function request(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new MarketSearchError('UNAVAILABLE', EBAY_UNAVAILABLE_MESSAGE);
  }
}

function endUserContext(postalCode: string | null | undefined): string {
  const zip = postalCode && /^\d{5}$/.test(postalCode) ? `,zip=${postalCode}` : '';
  return `contextualLocation=country=DE${zip}`;
}

/** Null heißt: Die Quelle nennt keinen festen Versandpreis in Euro. */
export function shippingEur(item: EbayItemSummary): number | null {
  const option = item.shippingOptions?.find(
    (entry) => entry.shippingCostType === 'FIXED' || entry.shippingCostType === 'FREE',
  );
  if (!option) return null;
  if (option.shippingCostType === 'FREE') return 0;
  const currency = option.shippingCost?.currency?.toUpperCase();
  if (currency && currency !== 'EUR') return null;
  return parseMoney(option.shippingCost?.value);
}

export function parseMoney(value: string | undefined): number | null {
  if (!value) return null;
  const amount = Number.parseFloat(value);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return amount;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function isRealKey(value: string | undefined): boolean {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 && trimmed !== KEY_PLACEHOLDER;
}
