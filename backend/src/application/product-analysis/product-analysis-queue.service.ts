import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectDataSource } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { DataSource } from 'typeorm';
import { ItemEntity, ItemPhotoEntity } from '../../infrastructure/database/entities';
import { PRODUCT_ANALYSIS_QUEUE } from '../../infrastructure/queue/queue-names';
import { ProductAnalysisService } from './product-analysis.service';

export interface ProductAnalysisJob {
  itemId: string;
  hint?: string | null;
}

const FAILED_MESSAGE = 'Die Analyse ist fehlgeschlagen. Der Artikel bleibt erhalten.';

/**
 * Legt die Gemini-Analyse in BullMQ ab. Der Upload wartet nicht auf das Modell.
 */
@Injectable()
export class ProductAnalysisQueueService {
  private readonly logger = new Logger(ProductAnalysisQueueService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectQueue(PRODUCT_ANALYSIS_QUEUE) private readonly queue: Queue<ProductAnalysisJob>,
    private readonly productAnalysis: ProductAnalysisService,
    private readonly config: ConfigService,
  ) {}

  attempts(): number {
    const raw = Number(this.config.get<string>('PRODUCT_ANALYSIS_ATTEMPTS'));
    if (!Number.isFinite(raw) || raw < 1) return 3;
    return Math.min(8, Math.floor(raw));
  }

  async enqueue(itemId: string, hint?: string | null): Promise<void> {
    await this.dataSource.manager.update(
      ItemEntity,
      { id: itemId },
      {
        analysisStatus: 'queued',
        analysisError: null,
        analysisHint: hint?.trim() ? hint.trim().slice(0, 200) : null,
      },
    );
    const jobId = `product-analysis-${itemId}`;
    try {
      const existing = await this.queue.getJob(jobId);
      if (existing) {
        const state = await existing.getState();
        if (state === 'active') {
          await this.queue.add(
            'analyze',
            { itemId, hint: hint ?? null },
            {
              delay: 4_000,
              jobId: `${jobId}-follow-${Date.now()}`,
              attempts: this.attempts(),
              backoff: { type: 'exponential', delay: 2_000 },
              removeOnComplete: true,
              removeOnFail: 50,
            },
          );
          return;
        }
        await existing.remove();
      }
      await this.queue.add(
        'analyze',
        { itemId, hint: hint ?? null },
        {
          jobId,
          attempts: this.attempts(),
          backoff: { type: 'exponential', delay: 2_000 },
          removeOnComplete: true,
          removeOnFail: 50,
        },
      );
    } catch (error) {
      this.logger.error(`Analyse ${itemId} konnte nicht eingeplant werden: ${(error as Error).message}`);
      await this.markFailed(itemId, FAILED_MESSAGE);
    }
  }

  async runJob(itemId: string, hint?: string | null): Promise<void> {
    const item = await this.dataSource.manager.findOneBy(ItemEntity, { id: itemId });
    if (!item) return;
    if (item.status !== 'ANALYZING') {
      if (item.status === 'REVIEW_REQUIRED' || item.status === 'READY') {
        await this.markReady(itemId);
      }
      return;
    }

    await this.dataSource.manager.update(
      ItemEntity,
      { id: itemId },
      { analysisStatus: 'running', analysisError: null },
    );

    const photos = await this.dataSource.manager.find(ItemPhotoEntity, { where: { itemId } });
    photos.sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime());
    if (photos.length === 0) {
      throw new NotFoundException(`Keine Fotos für die Analyse von ${itemId}`);
    }

    await this.productAnalysis.analyze(
      itemId,
      photos.map((photo) => photo.url),
      { type: 'SYSTEM' },
      { hint: hint ?? item.analysisHint },
    );
    await this.markReady(itemId);
  }

  async markReady(itemId: string): Promise<void> {
    await this.dataSource.manager.update(
      ItemEntity,
      { id: itemId },
      { analysisStatus: 'ready', analysisError: null },
    );
  }

  async markFailed(itemId: string, message?: string): Promise<void> {
    await this.dataSource.manager.update(
      ItemEntity,
      { id: itemId },
      { analysisStatus: 'failed', analysisError: message?.trim() || FAILED_MESSAGE },
    );
  }

  async markRetry(itemId: string): Promise<void> {
    await this.dataSource.manager.update(
      ItemEntity,
      { id: itemId },
      { analysisStatus: 'queued', analysisError: null },
    );
  }
}
