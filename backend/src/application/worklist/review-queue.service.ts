import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  ReviewQueueKind,
  analysisStatusLabel,
  classifyReviewItem,
  reviewQueueRank,
} from '../../domain/analysis/analysis-status';
import { coverThumbnailUrl } from '../../domain/photo/publishable-photo';
import { ItemEntity, ItemPhotoEntity } from '../../infrastructure/database/entities';
import { ListingSummary, ListingSummaryService } from '../listing/listing-summary.service';

export interface ReviewQueueEntry {
  kind: ReviewQueueKind;
  analysisStatus: string | null;
  analysisError: string | null;
  statusLabel: string;
  item: ItemEntity;
  listings: ListingSummary[];
  thumbnailUrl: string | null;
}

export interface ReviewQueueView {
  entries: ReviewQueueEntry[];
  counts: Record<ReviewQueueKind, number>;
}

/**
 * „Zu prüfen“ auf Heute: fehlgeschlagene und laufende Analysen plus
 * Artikel, die auf Zustand, Preis oder Inserat warten.
 */
@Injectable()
export class ReviewQueueService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly listingSummary: ListingSummaryService,
  ) {}

  async forUser(userId: string): Promise<ReviewQueueView> {
    const items = await this.dataSource.manager.find(ItemEntity, {
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    const classified = items
      .map((item) => ({ item, kind: classifyReviewItem(item) }))
      .filter((row): row is { item: ItemEntity; kind: ReviewQueueKind } => row.kind != null);

    classified.sort((a, b) => {
      const rank = reviewQueueRank(a.kind) - reviewQueueRank(b.kind);
      if (rank !== 0) return rank;
      return b.item.createdAt.getTime() - a.item.createdAt.getTime();
    });

    const itemIds = classified.map((row) => row.item.id);
    const listingsByItem = await this.listingSummary.forItemIds(itemIds);
    const thumbnailByItem = await this.thumbnailsFor(itemIds);

    const counts: Record<ReviewQueueKind, number> = {
      failed: 0,
      running: 0,
      review: 0,
      listing: 0,
    };

    const entries = classified.map(({ item, kind }) => {
      counts[kind] += 1;
      return {
        kind,
        analysisStatus: item.analysisStatus,
        analysisError: item.analysisError,
        statusLabel: analysisStatusLabel(
          item.analysisStatus as 'queued' | 'running' | 'ready' | 'failed' | null,
          item.status,
        ),
        item,
        listings: listingsByItem.get(item.id) ?? [],
        thumbnailUrl: thumbnailByItem.get(item.id) ?? null,
      };
    });

    return { entries, counts };
  }

  private async thumbnailsFor(itemIds: string[]): Promise<Map<string, string>> {
    if (itemIds.length === 0) return new Map();
    const photos = await this.dataSource.manager
      .createQueryBuilder(ItemPhotoEntity, 'p')
      .where('p.item_id IN (:...itemIds)', { itemIds })
      .getMany();
    return coverThumbnailUrl(photos);
  }
}
