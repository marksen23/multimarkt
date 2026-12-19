import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { DataSource } from 'typeorm';
import { ItemEntity, ItemPhotoEntity } from '../../infrastructure/database/entities';
import { ProductAnalysisService } from './product-analysis.service';
import { ProductAnalysisQueueService } from './product-analysis-queue.service';

describe('ProductAnalysisQueueService', () => {
  let items: ItemEntity[];
  let photos: ItemPhotoEntity[];
  let queue: { add: jest.Mock; getJob: jest.Mock };
  let productAnalysis: { analyze: jest.Mock };
  let service: ProductAnalysisQueueService;

  beforeEach(() => {
    items = [
      {
        id: 'item-1',
        status: 'ANALYZING',
        analysisStatus: 'queued',
        analysisError: null,
        analysisHint: 'Bosch',
      } as ItemEntity,
    ];
    photos = [
      {
        id: 'photo-1',
        itemId: 'item-1',
        url: '/uploads/a.jpg',
        sortOrder: 0,
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
      } as ItemPhotoEntity,
    ];
    queue = { add: jest.fn().mockResolvedValue(undefined), getJob: jest.fn().mockResolvedValue(null) };
    productAnalysis = { analyze: jest.fn().mockResolvedValue({ id: 'item-1', status: 'REVIEW_REQUIRED' }) };
    const manager = {
      findOneBy: jest.fn(async (entity: unknown, where: { id: string }) => {
        if (entity === ItemEntity) return items.find((item) => item.id === where.id) ?? null;
        return null;
      }),
      find: jest.fn(async (entity: unknown, options: { where: { itemId: string } }) => {
        if (entity === ItemPhotoEntity) return photos.filter((photo) => photo.itemId === options.where.itemId);
        return [];
      }),
      update: jest.fn(async (_entity: unknown, where: { id: string }, patch: Partial<ItemEntity>) => {
        const item = items.find((row) => row.id === where.id);
        if (item) Object.assign(item, patch);
      }),
    };
    service = new ProductAnalysisQueueService(
      { manager } as unknown as DataSource,
      queue as unknown as Queue,
      productAnalysis as unknown as ProductAnalysisService,
      { get: () => undefined } as unknown as ConfigService,
    );
  });

  it('enqueues Gemini without waiting for the model', async () => {
    await service.enqueue('item-1', 'Bosch');
    expect(queue.add).toHaveBeenCalledWith(
      'analyze',
      { itemId: 'item-1', hint: 'Bosch' },
      expect.objectContaining({ jobId: 'product-analysis-item-1', attempts: 3 }),
    );
    expect(items[0].analysisStatus).toBe('queued');
    expect(productAnalysis.analyze).not.toHaveBeenCalled();
  });

  it('marks the item ready after a successful job', async () => {
    await service.runJob('item-1', 'Bosch');
    expect(productAnalysis.analyze).toHaveBeenCalled();
    expect(items[0].analysisStatus).toBe('ready');
  });

  it('keeps a failed item and records the error on the last attempt path', async () => {
    productAnalysis.analyze.mockRejectedValue(new Error('Gemini weg'));
    await expect(service.runJob('item-1')).rejects.toThrow('Gemini weg');
    await service.markFailed('item-1', 'Gemini weg');
    expect(items[0].analysisStatus).toBe('failed');
    expect(items[0].analysisError).toBe('Gemini weg');
    expect(items[0].status).toBe('ANALYZING');
  });

  it('requeues a failed analysis for retry', async () => {
    items[0].analysisStatus = 'failed';
    items[0].analysisError = 'Gemini weg';
    await service.enqueue('item-1', 'Bosch');
    expect(items[0].analysisStatus).toBe('queued');
    expect(items[0].analysisError).toBeNull();
    expect(queue.add).toHaveBeenCalled();
  });

  it('marks enqueue failures without dropping the item', async () => {
    queue.add.mockRejectedValue(new Error('redis down'));
    await service.enqueue('item-1');
    expect(items[0].analysisStatus).toBe('failed');
    expect(items[0].id).toBe('item-1');
  });
});
