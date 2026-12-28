import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ItemEntity } from '../../infrastructure/database/entities';
import { RECEIPTS_PER_OWNER, ReceiptService } from './receipt.service';

const upload = { buffer: Buffer.from('%PDF-1.4'), originalname: 'bon.pdf' };

describe('ReceiptService', () => {
  function setup({ known = true, count = 0 } = {}) {
    const repository = {
      find: jest.fn(async () => []),
      findOne: jest.fn(async () => null),
      countBy: jest.fn(async () => count),
      create: jest.fn((value: object) => value),
      save: jest.fn(async (value: object) => ({ id: 'receipt-1', createdAt: new Date(0), ...value })),
      delete: jest.fn(async () => ({ affected: 0 })),
    };
    const existsBy = jest.fn(async () => known);
    const dataSource = { manager: { existsBy }, getRepository: () => repository } as unknown as DataSource;
    return { repository, existsBy, service: new ReceiptService(dataSource) };
  }

  it('stores the file at the article and never returns its content', async () => {
    const { repository, existsBy, service } = setup();
    const view = await service.add('user-1', { itemId: 'item-1' }, upload);
    expect(existsBy).toHaveBeenCalledWith(ItemEntity, { id: 'item-1', userId: 'user-1' });
    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1', itemId: 'item-1', expenseId: null, sizeBytes: 8 }),
    );
    expect(view).not.toHaveProperty('content');
  });

  it('needs exactly one owner', async () => {
    const { service } = setup();
    await expect(service.list('user-1', {})).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.add('user-1', { itemId: 'a', expenseId: 'b' }, upload)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a foreign owner and a full one', async () => {
    const foreign = setup({ known: false });
    await expect(foreign.service.add('user-2', { expenseId: 'e' }, upload)).rejects.toBeInstanceOf(NotFoundException);
    const full = setup({ count: RECEIPTS_PER_OWNER });
    await expect(full.service.add('user-1', { expenseId: 'e' }, upload)).rejects.toBeInstanceOf(BadRequestException);
    expect(full.repository.save).not.toHaveBeenCalled();
  });

  it('opens and deletes only the receipts of the user', async () => {
    const { repository, service } = setup();
    await expect(service.file('user-2', 'receipt-1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove('user-2', 'receipt-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'receipt-1', userId: 'user-2' } }));
    expect(repository.delete).toHaveBeenCalledWith({ id: 'receipt-1', userId: 'user-2' });
  });
});
