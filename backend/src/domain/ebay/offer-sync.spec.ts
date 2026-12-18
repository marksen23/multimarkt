import {
  classifyLiveOffer,
  mergeOfferMeta,
  offerSyncSummary,
  pickInventoryOffer,
  readEbayOfferSyncSettings,
  readInventoryOffer,
  readInventoryOffers,
  type LiveEbayOffer,
} from './offer-sync';

function offer(partial: Partial<LiveEbayOffer> = {}): LiveEbayOffer {
  return {
    offerId: 'offer-9',
    sku: 'sku-1',
    status: 'PUBLISHED',
    listingStatus: 'ACTIVE',
    listingId: '123456789012',
    priceEur: 40,
    currency: 'EUR',
    ...partial,
  };
}

describe('readEbayOfferSyncSettings', () => {
  it('defaults to every 30 minutes and stays on until switched off', () => {
    expect(readEbayOfferSyncSettings({})).toEqual({ enabled: true, intervalMs: 30 * 60 * 1000 });
    expect(readEbayOfferSyncSettings({ EBAY_OFFER_SYNC_ENABLED: 'off' }).enabled).toBe(false);
    expect(readEbayOfferSyncSettings({ EBAY_OFFER_SYNC_ENABLED: 'no' }).enabled).toBe(false);
    expect(readEbayOfferSyncSettings({ EBAY_OFFER_SYNC_INTERVAL_MS: '120000' }).intervalMs).toBe(120_000);
    expect(readEbayOfferSyncSettings({ EBAY_OFFER_SYNC_INTERVAL_MS: '10' }).intervalMs).toBe(30 * 60 * 1000);
    expect(readEbayOfferSyncSettings({ EBAY_OFFER_SYNC_INTERVAL_MS: 'abc' }).intervalMs).toBe(30 * 60 * 1000);
  });
});

describe('classifyLiveOffer', () => {
  it('leaves an active offer with the same price unchanged', () => {
    expect(classifyLiveOffer({ found: true, offer: offer(), storedPriceEur: 40 })).toEqual({
      type: 'unchanged',
      externalStatus: 'ACTIVE',
    });
    expect(classifyLiveOffer({ found: true, offer: offer({ priceEur: 40.004 }), storedPriceEur: 40 })).toEqual({
      type: 'unchanged',
      externalStatus: 'ACTIVE',
    });
  });

  it('takes a different euro price from eBay', () => {
    expect(classifyLiveOffer({ found: true, offer: offer({ priceEur: 55 }), storedPriceEur: 40 })).toEqual({
      type: 'price',
      externalStatus: 'ACTIVE',
      priceEur: 55,
    });
    expect(classifyLiveOffer({ found: true, offer: offer({ priceEur: 32.5, currency: 'USD' }), storedPriceEur: 40 })).toEqual({
      type: 'unchanged',
      externalStatus: 'ACTIVE',
    });
  });

  it('marks ended, expired, withdrawn and missing offers without a price change', () => {
    expect(classifyLiveOffer({ found: false, offer: null, storedPriceEur: 40 })).toEqual({
      type: 'ended',
      externalStatus: 'NOT_FOUND',
    });
    expect(classifyLiveOffer({ found: true, offer: offer({ status: 'UNPUBLISHED' }), storedPriceEur: 40 })).toEqual({
      type: 'ended',
      externalStatus: 'UNPUBLISHED',
    });
    expect(
      classifyLiveOffer({ found: true, offer: offer({ listingStatus: 'OUT_OF_STOCK', priceEur: 10 }), storedPriceEur: 40 }),
    ).toEqual({ type: 'ended', externalStatus: 'OUT_OF_STOCK' });
    for (const listingStatus of ['ENDED', 'EBAY_ENDED', 'INACTIVE', 'NOT_LISTED']) {
      expect(classifyLiveOffer({ found: true, offer: offer({ listingStatus }), storedPriceEur: 40 }).externalStatus).toBe(
        'ENDED',
      );
    }
  });
});

describe('readInventoryOffer', () => {
  const recorded = {
    offerId: 'offer-9',
    sku: 'sku-1',
    marketplaceId: 'EBAY_DE',
    status: 'PUBLISHED',
    pricingSummary: { price: { value: '55.00', currency: 'EUR' } },
    listing: { listingId: '123456789012', listingStatus: 'ACTIVE', soldQuantity: 0 },
  };

  it('reads one offer and a getOffers list', () => {
    expect(readInventoryOffer(recorded)).toMatchObject({
      offerId: 'offer-9',
      sku: 'sku-1',
      status: 'PUBLISHED',
      listingStatus: 'ACTIVE',
      listingId: '123456789012',
      priceEur: 55,
      currency: 'EUR',
    });
    expect(readInventoryOffers({ offers: [recorded], total: 1 })).toHaveLength(1);
    expect(readInventoryOffers({ offers: [], total: 0 })).toEqual([]);
    expect(pickInventoryOffer(readInventoryOffers({ offers: [recorded] }), null)?.offerId).toBe('offer-9');
  });

  it('keeps the offer id eBay returns', () => {
    expect(mergeOfferMeta({ sku: 'old' }, offer({ offerId: 'offer-new', sku: 'sku-1', listingId: '999' }))).toMatchObject({
      sku: 'sku-1',
      offerId: 'offer-new',
      listingId: '999',
    });
  });
});

describe('offerSyncSummary', () => {
  it('says when eBay is missing and when prices or endings changed', () => {
    expect(offerSyncSummary({ connected: false, checked: 0, unchanged: 0, priceAdjusted: 0, ended: 0, skipped: 0 })).toBe(
      'eBay ist nicht verbunden.',
    );
    expect(offerSyncSummary({ connected: true, checked: 0, unchanged: 0, priceAdjusted: 0, ended: 0, skipped: 0 })).toBe(
      'Keine aktiven eBay-Angebote.',
    );
    expect(offerSyncSummary({ connected: true, checked: 2, unchanged: 2, priceAdjusted: 0, ended: 0, skipped: 0 })).toBe(
      '2 Angebote unverändert.',
    );
    expect(offerSyncSummary({ connected: true, checked: 2, unchanged: 0, priceAdjusted: 1, ended: 1, skipped: 0 })).toBe(
      '1 Preis von eBay übernommen, 1 Angebot beendet.',
    );
  });
});
