import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { decideMarkdown, type MarkdownItemState, type MarkdownProjectionState } from '../../domain/pricing/markdown-plan';
import { EbaySellException } from '../../domain/errors/ebay-sell.exception';
import type { LiveEbayOffer } from '../../domain/ebay/offer-sync';
import { CanonicalListingEntity, MarketplaceProjectionEntity } from '../../infrastructure/database/entities';
import { EbayInventoryOfferClient } from '../../marketplaces/ebay/ebay-inventory-offer.client';
import { EbaySetupService } from '../ebay/ebay-setup.service';
import { JobRunRecorder } from '../ops-status/job-run.recorder';
import { StateGuardService } from '../state-guard/state-guard.service';
import { EbayOfferSyncService } from './ebay-offer-sync.service';

const USER = '00000000-0000-4000-8000-000000000001';
const ITEM = '00000000-0000-4000-8000-000000000002';
const PROJECTION = '00000000-0000-4000-8000-000000000003';
const LISTING = '00000000-0000-4000-8000-000000000004';
const PROJECTION_B = '00000000-0000-4000-8000-000000000005';
const LISTING_B = '00000000-0000-4000-8000-000000000006';

const now = new Date('2026-10-09T10:00:00.000Z');
const onlineSince = new Date('2026-10-01T10:00:00.000Z');

function live(partial: Partial<LiveEbayOffer> = {}): LiveEbayOffer {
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

function dbRow(partial: Record<string, unknown> = {}) {
  return {
    id: PROJECTION,
    external_platform_id: '123456789012',
    publish_meta: { sku: 'sku-1', offerId: 'offer-9', listingId: '123456789012' },
    listing_id: LISTING,
    selling_price: '40.00',
    ...partial,
  };
}

function projectionState(partial: Partial<MarkdownProjectionState> = {}): MarkdownProjectionState {
  return {
    id: 'ebay-1',
    marketplaceId: 'EBAY',
    status: 'ONLINE',
    externalPlatformId: '123456789012',
    publishMeta: { sku: 'sku-1', offerId: 'offer-9' },
    onlineSince,
    ...partial,
  };
}

function markdownState(partial: Partial<MarkdownItemState> = {}): MarkdownItemState {
  return {
    userId: USER,
    itemId: ITEM,
    itemStatus: 'LISTED',
    title: 'Kamera',
    settings: { enabled: true, percent: 10, intervalDays: 7, attentionAfterDays: 21 },
    override: null,
    currentPrice: 40,
    listingId: LISTING,
    onlineSince,
    reservedUntil: null,
    suggestionFloor: 30,
    projections: [projectionState()],
    openTasks: [],
    photoCount: 2,
    ...partial,
  };
}

function harness(rows: Array<Record<string, unknown>> = [dbRow()]) {
  const updates: Array<{ entity: unknown; criteria: unknown; patch: unknown }> = [];
  const prices = new Map<string, number>([
    [LISTING, 40],
    [LISTING_B, 40],
  ]);
  const manager = {
    findOne: jest.fn(async (entity: unknown, opts?: { where?: { id?: string } }) => {
      const id = opts?.where?.id;
      if (entity === MarketplaceProjectionEntity) {
        return {
          id,
          status: 'ONLINE',
          canonicalListingId: id === PROJECTION_B ? LISTING_B : LISTING,
          publishMeta: { sku: id === PROJECTION_B ? 'sku-2' : 'sku-1', offerId: id === PROJECTION_B ? 'offer-2' : 'offer-9' },
        };
      }
      if (entity === CanonicalListingEntity) {
        return { id, itemId: ITEM, sellingPrice: prices.get(id ?? '') ?? 40 };
      }
      return null;
    }),
    update: jest.fn(async (entity: unknown, criteria: { id?: string }, patch: { sellingPrice?: number }) => {
      updates.push({ entity, criteria, patch });
      if (entity === CanonicalListingEntity && criteria.id && patch.sellingPrice != null) {
        prices.set(criteria.id, patch.sellingPrice);
      }
      return { affected: 1 };
    }),
  };
  const dataSource = {
    query: jest.fn().mockResolvedValue(rows),
    transaction: jest.fn(async (fn: (m: typeof manager) => Promise<unknown>) => fn(manager)),
  };
  const ebay = {
    prepareInventoryAccess: jest.fn().mockResolvedValue({
      kind: 'ready',
      env: { clientId: 'app', clientSecret: 'cert', refreshToken: 'refresh' },
    }),
  };
  const offers = { readOffer: jest.fn() };
  const runs = { record: jest.fn() };
  const stateGuard = { transitionProjection: jest.fn(), transitionItem: jest.fn() };
  const sync = new EbayOfferSyncService(
    ebay as unknown as EbaySetupService,
    offers as unknown as EbayInventoryOfferClient,
    runs as unknown as JobRunRecorder,
    stateGuard as unknown as StateGuardService,
    { get: (key: string) => (key === 'APP_USER_ID' ? USER : undefined) } as unknown as ConfigService,
    dataSource as unknown as DataSource,
  );
  return { sync, ebay, offers, runs, stateGuard, dataSource, updates };
}

describe('EbayOfferSyncService', () => {
  it('records success and does not call eBay when the account is disconnected', async () => {
    const { sync, ebay, offers, runs, dataSource } = harness();
    ebay.prepareInventoryAccess.mockResolvedValue({ kind: 'not_connected' });
    const result = await sync.run();
    expect(result).toMatchObject({ status: 'not_connected', message: 'eBay ist nicht verbunden.', checked: 0 });
    expect(offers.readOffer).not.toHaveBeenCalled();
    expect(dataSource.query).not.toHaveBeenCalled();
    expect(runs.record).toHaveBeenCalledWith(
      expect.objectContaining({ jobKey: 'ebay-offer-sync', status: 'succeeded', error: null }),
    );
  });

  it('touches the sync time when the live offer is unchanged', async () => {
    const { sync, offers, updates, stateGuard } = harness();
    offers.readOffer.mockResolvedValue({ kind: 'found', offer: live() });
    const result = await sync.run();
    expect(result).toMatchObject({ status: 'synced', unchanged: 1, priceAdjusted: 0, ended: 0 });
    expect(stateGuard.transitionProjection).not.toHaveBeenCalled();
    expect(updates.map((entry) => entry.entity)).not.toContain(CanonicalListingEntity);
    expect(updates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entity: MarketplaceProjectionEntity,
          patch: expect.objectContaining({ externalStatus: 'ACTIVE', priceAdjusted: false, lastSyncedAt: expect.any(Date) }),
        }),
      ]),
    );
  });

  it('stores an external price and the next markdown uses that price', async () => {
    const { sync, offers, updates } = harness();
    offers.readOffer.mockResolvedValue({ kind: 'found', offer: live({ priceEur: 55 }) });
    const result = await sync.run();
    expect(result.priceAdjusted).toBe(1);
    expect(updates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ entity: CanonicalListingEntity, criteria: { id: LISTING }, patch: { sellingPrice: 55 } }),
        expect.objectContaining({
          entity: MarketplaceProjectionEntity,
          patch: expect.objectContaining({ suggestedPrice: 55, externalStatus: 'ACTIVE', priceAdjusted: true }),
        }),
      ]),
    );
    const decision = decideMarkdown(markdownState({ currentPrice: 55 }), {
      now,
      retryMs: 12 * 60 * 60 * 1000,
      ebayApiConfigured: true,
    });
    expect(decision).toMatchObject({
      type: 'drop',
      previousPrice: 55,
      nextPrice: 49.5,
      ebay: [{ projectionId: 'ebay-1', sku: 'sku-1', offerId: 'offer-9' }],
    });
  });

  it('marks a missing offer ended and markdown skips it without a sale', async () => {
    const { sync, offers, stateGuard, updates } = harness();
    offers.readOffer.mockResolvedValue({ kind: 'missing' });
    const result = await sync.run();
    expect(result.ended).toBe(1);
    expect(stateGuard.transitionItem).not.toHaveBeenCalled();
    expect(stateGuard.transitionProjection.mock.calls.map((call) => call[1])).toEqual([
      { type: 'CANCEL_PENDING_TRIGGERED', actor: { type: 'SYSTEM' } },
      { type: 'CONFIRM_CANCELLATION', actor: { type: 'SYSTEM' } },
    ]);
    expect(updates.map((entry) => entry.entity)).not.toContain(CanonicalListingEntity);
    expect(updates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          patch: expect.objectContaining({ externalStatus: 'NOT_FOUND', priceAdjusted: false }),
        }),
      ]),
    );
    expect(
      decideMarkdown(
        markdownState({
          projections: [projectionState({ status: 'CANCELLED', externalStatus: 'NOT_FOUND' })],
        }),
        { now, retryMs: 0, ebayApiConfigured: true },
      ),
    ).toEqual({ type: 'skip', reason: 'no_online' });
  });

  it('marks an out-of-stock offer ended and leaves a sibling channel for markdown', async () => {
    const { sync, offers, stateGuard } = harness();
    offers.readOffer.mockResolvedValue({ kind: 'found', offer: live({ listingStatus: 'OUT_OF_STOCK' }) });
    const result = await sync.run();
    expect(result.ended).toBe(1);
    expect(stateGuard.transitionProjection).toHaveBeenCalledTimes(2);
    const decision = decideMarkdown(
      markdownState({
        projections: [
          projectionState({ externalStatus: 'OUT_OF_STOCK' }),
          {
            id: 'vinted-1',
            marketplaceId: 'VINTED',
            status: 'ONLINE',
            externalPlatformId: null,
            publishMeta: {},
            onlineSince,
          },
        ],
      }),
      { now, retryMs: 0, ebayApiConfigured: true },
    );
    expect(decision).toMatchObject({ type: 'drop', ebay: [], manual: [{ projectionId: 'vinted-1' }] });
  });

  it('keeps going when one offer is gone and another price changed', async () => {
    const { sync, offers, updates, stateGuard } = harness([
      dbRow(),
      dbRow({
        id: PROJECTION_B,
        listing_id: LISTING_B,
        external_platform_id: '223456789012',
        publish_meta: { sku: 'sku-2', offerId: 'offer-2' },
        selling_price: '40.00',
      }),
    ]);
    offers.readOffer
      .mockResolvedValueOnce({ kind: 'missing' })
      .mockResolvedValueOnce({ kind: 'found', offer: live({ offerId: 'offer-2', sku: 'sku-2', priceEur: 28 }) });
    const result = await sync.run();
    expect(result).toMatchObject({ status: 'synced', ended: 1, priceAdjusted: 1, checked: 2 });
    expect(stateGuard.transitionProjection).toHaveBeenCalledTimes(2);
    expect(updates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ entity: CanonicalListingEntity, patch: { sellingPrice: 28 } }),
      ]),
    );
  });

  it('skips mock offers and offers without an id, and records a failure for a real read error', async () => {
    const skipped = harness([
      dbRow({ external_platform_id: 'ebay-mock-1', publish_meta: { offerId: 'offer-x', sku: 'sku-x' } }),
      dbRow({ id: PROJECTION_B, publish_meta: {}, external_platform_id: null }),
    ]);
    const quiet = await skipped.sync.run();
    expect(quiet).toMatchObject({ status: 'synced', skipped: 2, checked: 0 });
    expect(skipped.offers.readOffer).not.toHaveBeenCalled();

    const { sync, offers, runs, updates } = harness([
      dbRow(),
      dbRow({ id: PROJECTION_B, listing_id: LISTING_B, publish_meta: { sku: 'sku-2', offerId: 'offer-2' } }),
    ]);
    offers.readOffer
      .mockResolvedValueOnce({ kind: 'error', status: 500, message: 'eBay hat die Anfrage abgelehnt (HTTP 500).' })
      .mockResolvedValueOnce({ kind: 'found', offer: live({ offerId: 'offer-2', priceEur: 22 }) });
    await expect(sync.run()).rejects.toBeInstanceOf(EbaySellException);
    expect(updates).toEqual(
      expect.arrayContaining([expect.objectContaining({ patch: { sellingPrice: 22 } })]),
    );
    expect(runs.record).toHaveBeenCalledWith(
      expect.objectContaining({ jobKey: 'ebay-offer-sync', status: 'failed', error: expect.stringContaining('HTTP 500') }),
    );
  });

  it('stops on a rejected token instead of asking eBay again for every offer', async () => {
    const { sync, offers, runs } = harness([
      dbRow(),
      dbRow({ id: PROJECTION_B, publish_meta: { sku: 'sku-2', offerId: 'offer-2' } }),
    ]);
    offers.readOffer.mockRejectedValue(new EbaySellException('eBay hat den Zugang abgelehnt.', { status: 401 }, true));
    await expect(sync.run()).rejects.toBeInstanceOf(EbaySellException);
    expect(offers.readOffer).toHaveBeenCalledTimes(1);
    expect(runs.record).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' }));
  });
});
