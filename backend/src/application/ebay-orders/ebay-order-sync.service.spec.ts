import { ConfigService } from '@nestjs/config';
import { DataSource, Repository } from 'typeorm';
import { EbayFulfillmentScopeError } from '../../domain/errors/ebay-fulfillment-scope.error';
import {
  CanonicalListingEntity,
  DetectedEbaySaleEntity,
  ItemEntity,
  MarketplaceProjectionEntity,
  UserEntity,
} from '../../infrastructure/database/entities';
import { EbayFulfillmentClient } from '../../marketplaces/ebay/ebay-fulfillment.client';
import { EbaySetupService } from '../ebay/ebay-setup.service';
import { JobRunRecorder } from '../ops-status/job-run.recorder';
import { SaleIngestionService } from '../sale-conflict/sale-ingestion.service';
import { SaleCloseoutService } from '../sales/sale-closeout.service';
import { EbayOrderSyncService } from './ebay-order-sync.service';

const USER = '00000000-0000-4000-8000-000000000001';
const ITEM = '00000000-0000-4000-8000-000000000002';
const PROJECTION = '00000000-0000-4000-8000-000000000003';
const LISTING = '00000000-0000-4000-8000-000000000004';
const SALE = '00000000-0000-4000-8000-000000000005';

function line() {
  return {
    orderId: '12-34567-89012',
    lineItemId: '1001',
    sku: 'sku-1',
    legacyItemId: '123456789012',
    offerId: null,
    title: 'Kamera',
    salePriceEur: 25,
    shippingEur: 4.99,
    paidEur: 29.99,
    currency: 'EUR',
    soldAt: new Date('2026-12-18T10:15:00.000Z'),
    buyer: 'Anna Beispiel (kaeufer_de)',
    payable: true,
  };
}

function serviceWith() {
  const inserted: unknown[] = [];
  const query = {
    insert: () => query,
    into: () => query,
    values: (rows: unknown[]) => {
      inserted.push(...rows);
      return query;
    },
    orIgnore: () => query,
    returning: () => query,
    execute: async () => ({ raw: inserted.map((_, index) => ({ id: `row-${index}` })) }),
  };
  const detected = {
    find: jest.fn().mockResolvedValue([]),
    findOneBy: jest.fn(),
    save: jest.fn(async (row: DetectedEbaySaleEntity) => row),
    createQueryBuilder: jest.fn(() => query),
  };
  const ebay = {
    prepareOrderAccess: jest.fn(),
    rememberFulfillmentScope: jest.fn(),
  };
  const fulfillment = { listOrders: jest.fn() };
  const sales = {
    reportSale: jest.fn().mockResolvedValue('RECORDED'),
    evaluateItemSaleOutcome: jest.fn().mockResolvedValue('SOLD'),
    evaluateBundleSaleOutcome: jest.fn(),
  };
  const closeout = { recordForListingProjection: jest.fn() };
  const runs = { record: jest.fn() };
  const projections = { findOneBy: jest.fn() };
  const listings = { findOneBy: jest.fn() };
  const items = { find: jest.fn().mockResolvedValue([]) };
  const users = { findOneBy: jest.fn().mockResolvedValue(null) };
  const dataSource = { query: jest.fn().mockResolvedValue([]) };
  const sync = new EbayOrderSyncService(
    ebay as unknown as EbaySetupService,
    fulfillment as unknown as EbayFulfillmentClient,
    sales as unknown as SaleIngestionService,
    closeout as unknown as SaleCloseoutService,
    runs as unknown as JobRunRecorder,
    { get: (key: string) => (key === 'APP_USER_ID' ? USER : undefined) } as unknown as ConfigService,
    detected as unknown as Repository<DetectedEbaySaleEntity>,
    projections as unknown as Repository<MarketplaceProjectionEntity>,
    listings as unknown as Repository<CanonicalListingEntity>,
    items as unknown as Repository<ItemEntity>,
    users as unknown as Repository<UserEntity>,
    dataSource as unknown as DataSource,
  );
  return { sync, ebay, fulfillment, sales, closeout, runs, detected, projections, listings, items, dataSource, inserted };
}

function ready() {
  return { kind: 'ready' as const, accessToken: 'access', environment: 'production' };
}

describe('EbayOrderSyncService', () => {
  it('skips eBay when the account is missing or has no order scope, and records a success', async () => {
    const missing = serviceWith();
    missing.ebay.prepareOrderAccess.mockResolvedValue({ kind: 'missing_scope' });
    await expect(missing.sync.run()).resolves.toMatchObject({ status: 'missing_scope' });
    expect(missing.fulfillment.listOrders).not.toHaveBeenCalled();
    expect(missing.runs.record).toHaveBeenCalledWith(expect.objectContaining({ jobKey: 'ebay-order-sync', status: 'succeeded', error: null }));

    const offline = serviceWith();
    offline.ebay.prepareOrderAccess.mockResolvedValue({ kind: 'not_connected' });
    await expect(offline.sync.run()).resolves.toMatchObject({ status: 'not_connected' });
    expect(offline.fulfillment.listOrders).not.toHaveBeenCalled();
  });

  it('turns a fulfillment 403 into a stored warning and does not fail the run', async () => {
    const { sync, ebay, fulfillment, runs } = serviceWith();
    ebay.prepareOrderAccess.mockResolvedValue(ready());
    fulfillment.listOrders.mockRejectedValue(new EbayFulfillmentScopeError());
    await expect(sync.run()).resolves.toMatchObject({
      status: 'missing_scope',
      message: expect.stringContaining('einmal neu verbinden'),
    });
    expect(ebay.rememberFulfillmentScope).toHaveBeenCalledWith('missing');
    expect(runs.record).toHaveBeenCalledWith(expect.objectContaining({ status: 'succeeded' }));
  });

  it('matches an order once and does not insert it again on the next sync', async () => {
    const { sync, ebay, fulfillment, dataSource, detected, inserted } = serviceWith();
    ebay.prepareOrderAccess.mockResolvedValue(ready());
    fulfillment.listOrders.mockResolvedValue([line()]);
    dataSource.query.mockResolvedValue([
      {
        id: PROJECTION,
        status: 'ONLINE',
        external_platform_id: '123456789012',
        publish_meta: { sku: 'sku-1', offerId: 'offer-9', listingId: '123456789012' },
        item_id: ITEM,
      },
    ]);
    detected.find.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: SALE, ebayOrderId: '12-34567-89012', ebayLineItemId: '1001' },
    ]);

    const first = await sync.run();
    const second = await sync.run();

    expect(first).toMatchObject({ status: 'synced', created: 1, matched: 1, unmatched: 0 });
    expect(inserted).toEqual([
      expect.objectContaining({
        userId: USER,
        ebayOrderId: '12-34567-89012',
        ebayLineItemId: '1001',
        projectionId: PROJECTION,
        itemId: ITEM,
        status: 'pending',
        salePriceEur: 25,
        shippingEur: 4.99,
        buyer: 'Anna Beispiel (kaeufer_de)',
      }),
    ]);
    expect(second.created).toBe(0);
    expect(detected.createQueryBuilder).toHaveBeenCalledTimes(1);
  });

  it('confirms through the sale flow and keeps a second sale as a conflict', async () => {
    const { sync, sales, closeout, detected, projections, listings } = serviceWith();
    const sale = {
      id: SALE,
      userId: USER,
      status: 'pending' as const,
      projectionId: PROJECTION,
      itemId: ITEM,
      ebayOrderId: '12-34567-89012',
      ebayLineItemId: '1001',
      salePriceEur: 25,
      shippingEur: 4.99,
      marketplaceFeeEur: null as number | null,
      paidEur: 29.99,
      currency: 'EUR',
      soldAt: new Date('2026-12-18T10:15:00.000Z'),
      buyer: 'Anna Beispiel (kaeufer_de)',
      title: 'Kamera',
      sku: 'sku-1',
      listingId: '123456789012',
    };
    detected.findOneBy.mockImplementation(async () => sale);
    projections.findOneBy.mockResolvedValue({ id: PROJECTION, status: 'ONLINE', canonicalListingId: LISTING });
    listings.findOneBy.mockResolvedValue({ id: LISTING, itemId: ITEM, bundleId: null });
    sales.evaluateItemSaleOutcome.mockResolvedValueOnce('CONFLICT');

    const conflict = await sync.confirm(SALE);
    expect(sales.reportSale).toHaveBeenCalledWith({
      projectionId: PROJECTION,
      externalEventId: 'ebay:12-34567-89012:1001',
      reportedPrice: 25,
      reportedAt: new Date('2026-12-18T12:00:00.000Z'),
    });
    expect(sales.evaluateItemSaleOutcome).toHaveBeenCalledWith(ITEM);
    expect(closeout.recordForListingProjection).not.toHaveBeenCalled();
    expect(conflict).toEqual({ outcome: 'CONFLICT', itemId: ITEM });
    expect(sale.status).toBe('confirmed');

    sales.evaluateItemSaleOutcome.mockResolvedValueOnce('SOLD');
    sale.status = 'pending';
    const sold = await sync.confirm(SALE, { buyer: 'Anna Beispiel (kaeufer_de)' });
    expect(sold.outcome).toBe('SOLD');
    expect(closeout.recordForListingProjection).toHaveBeenCalledWith(PROJECTION, {
      proceedsEur: 25,
      portal: 'eBay',
      feeEur: 2.75,
      feeSource: 'estimated',
      shippingEur: 4.99,
      shippingSource: 'estimated',
      buyerShippingEur: 4.99,
      paymentMethod: null,
      soldOn: '2026-12-18',
      buyer: 'Anna Beispiel (kaeufer_de)',
      notes: null,
    });
    expect(sales.reportSale).toHaveBeenCalledTimes(2);

    sale.marketplaceFeeEur = 3.2;
    sale.status = 'pending';
    sales.evaluateItemSaleOutcome.mockResolvedValueOnce('SOLD');
    await sync.confirm(SALE, { shippingEur: 6.5, shippingSource: 'actual' });
    expect(closeout.recordForListingProjection).toHaveBeenLastCalledWith(PROJECTION, expect.objectContaining({
      feeEur: 3.2,
      feeSource: 'actual',
      shippingEur: 6.5,
      shippingSource: 'actual',
      buyerShippingEur: 4.99,
    }));

    const again = await sync.confirm(SALE);
    expect(again.outcome).toBe('ALREADY_RESOLVED');
    expect(sales.reportSale).toHaveBeenCalledTimes(3);
  });

  it('dismisses a false proposal and leaves the item in place', async () => {
    const { sync, detected, sales, items } = serviceWith();
    const sale = {
      id: SALE,
      userId: USER,
      status: 'pending' as const,
      projectionId: PROJECTION,
      itemId: ITEM,
      ebayOrderId: '12-1',
      ebayLineItemId: '9',
      salePriceEur: 10,
      shippingEur: null,
      paidEur: null,
      currency: 'EUR',
      soldAt: new Date('2026-12-18T10:15:00.000Z'),
      buyer: null,
      title: 'Lampe',
      sku: null,
      listingId: null,
    };
    detected.findOneBy.mockResolvedValue(sale);
    items.find.mockResolvedValue([{ id: ITEM, title: 'Lampe' }]);
    const view = await sync.dismiss(SALE);
    expect(view.status).toBe('dismissed');
    expect(view.itemId).toBe(ITEM);
    expect(view.itemTitle).toBe('Lampe');
    expect(sales.reportSale).not.toHaveBeenCalled();
    expect(detected.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'dismissed', itemId: ITEM }));
  });
});
