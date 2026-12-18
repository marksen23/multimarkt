import { ebayLineKey, planDetectedSales, type EbayListingCandidate, type NormalizedEbayLine } from './ebay-order-match';
import { readEbayOrderSyncSettings } from './order-sync-settings';
import { readFulfillmentOrders } from './fulfillment-orders';

const SOLD_AT = new Date('2026-12-18T10:15:00.000Z');

function line(patch: Partial<NormalizedEbayLine> = {}): NormalizedEbayLine {
  return {
    orderId: '12-34567-89012',
    lineItemId: '1001',
    sku: 'sku-1',
    legacyItemId: '123456789012',
    offerId: null,
    title: 'Kamera',
    salePriceEur: 25,
    shippingEur: 4.99,
    marketplaceFeeEur: null,
    paidEur: 29.99,
    currency: 'EUR',
    soldAt: SOLD_AT,
    buyer: 'Anna (kaeufer_de)',
    payable: true,
    ...patch,
  };
}

function candidate(patch: Partial<EbayListingCandidate> = {}): EbayListingCandidate {
  return {
    projectionId: '11111111-1111-4111-8111-111111111111',
    itemId: '22222222-2222-4222-8222-222222222222',
    status: 'ONLINE',
    externalPlatformId: '123456789012',
    sku: 'sku-1',
    offerId: 'offer-9',
    listingId: '123456789012',
    ...patch,
  };
}

describe('planDetectedSales', () => {
  it('matches sku, then listing id, then offer id, and ignores cards that are not online', () => {
    const bySku = planDetectedSales({
      lines: [line({ legacyItemId: 'other', offerId: null })],
      candidates: [candidate({ externalPlatformId: 'nope', listingId: 'nope' }), candidate({ status: 'DRAFT', projectionId: 'draft' })],
      existingKeys: new Set(),
    });
    expect(bySku.rows).toHaveLength(1);
    expect(bySku.rows[0]).toMatchObject({ status: 'pending', projectionId: candidate().projectionId, salePriceEur: 25, buyer: 'Anna (kaeufer_de)' });

    const byListing = planDetectedSales({
      lines: [line({ sku: null, offerId: null })],
      candidates: [candidate({ sku: null, offerId: null, listingId: null })],
      existingKeys: new Set(),
    });
    expect(byListing.rows[0]?.status).toBe('pending');

    const byOffer = planDetectedSales({
      lines: [line({ sku: 'missing', legacyItemId: 'missing', offerId: 'offer-9' })],
      candidates: [candidate({ sku: 'other', listingId: 'other', externalPlatformId: 'other' })],
      existingKeys: new Set(),
    });
    expect(byOffer.rows[0]?.status).toBe('pending');
  });

  it('does not guess when two online cards share the sku, and keeps a second sync from inserting again', () => {
    const other = candidate({
      projectionId: '33333333-3333-4333-8333-333333333333',
      itemId: '44444444-4444-4444-8444-444444444444',
    });
    const first = planDetectedSales({
      lines: [line(), line({ lineItemId: '1002', sku: null, legacyItemId: null, offerId: null, title: 'Unbekannt' })],
      candidates: [candidate(), other],
      existingKeys: new Set(),
    });
    expect(first.rows.map((row) => [row.ebayLineItemId, row.status])).toEqual([
      ['1001', 'unmatched'],
      ['1002', 'unmatched'],
    ]);
    expect(first.rows.every((row) => row.projectionId == null)).toBe(true);

    const key = ebayLineKey('12-34567-89012', '1001');
    const again = planDetectedSales({
      lines: [line()],
      candidates: [candidate()],
      existingKeys: new Set([key]),
    });
    expect(again.rows).toEqual([]);
    expect(again.skipped).toBe(1);
  });

  it('skips unpaid or cancelled orders and stores a foreign currency without a proposal', () => {
    const planned = planDetectedSales({
      lines: [
        line({ lineItemId: 'open', payable: false }),
        line({ lineItemId: 'usd', currency: 'USD', sku: 'sku-1' }),
      ],
      candidates: [candidate()],
      existingKeys: new Set(),
    });
    expect(planned.rows.map((row) => row.ebayLineItemId)).toEqual(['usd']);
    expect(planned.rows[0]?.status).toBe('unmatched');
    expect(planned.skipped).toBe(1);
  });
});

describe('readFulfillmentOrders', () => {
  it('reads price, date, buyer, shipping and the ids used for matching', () => {
    const lines = readFulfillmentOrders({
      total: 1,
      orders: [
        {
          orderId: '12-34567-89012',
          creationDate: '2026-12-18T10:15:00.000Z',
          orderPaymentStatus: 'PAID',
          cancelStatus: { cancelState: 'NONE_REQUESTED' },
          buyer: { username: 'kaeufer_de', buyerRegistrationAddress: { fullName: 'Anna Beispiel' } },
          pricingSummary: { deliveryCost: { value: '4.99', currency: 'EUR' } },
          lineItems: [
            {
              lineItemId: '1001',
              legacyItemId: '123456789012',
              sku: 'sku-1',
              title: 'Kamera',
              lineItemCost: { value: '25.00', currency: 'EUR' },
              deliveryCost: { shippingCost: { value: '4.99', currency: 'EUR' } },
              total: { value: '29.99', currency: 'EUR' },
            },
          ],
        },
        {
          orderId: '99-1',
          creationDate: '2026-12-18T11:00:00.000Z',
          orderPaymentStatus: 'PENDING',
          lineItems: [{ lineItemId: '1', sku: 'sku-2', lineItemCost: { value: '10.00', currency: 'EUR' } }],
        },
      ],
    });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      orderId: '12-34567-89012',
      lineItemId: '1001',
      sku: 'sku-1',
      legacyItemId: '123456789012',
      salePriceEur: 25,
      shippingEur: 4.99,
      paidEur: 29.99,
      buyer: 'Anna Beispiel (kaeufer_de)',
      payable: true,
    });
    expect(lines[1]?.payable).toBe(false);
    expect(lines[0]?.marketplaceFeeEur).toBeNull();
  });

  it('reads totalMarketplaceFee, keeps a line fee, and splits the order fee by item cost', () => {
    const [only] = readFulfillmentOrders({
      orders: [
        {
          orderId: '1',
          creationDate: '2026-12-18T10:15:00.000Z',
          orderPaymentStatus: 'PAID',
          totalMarketplaceFee: { value: '2.70', currency: 'EUR' },
          lineItems: [{ lineItemId: 'a', lineItemCost: { value: '25.00', currency: 'EUR' } }],
        },
      ],
    });
    expect(only?.marketplaceFeeEur).toBe(2.7);

    const split = readFulfillmentOrders({
      orders: [
        {
          orderId: '2',
          creationDate: '2026-12-18T10:15:00.000Z',
          orderPaymentStatus: 'PAID',
          totalMarketplaceFee: { value: '1.00', currency: 'EUR' },
          pricingSummary: { deliveryCost: { value: '4.99', currency: 'EUR' } },
          lineItems: [
            { lineItemId: 'a', lineItemCost: { value: '10.00', currency: 'EUR' } },
            { lineItemId: 'b', lineItemCost: { value: '30.00', currency: 'EUR' } },
          ],
        },
      ],
    });
    expect(split.map((entry) => entry.marketplaceFeeEur)).toEqual([0.25, 0.75]);
    expect(split.map((entry) => entry.shippingEur)).toEqual([1.24, 3.75]);

    const preferred = readFulfillmentOrders({
      orders: [
        {
          orderId: '3',
          creationDate: '2026-12-18T10:15:00.000Z',
          orderPaymentStatus: 'PAID',
          totalMarketplaceFee: { value: '3.00', currency: 'EUR' },
          lineItems: [
            {
              lineItemId: 'a',
              lineItemCost: { value: '10.00', currency: 'EUR' },
              totalMarketplaceFee: { value: '1.10', currency: 'EUR' },
            },
            { lineItemId: 'b', lineItemCost: { value: '20.00', currency: 'EUR' } },
          ],
        },
      ],
    });
    expect(preferred.map((entry) => entry.marketplaceFeeEur)).toEqual([1.1, 1.9]);

    const missing = readFulfillmentOrders({
      orders: [
        {
          orderId: '4',
          creationDate: '2026-12-18T10:15:00.000Z',
          orderPaymentStatus: 'PAID',
          totalMarketplaceFee: { value: '3.00', currency: 'USD' },
          lineItems: [{ lineItemId: 'a', lineItemCost: { value: '10.00', currency: 'EUR' } }],
        },
      ],
    });
    expect(missing[0]?.marketplaceFeeEur).toBeNull();
    expect(missing[0]?.salePriceEur).toBe(10);
  });
});

describe('readEbayOrderSyncSettings', () => {
  it('keeps the defaults when the variables are missing or invalid', () => {
    expect(readEbayOrderSyncSettings({})).toEqual({
      enabled: true,
      intervalMs: 15 * 60 * 1000,
      lookbackHours: 48,
      overlapMinutes: 60,
    });
    expect(readEbayOrderSyncSettings({ EBAY_ORDER_SYNC_ENABLED: 'off', EBAY_ORDER_SYNC_INTERVAL_MS: 'nope' }).enabled).toBe(
      false,
    );
    expect(readEbayOrderSyncSettings({ EBAY_ORDER_SYNC_INTERVAL_MS: '120000' }).intervalMs).toBe(120_000);
    expect(readEbayOrderSyncSettings({ EBAY_ORDER_SYNC_LOOKBACK_HOURS: '0' }).lookbackHours).toBe(48);
  });
});
