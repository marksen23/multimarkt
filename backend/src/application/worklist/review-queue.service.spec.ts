import { DataSource } from 'typeorm';
import { ItemEntity } from '../../infrastructure/database/entities';
import { ListingSummaryService } from '../listing/listing-summary.service';
import { ReviewQueueService } from './review-queue.service';

describe('ReviewQueueService', () => {
  it('returns failed, running, review and listing items for Heute', async () => {
    const items = [
      item('a', 'ANALYZING', 'failed', '2026-12-19T10:00:00.000Z'),
      item('b', 'ANALYZING', 'running', '2026-12-19T11:00:00.000Z'),
      item('c', 'REVIEW_REQUIRED', 'ready', '2026-12-19T12:00:00.000Z'),
      item('d', 'READY', 'ready', '2026-12-19T13:00:00.000Z'),
      item('e', 'LISTED', 'ready', '2026-12-19T14:00:00.000Z'),
    ];
    const dataSource = {
      manager: {
        find: jest.fn().mockResolvedValue(items),
        createQueryBuilder: jest.fn(() => ({
          where: jest.fn().mockReturnThis(),
          getMany: jest.fn().mockResolvedValue([]),
        })),
      },
    } as unknown as DataSource;
    const listingSummary = { forItemIds: jest.fn().mockResolvedValue(new Map()) } as unknown as ListingSummaryService;
    const service = new ReviewQueueService(dataSource, listingSummary);

    const view = await service.forUser('user-1');
    expect(view.entries.map((entry) => entry.item.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(view.counts).toEqual({ failed: 1, running: 1, review: 1, listing: 1 });
    expect(view.entries[0].statusLabel).toBe('Fehler');
    expect(view.entries[2].kind).toBe('review');
  });
});

function item(
  id: string,
  status: ItemEntity['status'],
  analysisStatus: string,
  createdAt: string,
): ItemEntity {
  return {
    id,
    userId: 'user-1',
    status,
    analysisStatus,
    analysisError: analysisStatus === 'failed' ? 'Gemini weg' : null,
    createdAt: new Date(createdAt),
    updatedAt: new Date(createdAt),
  } as ItemEntity;
}
