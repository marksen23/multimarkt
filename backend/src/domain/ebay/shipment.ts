/** Versanddienste mit dem Kürzel, das eBay erwartet (ShippingCarrierCodeType). */
export const EBAY_CARRIERS = ['DHL', 'DeutschePost', 'Hermes', 'DPD', 'GLS', 'UPS', 'Other'] as const;
export type EbayCarrier = (typeof EBAY_CARRIERS)[number];

export interface EbayShipment {
  lineItemIds: string[];
  trackingNumber: string | null;
  carrier: string | null;
}

/** eBay nimmt nur Buchstaben und Ziffern. Leerzeichen und Striche aus dem Beleg fallen weg. */
export function ebayTrackingNumber(value: string | null | undefined): string | null {
  const cleaned = (value ?? '').replace(/[\s\-./]/g, '');
  return /^[A-Za-z0-9]+$/.test(cleaned) ? cleaned : null;
}

/** Liest getShippingFulfillments. Ohne Liste hat eBay noch keine Sendung. */
export function readShipments(body: unknown): EbayShipment[] {
  const list = (body as { fulfillments?: unknown } | null)?.fulfillments;
  if (!Array.isArray(list)) return [];
  return list.map((entry) => {
    const record = (entry ?? {}) as Record<string, unknown>;
    const lines = Array.isArray(record.lineItems) ? record.lineItems : [];
    return {
      lineItemIds: lines
        .map((line) => (line as { lineItemId?: unknown } | null)?.lineItemId)
        .filter((id): id is string => typeof id === 'string'),
      trackingNumber: text(record.shipmentTrackingNumber),
      carrier: text(record.shippingCarrierCode),
    };
  });
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
