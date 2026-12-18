import type { NormalizedEbayLine } from './ebay-order-match';
import { allocateMarketplaceAmounts } from './marketplace-fee';

/** Liest getOrders. Unbrauchbare Zeilen fallen weg, der Rest bleibt für den Abgleich. */
export function readFulfillmentOrders(body: unknown): NormalizedEbayLine[] {
  if (!body || typeof body !== 'object') return [];
  const orders = (body as { orders?: unknown }).orders;
  if (!Array.isArray(orders)) return [];
  const lines: NormalizedEbayLine[] = [];
  for (const order of orders) {
    if (!order || typeof order !== 'object') continue;
    const record = order as Record<string, unknown>;
    const orderId = text(record.orderId);
    if (!orderId) continue;
    const soldAt = date(record.creationDate);
    const buyer = readBuyer(record.buyer);
    const payable = isPayable(record);
    const orderShipping = money(nested(record.pricingSummary, 'deliveryCost'));
    const orderFee = money(record.totalMarketplaceFee);
    const items = Array.isArray(record.lineItems) ? record.lineItems : [];
    const drafts = items.flatMap((item, index) => {
      if (!item || typeof item !== 'object') return [];
      const line = item as Record<string, unknown>;
      const cost = money(line.lineItemCost);
      return [
        {
          line,
          index,
          cost,
          lineShipping: money(nested(line.deliveryCost, 'shippingCost')),
          lineFee: money(line.totalMarketplaceFee),
        },
      ];
    });
    const fees = allocateMarketplaceAmounts(
      eurValue(orderFee),
      drafts.map((draft) => ({ own: eurValue(draft.lineFee), weight: eurValue(draft.cost) ?? 0 })),
    );
    const shippings = allocateMarketplaceAmounts(
      eurValue(orderShipping),
      drafts.map((draft) => ({ own: eurValue(draft.lineShipping), weight: eurValue(draft.cost) ?? 0 })),
    );
    drafts.forEach((draft, index) => {
      const line = draft.line;
      const cost = draft.cost;
      const shippingValue = shippings[index] ?? null;
      const paid = money(line.total);
      lines.push({
        orderId,
        lineItemId: text(line.lineItemId) || `${orderId}:${draft.index}`,
        sku: text(line.sku),
        legacyItemId: text(line.legacyItemId),
        offerId: text(line.offerId),
        title: text(line.title),
        salePriceEur: cost?.value ?? null,
        shippingEur: shippingValue,
        marketplaceFeeEur: fees[index] ?? null,
        paidEur:
          paid?.value ??
          (cost && shippingValue != null ? round2(cost.value + shippingValue) : cost?.value ?? null),
        currency: cost?.currency ?? draft.lineShipping?.currency ?? null,
        soldAt,
        buyer,
        payable,
      });
    });
  }
  return lines;
}

export function readFulfillmentTotal(body: unknown): number | null {
  if (!body || typeof body !== 'object') return null;
  const total = (body as { total?: unknown }).total;
  return typeof total === 'number' && Number.isFinite(total) ? total : null;
}

function isPayable(order: Record<string, unknown>): boolean {
  const payment = text(order.orderPaymentStatus);
  if (payment !== 'PAID') return false;
  const cancel = order.cancelStatus;
  const state =
    cancel && typeof cancel === 'object' ? text((cancel as { cancelState?: unknown }).cancelState) : null;
  return state !== 'CANCELED';
}

function readBuyer(buyer: unknown): string | null {
  if (!buyer || typeof buyer !== 'object') return null;
  const record = buyer as Record<string, unknown>;
  const username = text(record.username);
  const address = record.buyerRegistrationAddress ?? record.taxAddress;
  const name =
    address && typeof address === 'object' ? text((address as { fullName?: unknown }).fullName) : null;
  if (username && name && name.toLowerCase() !== username.toLowerCase()) return `${name} (${username})`;
  return username ?? name;
}

function eurValue(parsed: { value: number; currency: string | null } | null): number | null {
  if (!parsed) return null;
  if (parsed.currency != null && parsed.currency !== 'EUR') return null;
  return parsed.value;
}

function money(value: unknown): { value: number; currency: string | null } | null {
  if (!value || typeof value !== 'object') return null;
  const raw = (value as { value?: unknown; currency?: unknown }).value;
  const amount = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : Number.NaN;
  if (!Number.isFinite(amount)) return null;
  const currency = text((value as { currency?: unknown }).currency);
  return { value: round2(amount), currency };
}

function nested(parent: unknown, key: string): unknown {
  if (!parent || typeof parent !== 'object') return null;
  return (parent as Record<string, unknown>)[key] ?? null;
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function date(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
