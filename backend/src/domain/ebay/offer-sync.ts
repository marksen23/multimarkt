import { roundMoney } from '../pricing/expected-margin';

const DEFAULT_INTERVAL_MS = 30 * 60 * 1000;

const ENDED_LISTING_STATUSES = new Set(['ENDED', 'EBAY_ENDED', 'INACTIVE', 'NOT_LISTED']);

export type EndedOfferStatus = 'ENDED' | 'OUT_OF_STOCK' | 'UNPUBLISHED' | 'NOT_FOUND';
export type StoredOfferStatus = 'ACTIVE' | EndedOfferStatus;

export interface EbayOfferSyncSettings {
  enabled: boolean;
  intervalMs: number;
}

export interface LiveEbayOffer {
  offerId: string | null;
  sku: string | null;
  status: string | null;
  listingStatus: string | null;
  listingId: string | null;
  priceEur: number | null;
  currency: string | null;
}

export type OfferRead =
  | { kind: 'found'; offer: LiveEbayOffer }
  | { kind: 'missing' }
  | { kind: 'error'; status: number; message: string };

export type OfferSyncAction =
  | { type: 'unchanged'; externalStatus: 'ACTIVE' }
  | { type: 'price'; externalStatus: 'ACTIVE'; priceEur: number }
  | { type: 'ended'; externalStatus: EndedOfferStatus };

export interface OfferSyncFields {
  externalStatus: string | null;
  lastSyncedAt: string | null;
  priceAdjusted: boolean;
}

/** Alle Werte sind optional. Leer oder ungültig lässt den Standard stehen. */
export function readEbayOfferSyncSettings(env: NodeJS.ProcessEnv): EbayOfferSyncSettings {
  return {
    enabled: !isOff(env.EBAY_OFFER_SYNC_ENABLED),
    intervalMs: boundedInt(env.EBAY_OFFER_SYNC_INTERVAL_MS, DEFAULT_INTERVAL_MS, 60_000, 24 * 60 * 60 * 1000),
  };
}

export function isEndedEbayStatus(status: string | null | undefined): boolean {
  return status === 'ENDED' || status === 'OUT_OF_STOCK' || status === 'UNPUBLISHED' || status === 'NOT_FOUND';
}

/**
 * Lebendes Angebot gegen den gespeicherten Verkaufspreis.
 * Beendet, nicht vorrätig, zurückgezogen oder weg gewinnt vor einem neuen Preis.
 * Eine fremde Währung ändert den gespeicherten Euro-Preis nicht.
 */
export function classifyLiveOffer(input: {
  found: boolean;
  offer: LiveEbayOffer | null;
  storedPriceEur: number | null;
}): OfferSyncAction {
  if (!input.found || !input.offer) return { type: 'ended', externalStatus: 'NOT_FOUND' };
  const offerStatus = (input.offer.status ?? '').toUpperCase();
  const listingStatus = (input.offer.listingStatus ?? '').toUpperCase();
  if (offerStatus === 'UNPUBLISHED') return { type: 'ended', externalStatus: 'UNPUBLISHED' };
  if (listingStatus === 'OUT_OF_STOCK') return { type: 'ended', externalStatus: 'OUT_OF_STOCK' };
  if (ENDED_LISTING_STATUSES.has(listingStatus)) return { type: 'ended', externalStatus: 'ENDED' };

  const live = eurPrice(input.offer);
  const stored = input.storedPriceEur == null ? null : roundMoney(input.storedPriceEur);
  if (live != null && (stored == null || Math.abs(live - stored) > 0.009)) {
    return { type: 'price', externalStatus: 'ACTIVE', priceEur: live };
  }
  return { type: 'unchanged', externalStatus: 'ACTIVE' };
}

/** Eine getOffer-Antwort. Eine Liste (getOffers) ist hier kein einzelnes Angebot. */
export function readInventoryOffer(body: unknown): LiveEbayOffer | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  if (Array.isArray(record.offers)) return null;
  const listing = record.listing && typeof record.listing === 'object' ? (record.listing as Record<string, unknown>) : null;
  const shaped =
    'offerId' in record || 'status' in record || 'sku' in record || listing != null || 'pricingSummary' in record;
  if (!shaped) return null;
  const price = priceOf(record);
  return {
    offerId: text(record.offerId),
    sku: text(record.sku),
    status: text(record.status),
    listingStatus: text(listing?.listingStatus),
    listingId: text(listing?.listingId),
    priceEur: price && (!price.currency || price.currency.toUpperCase() === 'EUR') ? price.amount : null,
    currency: price?.currency ?? null,
  };
}

export function readInventoryOffers(body: unknown): LiveEbayOffer[] {
  if (!body || typeof body !== 'object') return [];
  const offers = (body as { offers?: unknown }).offers;
  if (!Array.isArray(offers)) {
    const one = readInventoryOffer(body);
    return one ? [one] : [];
  }
  return offers.map((entry) => readInventoryOffer(entry)).filter((offer): offer is LiveEbayOffer => offer != null);
}

/** Dieselbe Angebots-ID, sonst ein veröffentlichtes, sonst das erste. */
export function pickInventoryOffer(offers: LiveEbayOffer[], offerId: string | null): LiveEbayOffer | null {
  if (offers.length === 0) return null;
  if (offerId) {
    const match = offers.find((offer) => offer.offerId === offerId);
    if (match) return match;
  }
  const published = offers.find((offer) => (offer.status ?? '').toUpperCase() === 'PUBLISHED');
  return published ?? offers[0];
}

export function mergeOfferMeta(current: Record<string, unknown> | null | undefined, offer: LiveEbayOffer): Record<string, unknown> {
  const next: Record<string, unknown> = current == null ? {} : { ...current };
  if (offer.offerId) next.offerId = offer.offerId;
  if (offer.sku) next.sku = offer.sku;
  if (offer.listingId) next.listingId = offer.listingId;
  return next;
}

export function offerSyncFields(input: {
  externalStatus?: string | null;
  lastSyncedAt?: Date | string | null;
  priceAdjusted?: boolean | null;
} | null | undefined): OfferSyncFields {
  if (!input) return { externalStatus: null, lastSyncedAt: null, priceAdjusted: false };
  return {
    externalStatus: input.externalStatus ?? null,
    lastSyncedAt: iso(input.lastSyncedAt),
    priceAdjusted: input.priceAdjusted === true,
  };
}

export function offerSyncSummary(input: {
  connected: boolean;
  checked: number;
  unchanged: number;
  priceAdjusted: number;
  ended: number;
  skipped: number;
}): string {
  if (!input.connected) return 'eBay ist nicht verbunden.';
  if (input.checked === 0 && input.skipped === 0) return 'Keine aktiven eBay-Angebote.';
  if (input.checked === 0) return 'Keine Angebote mit einer eBay-Angebots-ID.';
  const parts: string[] = [];
  if (input.priceAdjusted > 0) {
    parts.push(
      input.priceAdjusted === 1 ? '1 Preis von eBay übernommen' : `${input.priceAdjusted} Preise von eBay übernommen`,
    );
  }
  if (input.ended > 0) {
    parts.push(input.ended === 1 ? '1 Angebot beendet' : `${input.ended} Angebote beendet`);
  }
  if (parts.length === 0) {
    return input.unchanged === 1 ? '1 Angebot unverändert.' : `${input.unchanged} Angebote unverändert.`;
  }
  if (input.unchanged > 0) {
    parts.push(input.unchanged === 1 ? '1 unverändert' : `${input.unchanged} unverändert`);
  }
  return `${parts.join(', ')}.`;
}

function eurPrice(offer: LiveEbayOffer): number | null {
  if (offer.priceEur == null || !(offer.priceEur > 0)) return null;
  if (offer.currency && offer.currency.toUpperCase() !== 'EUR') return null;
  return roundMoney(offer.priceEur);
}

function priceOf(record: Record<string, unknown>): { amount: number; currency: string | null } | null {
  const summary = record.pricingSummary;
  const price =
    summary && typeof summary === 'object' ? (summary as { price?: unknown }).price : record.price;
  if (!price || typeof price !== 'object') return null;
  const raw = (price as { value?: unknown; currency?: unknown }).value;
  const amount = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : Number.NaN;
  if (!Number.isFinite(amount) || !(amount > 0)) return null;
  const currency = (price as { currency?: unknown }).currency;
  return { amount: roundMoney(amount), currency: typeof currency === 'string' ? currency : null };
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function isOff(value: string | undefined): boolean {
  const raw = value?.trim().toLowerCase() ?? '';
  return raw === 'false' || raw === '0' || raw === 'off' || raw === 'no';
}

function boundedInt(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value == null || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const rounded = Math.round(parsed);
  if (rounded < min || rounded > max) return fallback;
  return rounded;
}
