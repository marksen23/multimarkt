import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ItemEntity } from '../../infrastructure/database/entities';
import { HandoverService } from './handover.service';

const USER = 'user-1';
const NOW = new Date('2026-12-27T10:00:00.000Z');

function item(id: string, patch: Partial<ItemEntity> = {}): ItemEntity {
  return {
    id,
    userId: USER,
    status: 'SOLD',
    handoverStatus: 'open',
    handedOverAt: null,
    trackingNumber: null,
    ...patch,
  } as ItemEntity;
}

function harness(items: ItemEntity[], siblings: string[] = []) {
  const manager = {
    query: jest.fn(async () => siblings.map((id) => ({ id }))),
    find: jest.fn(async () => items),
    save: jest.fn(async (value: unknown) => value),
  };
  return new HandoverService({
    manager,
    transaction: async (fn: (m: EntityManager) => Promise<unknown>) => fn(manager as unknown as EntityManager),
  } as unknown as DataSource);
}

describe('HandoverService.update', () => {
  it('marks a sold item as shipped with date and tracking number', async () => {
    const row = item('a');
    await harness([row]).update(USER, 'a', { status: 'shipped', trackingNumber: ' 0034 ' }, NOW);
    expect(row).toMatchObject({ handoverStatus: 'shipped', handedOverAt: NOW, trackingNumber: '0034' });
  });

  it('keeps the shipping date when only the tracking number changes', async () => {
    const shippedAt = new Date('2026-12-20T10:00:00.000Z');
    const row = item('a', { handoverStatus: 'shipped', handedOverAt: shippedAt });
    await harness([row]).update(USER, 'a', { status: 'shipped', trackingNumber: '0034' }, NOW);
    expect(row).toMatchObject({ handedOverAt: shippedAt, trackingNumber: '0034' });
  });

  it('keeps the tracking number when the field is missing and clears it on undo', async () => {
    const row = item('a', { handoverStatus: 'shipped', handedOverAt: NOW, trackingNumber: '0034' });
    const service = harness([row]);
    await service.update(USER, 'a', { status: 'shipped' }, NOW);
    expect(row.trackingNumber).toBe('0034');
    await service.update(USER, 'a', { status: 'open' }, NOW);
    expect(row).toMatchObject({ handoverStatus: 'open', handedOverAt: null, trackingNumber: null });
  });

  it('covers every item of a sold bundle', async () => {
    const rows = [item('a'), item('b')];
    const result = await harness(rows, ['a', 'b']).update(USER, 'a', { status: 'picked_up' }, NOW);
    expect(result.itemIds).toEqual(['a', 'b']);
    expect(rows.map((row) => row.handoverStatus)).toEqual(['picked_up', 'picked_up']);
  });

  it('rejects unsold and unknown items', async () => {
    await expect(
      harness([item('a', { status: 'LISTED' })]).update(USER, 'a', { status: 'shipped' }, NOW),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(harness([]).update(USER, 'a', { status: 'shipped' }, NOW)).rejects.toBeInstanceOf(NotFoundException);
  });
});
