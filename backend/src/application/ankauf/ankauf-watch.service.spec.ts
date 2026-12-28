import { Repository } from 'typeorm';
import type { WatchOffer } from '../../domain/ankauf/watch';
import { MarketSearchError } from '../../domain/pricing/market-search-error';
import type { AnkaufWatchEntity, AnkaufWatchOfferEntity } from '../../infrastructure/database/entities';
import { AnkaufWatchService } from './ankauf-watch.service';

const OFFER: WatchOffer = { listingId: 'a', title: 'Lampe', priceEur: 20, shippingKnown: true, url: null, condition: null };
const INPUT = { keywords: '  Lampe   rot ', minPriceEur: null, maxPriceEur: 50 };

function setup(options: { rows?: Partial<AnkaufWatchEntity>[]; available?: boolean; fail?: Error } = {}) {
  const rows = [...(options.rows ?? [])] as AnkaufWatchEntity[];
  const inserted: { announcedAt: Date | null }[] = [];
  const setAll = jest.fn();
  const insert: Record<string, jest.Mock> = { execute: jest.fn() };
  for (const name of ['insert', 'orUpdate']) insert[name] = jest.fn(() => insert);
  insert.values = jest.fn((values) => {
    inserted.push(...values);
    return insert;
  });
  const update = { update: () => update, set: (value: object) => (setAll(value), update), execute: jest.fn() };
  const findOffers = jest.fn(async () => {
    if (options.fail) throw options.fail;
    return [OFFER];
  });
  const service = new AnkaufWatchService(
    { available: () => options.available ?? true, findOffers },
    {
      find: async () => rows,
      findBy: async () => rows,
      create: (row: AnkaufWatchEntity) => row,
      save: async (row: AnkaufWatchEntity) => Object.assign(row, { id: 'neu' }),
      update: jest.fn(),
      createQueryBuilder: () => update,
    } as unknown as Repository<AnkaufWatchEntity>,
    {
      createQueryBuilder: () => insert,
      delete: jest.fn(),
      countBy: async () => inserted.length,
    } as unknown as Repository<AnkaufWatchOfferEntity>,
  );
  return { service, inserted, findOffers, setAll };
}

describe('AnkaufWatchService', () => {
  it('sucht nach dem Anlegen sofort und merkt die ersten Treffer als bekannt', async () => {
    const { service, inserted } = setup();
    const view = await service.create('u', INPUT);
    expect(view).toMatchObject({ keywords: 'Lampe rot', offerCount: 1, lastError: null });
    expect(inserted[0].announcedAt).toBeInstanceOf(Date);
  });

  it('lässt Treffer späterer Läufe offen, damit sie gemeldet werden', async () => {
    const { service, inserted } = setup({ rows: [{ id: 'w', lastCheckedAt: new Date(0) }] });
    await service.checkAll();
    expect(inserted[0].announcedAt).toBeNull();
  });

  it('legt den Auftrag auch an, wenn eBay gerade nicht antwortet', async () => {
    const { service } = setup({ fail: new Error('kaputt') });
    const view = await service.create('u', INPUT);
    expect(view.lastCheckedAt).toBeNull();
    expect(view.lastError).toContain('eBay war nicht erreichbar');
  });

  it('bricht den Durchgang am Abfragelimit ab, sonst nicht', async () => {
    const rows = [{ id: '1', lastCheckedAt: null }, { id: '2', lastCheckedAt: null }];
    const limited = setup({ rows, fail: new MarketSearchError('RATE_LIMIT', 'x') });
    await limited.service.checkAll();
    expect(limited.findOffers).toHaveBeenCalledTimes(1);
    expect(limited.setAll).toHaveBeenCalledWith({ lastError: expect.stringContaining('Abfragelimit') });

    const offline = setup({ rows, fail: new MarketSearchError('UNAVAILABLE', 'x') });
    await offline.service.checkAll();
    expect(offline.findOffers).toHaveBeenCalledTimes(2);
  });

  it('lehnt fehlende Schlüssel, doppelte, zu viele und widersprüchliche Aufträge ab', async () => {
    await expect(setup({ available: false }).service.create('u', INPUT)).rejects.toThrow('fehlen die eBay-Schlüssel');
    await expect(setup({ rows: [{ keywords: 'LAMPE ROT' }] }).service.create('u', INPUT)).rejects.toThrow('schon einen');
    const full = Array.from({ length: 20 }, (_, i) => ({ keywords: `k${i}` }));
    await expect(setup({ rows: full }).service.create('u', INPUT)).rejects.toThrow('Mehr als 20');
    await expect(setup().service.create('u', { ...INPUT, minPriceEur: 50 })).rejects.toThrow('Mindestpreis');
  });
});
