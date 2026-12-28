import { ConfigService } from '@nestjs/config';
import { EbayWatchSearchProvider } from './ebay-watch-search.provider';

const KEYS = { EBAY_CLIENT_ID: 'id', EBAY_CLIENT_SECRET: 'secret' };
const provider = (values: Record<string, string> = KEYS) =>
  new EbayWatchSearchProvider({ get: (key: string) => values[key] } as unknown as ConfigService);

const item = (itemId: string, price: string, extra: object = {}) => ({
  itemId,
  title: `Lampe ${itemId}`,
  price: { value: price, currency: 'EUR' },
  itemWebUrl: `https://www.ebay.de/itm/${itemId}`,
  ...extra,
});

describe('EbayWatchSearchProvider', () => {
  const originalFetch = global.fetch;
  let urls: URL[];

  function answer(itemSummaries: object[]) {
    urls = [];
    global.fetch = jest.fn(async (url: string) => {
      if (url.includes('oauth2/token')) return { ok: true, json: async () => ({ access_token: 't', expires_in: 7200 }) };
      urls.push(new URL(url));
      return { ok: true, json: async () => ({ itemSummaries }) };
    }) as unknown as typeof fetch;
  }

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('fragt je Lauf einmal, neueste zuerst, mit Preisgrenzen', async () => {
    answer([]);
    await provider().findOffers({ keywords: 'Lampe rot', minPriceEur: null, maxPriceEur: 50 });
    await provider().findOffers({ keywords: 'Lampe rot', minPriceEur: 10, maxPriceEur: 50.5 });
    const [open, closed] = urls;
    expect(open.searchParams.get('q')).toBe('Lampe rot');
    expect(open.searchParams.get('sort')).toBe('newlyListed');
    expect(open.searchParams.get('filter')).toBe('price:[..50],priceCurrency:EUR,itemLocationCountry:DE');
    expect(closed.searchParams.get('filter')).toContain('price:[10..50.5]');
  });

  it('rechnet den Versand mit und lässt Defektes und doppelte Anzeigen weg', async () => {
    answer([
      item('knapp', '45', { shippingOptions: [{ shippingCostType: 'FIXED', shippingCost: { value: '4.99', currency: 'EUR' } }] }),
      item('knapp', '45', { shippingOptions: [{ shippingCostType: 'FIXED', shippingCost: { value: '4.99', currency: 'EUR' } }] }),
      item('teuer', '48', { shippingOptions: [{ shippingCostType: 'FIXED', shippingCost: { value: '4.99', currency: 'EUR' } }] }),
      item('offen', '50'),
      item('defekt', '5', { conditionId: '7000' }),
      item('dollar', '5', { price: { value: '5', currency: 'USD' } }),
    ]);
    const offers = await provider().findOffers({ keywords: 'Lampe', minPriceEur: null, maxPriceEur: 50 });
    expect(offers.map((o) => [o.listingId, o.priceEur, o.shippingKnown])).toEqual([
      ['knapp', 49.99, true],
      ['offen', 50, false],
    ]);
  });

  it('ist ohne Schlüssel oder mit Platzhalter nicht verfügbar', () => {
    expect(provider().available()).toBe(true);
    expect(provider({}).available()).toBe(false);
    expect(provider({ ...KEYS, EBAY_CLIENT_ID: 'unused-mock-provider-active' }).available()).toBe(false);
  });
});
