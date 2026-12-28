import type { MarketSearchError } from '../pricing/market-search-error';

/**
 * eBay erlaubt je Zugang 5.000 Suchabfragen am Tag, die Preisrecherche
 * nutzt denselben Topf. 20 Aufträge alle 30 Minuten sind höchstens 960.
 */
export const ANKAUF_WATCH_LIMIT = 20;
export const ANKAUF_WATCH_INTERVAL_MS = 30 * 60 * 1000;

export interface WatchCriteria {
  keywords: string;
  minPriceEur: number | null;
  maxPriceEur: number;
}

export interface WatchOffer {
  /** Kennung der Anzeige bei eBay. */
  listingId: string;
  title: string;
  /** Mit Versand, wenn eBay einen festen Versandpreis nennt. */
  priceEur: number;
  shippingKnown: boolean;
  url: string | null;
  condition: string | null;
}

export interface WatchSearchProvider {
  available(): boolean;
  findOffers(criteria: WatchCriteria): Promise<WatchOffer[]>;
}

export const WATCH_SEARCH_PROVIDER = Symbol('WATCH_SEARCH_PROVIDER');

export interface AnkaufWatchView extends WatchCriteria {
  id: string;
  lastCheckedAt: string | null;
  lastError: string | null;
  offerCount: number;
}

export interface AnkaufWatchOfferView extends WatchOffer {
  id: string;
  foundAt: string;
}

export const WATCH_MISSING_KEYS_MESSAGE =
  'Für Suchaufträge fehlen die eBay-Schlüssel. Trag EBAY_CLIENT_ID und EBAY_CLIENT_SECRET in Coolify ein und deploye neu.';

const MESSAGES: Record<MarketSearchError['code'], string> = {
  MISSING_KEYS: WATCH_MISSING_KEYS_MESSAGE,
  AUTH: 'eBay hat die Schlüssel abgelehnt. Prüfe App ID und Cert ID unter Production, nicht Sandbox.',
  RATE_LIMIT: 'Das Abfragelimit bei eBay ist erreicht. Der nächste Lauf versucht es wieder.',
  UNAVAILABLE: 'eBay war nicht erreichbar. Der nächste Lauf versucht es wieder.',
};

export function watchErrorMessage(code: MarketSearchError['code']): string {
  return MESSAGES[code];
}
