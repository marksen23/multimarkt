import { DataSource } from 'typeorm';
import { StorageProvider } from '../../domain/storage/storage-provider.interface';
import { ItemEntity, ItemPhotoEntity } from '../../infrastructure/database/entities';
import { PhotoEnhancementService } from '../photo-enhancement/photo-enhancement.service';
import { ProductAnalysisQueueService } from '../product-analysis/product-analysis-queue.service';
import { StateGuardService } from '../state-guard/state-guard.service';
import { BatchCaptureService } from './batch-capture.service';

describe('BatchCaptureService', () => {
  const actor = { type: 'USER' as const, userId: 'user-1' };
  let items: ItemEntity[];
  let photos: ItemPhotoEntity[];
  let stateGuard: { transitionItem: jest.Mock };
  let photoEnhancement: { enqueue: jest.Mock };
  let analysisQueue: { enqueue: jest.Mock };
  let storage: { upload: jest.Mock };
  let service: BatchCaptureService;

  beforeEach(() => {
    items = [];
    photos = [];
    stateGuard = {
      transitionItem: jest.fn(async (id: string) => {
        const item = items.find((row) => row.id === id)!;
        item.status = 'ANALYZING';
        return item;
      }),
    };
    photoEnhancement = { enqueue: jest.fn().mockResolvedValue(undefined) };
    analysisQueue = { enqueue: jest.fn().mockResolvedValue(undefined) };
    storage = {
      upload: jest.fn().mockResolvedValue({ url: '/uploads/a.jpg', key: 'a.jpg' }),
    };
    const manager = {
      save: jest.fn(async (entity: unknown, value: unknown) => {
        if (entity === ItemEntity) {
          const row = { id: 'item-1', createdAt: new Date(), ...(value as object) } as ItemEntity;
          items.push(row);
          return row;
        }
        if (entity !== ItemPhotoEntity) return value;
        const rows = (value as Partial<ItemPhotoEntity>[]).map((photo, index) => ({
          id: `photo-${index + 1}`,
          createdAt: new Date(),
          ...photo,
        })) as ItemPhotoEntity[];
        photos.push(...rows);
        return rows;
      }),
      findOneByOrFail: jest.fn(async (_entity: unknown, where: { id: string }) => items.find((item) => item.id === where.id)),
      findOneBy: jest.fn(async (_entity: unknown, where: { id: string }) => items.find((item) => item.id === where.id) ?? null),
      find: jest.fn(async () => photos),
    };
    service = new BatchCaptureService(
      { manager } as unknown as DataSource,
      stateGuard as unknown as StateGuardService,
      photoEnhancement as unknown as PhotoEnhancementService,
      analysisQueue as unknown as ProductAnalysisQueueService,
      storage as unknown as StorageProvider,
    );
  });

  it('creates the item, stores photos and enqueues analysis without calling Gemini', async () => {
    const item = await service.capture(
      actor,
      [{ buffer: Buffer.from('img'), mimeType: 'image/jpeg', originalName: 'a.jpg' }],
      { hint: 'Bosch', purchasePriceEur: 12.5, title: 'Bohrer', storageLocation: ' Regal 2, Kiste B ' },
    );
    expect(item.status).toBe('ANALYZING');
    expect(item.purchasePriceEur).toBe(12.5);
    expect(item.storageLocation).toBe('Regal 2, Kiste B');
    expect(analysisQueue.enqueue).toHaveBeenCalledWith('item-1', 'Bosch');
    expect(photoEnhancement.enqueue).toHaveBeenCalledWith(['photo-1']);
    expect(storage.upload).toHaveBeenCalled();
  });

  it('retries a failed analysis without creating a second item', async () => {
    items.push({
      id: 'item-1',
      userId: 'user-1',
      status: 'ANALYZING',
      analysisHint: 'Bosch',
      analysisStatus: 'failed',
    } as ItemEntity);
    photos.push({ id: 'photo-1', itemId: 'item-1' } as ItemPhotoEntity);
    const item = await service.retry('item-1', actor);
    expect(item.id).toBe('item-1');
    expect(analysisQueue.enqueue).toHaveBeenCalledWith('item-1', 'Bosch');
    expect(items).toHaveLength(1);
  });
});
