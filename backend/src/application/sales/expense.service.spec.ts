import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Between, Repository } from 'typeorm';
import { ExpenseEntity } from '../../infrastructure/database/entities';
import { ExpenseService } from './expense.service';

const input = { spentOn: '2026-11-12', amountEur: 12.5, category: 'packaging' as const, note: '  Kartons ' };

describe('ExpenseService', () => {
  function setup() {
    const repository = {
      find: jest.fn(async () => []),
      findOneBy: jest.fn(async (): Promise<unknown> => null),
      create: jest.fn((value: object) => value),
      save: jest.fn(async (value: object) => ({ id: 'expense-1', ...value })),
      delete: jest.fn(async () => ({ affected: 0 })),
    };
    return { repository, service: new ExpenseService(repository as unknown as Repository<ExpenseEntity>) };
  }

  it('limits the list to the user and the period', async () => {
    const { repository, service } = setup();
    await service.list('user-1', { from: '2026-11-01', to: '2026-11-30' });
    await service.list('user-1', { from: null, to: null });
    expect(repository.find).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ where: { userId: 'user-1', spentOn: Between('2026-11-01', '2026-11-30') } }),
    );
    expect(repository.find).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: { userId: 'user-1' } }));
  });

  it('stores a trimmed note and turns an empty one into null', async () => {
    const { service } = setup();
    expect((await service.create('user-1', input)).note).toBe('Kartons');
    expect((await service.create('user-1', { ...input, note: '  ' })).note).toBeNull();
  });

  it('rejects impossible and future days', async () => {
    const { repository, service } = setup();
    for (const spentOn of ['2026-02-30', '2999-01-01']) {
      await expect(service.create('user-1', { ...input, spentOn })).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('changes and deletes only the expenses of the user', async () => {
    const { repository, service } = setup();
    await expect(service.update('user-2', 'expense-1', input)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove('user-2', 'expense-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.findOneBy).toHaveBeenCalledWith({ id: 'expense-1', userId: 'user-2' });
    expect(repository.delete).toHaveBeenCalledWith({ id: 'expense-1', userId: 'user-2' });
    expect(repository.save).not.toHaveBeenCalled();
  });
});
