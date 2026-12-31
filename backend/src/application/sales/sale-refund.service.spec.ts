import { BadRequestException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ItemEntity, ItemSaleEntity, SaleRefundEntity } from '../../infrastructure/database/entities';
import { StateGuardService } from '../state-guard/state-guard.service';
import { SaleRefundService } from './sale-refund.service';

const USER = '00000000-0000-4000-8000-000000000001';
const ITEM = '00000000-0000-4000-8000-000000000002';
const SALE = '00000000-0000-4000-8000-000000000005';

function sale(patch: Partial<ItemSaleEntity> = {}): ItemSaleEntity {
  return {
    id: SALE,
    userId: USER,
    itemId: ITEM,
    proceedsEur: 40,
    feeEur: 4,
    feeSource: 'estimated',
    shippingEur: 5,
    shippingSource: 'estimated',
    buyerShippingEur: 4.99,
    purchasePriceEur: 15,
    netProfitEur: 16,
    portal: 'eBay',
    paymentMethod: null,
    saleDate: '2026-11-11',
    buyer: null,
    notes: null,
    soldAt: new Date('2026-11-11T12:00:00.000Z'),
    restocked: false,
    createdAt: new Date('2026-11-11T12:00:00.000Z'),
    updatedAt: new Date('2026-11-11T12:00:00.000Z'),
    ...patch,
  } as ItemSaleEntity;
}

describe('SaleRefundService', () => {
  function harness(options?: { bundles?: unknown[]; itemStatus?: ItemEntity['status'] }) {
    const stored = sale();
    const item = {
      id: ITEM,
      userId: USER,
      status: options?.itemStatus ?? 'SOLD',
      saleProceedsEur: 40,
      saleFeeEur: 4,
      saleShippingEur: 5,
      handoverStatus: 'shipped',
      trackingNumber: '0034',
      reservedFor: 'Anna',
      reservedUntil: '2026-10-09',
    } as ItemEntity;
    const refunds: SaleRefundEntity[] = [];
    const manager = {
      findOne: jest.fn(async (entity: unknown) => {
        if (entity === ItemSaleEntity) return stored;
        if (entity === ItemEntity) return item;
        return null;
      }),
      find: jest.fn(async () => [...refunds]),
      create: jest.fn((_entity: unknown, value: object) => value),
      save: jest.fn(async (value: SaleRefundEntity) => {
        if (value && 'kind' in value && !('proceedsEur' in value)) refunds.push(value);
        return value;
      }),
      query: jest.fn(async () => options?.bundles ?? []),
    };
    const dataSource = {
      manager,
      transaction: async (fn: (m: EntityManager) => Promise<unknown>) => fn(manager as unknown as EntityManager),
    };
    const stateGuard = {
      transitionItemWithManager: jest.fn(async () => {
        item.status = 'READY';
        return item;
      }),
    };
    const service = new SaleRefundService(
      dataSource as unknown as DataSource,
      stateGuard as unknown as StateGuardService,
    );
    return { service, stored, item, refunds, stateGuard };
  }

  it('keeps the item sold on a partial refund and lowers the profit', async () => {
    const { service, item, stateGuard } = harness();
    const view = await service.recordRefund(
      USER,
      SALE,
      { kind: 'partial', amountEur: 10, feeRefundEur: 1, refundedOn: '2026-11-20' },
      { type: 'USER', userId: USER },
    );
    expect(view.netProfitEur).toBe(7);
    expect(view.fullyRefunded).toBe(false);
    expect(view.countsForDac7).toBe(true);
    expect(item.status).toBe('SOLD');
    expect(stateGuard.transitionItemWithManager).not.toHaveBeenCalled();
  });

  it('puts the item back in inventory on a full return when asked', async () => {
    const { service, item, stored, stateGuard } = harness();
    const view = await service.recordRefund(
      USER,
      SALE,
      { kind: 'full', amountEur: 40, feeRefundEur: 4, refundedOn: '2026-11-21', restock: true, note: 'passt nicht' },
      { type: 'USER', userId: USER },
    );
    expect(view.fullyRefunded).toBe(true);
    expect(view.countsForDac7).toBe(false);
    expect(view.restocked).toBe(true);
    expect(item).toMatchObject({ handoverStatus: 'open', handedOverAt: null, trackingNumber: null });
    expect(view.netProfitEur).toBe(-5);
    expect(item.status).toBe('READY');
    expect(item.saleProceedsEur).toBeNull();
    expect(item.reservedFor).toBeNull();
    expect(item.reservedUntil).toBeNull();
    expect(stored.restocked).toBe(true);
    expect(stateGuard.transitionItemWithManager).toHaveBeenCalledWith(
      expect.anything(),
      ITEM,
      { type: 'RETURN_TO_INVENTORY', actor: { type: 'USER', userId: USER } },
    );
  });

  it('rejects a refund above the open proceeds and a restock inside a sold bundle', async () => {
    const { service } = harness();
    await expect(
      service.recordRefund(USER, SALE, { kind: 'partial', amountEur: 50 }, { type: 'USER', userId: USER }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const bundled = harness({ bundles: [{ id: 'bundle-1' }] });
    await expect(
      bundled.service.recordRefund(
        USER,
        SALE,
        { kind: 'full', amountEur: 40, restock: true },
        { type: 'USER', userId: USER },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(bundled.stateGuard.transitionItemWithManager).not.toHaveBeenCalled();
  });

  it('stores an edited fee and shipping cost as actual', async () => {
    const { service, stored, item } = harness();
    const view = await service.updateCosts(USER, SALE, { feeEur: 3.2, shippingEur: 6.5 });
    expect(view.feeEur).toBe(3.2);
    expect(view.shippingEur).toBe(6.5);
    expect(view.feeSource).toBe('actual');
    expect(view.shippingSource).toBe('actual');
    expect(stored.feeSource).toBe('actual');
    expect(item.saleFeeEur).toBe(3.2);
    expect(item.saleShippingEur).toBe(6.5);
    expect(view.netProfitEur).toBe(15.3);
  });
});
