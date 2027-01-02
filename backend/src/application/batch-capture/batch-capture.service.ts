import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ActorContext } from '../../domain/actor-context';
import { roundMoney } from '../../domain/pricing/expected-margin';
import { STORAGE_PROVIDER, StorageProvider } from '../../domain/storage/storage-provider.interface';
import { ItemEntity, ItemPhotoEntity } from '../../infrastructure/database/entities';
import { PhotoEnhancementService } from '../photo-enhancement/photo-enhancement.service';
import { ProductAnalysisQueueService } from '../product-analysis/product-analysis-queue.service';
import { StateGuardService } from '../state-guard/state-guard.service';

export interface BatchCaptureInput {
  title?: string | null;
  hint?: string | null;
  purchasePriceEur?: number | null;
  storageLocation?: string | null;
}

export interface UploadedPhoto {
  buffer: Buffer;
  mimeType: string;
  originalName: string;
}

/**
 * Serienerfassung: Artikel anlegen, Fotos speichern, Analyse einplanen.
 * Die HTTP-Antwort wartet nicht auf Gemini.
 */
@Injectable()
export class BatchCaptureService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly stateGuard: StateGuardService,
    private readonly photoEnhancement: PhotoEnhancementService,
    private readonly analysisQueue: ProductAnalysisQueueService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async capture(
    actor: ActorContext,
    files: UploadedPhoto[],
    input: BatchCaptureInput = {},
  ): Promise<ItemEntity> {
    if (!files.length) {
      throw new BadRequestException('Mindestens ein Foto ist nötig.');
    }

    const item = await this.dataSource.manager.save(ItemEntity, {
      userId: actor.userId!,
      title: blankToNull(input.title),
      status: 'NEW',
      purchasePriceEur:
        input.purchasePriceEur == null || Number.isNaN(input.purchasePriceEur)
          ? null
          : roundMoney(input.purchasePriceEur),
      storageLocation: blankToNull(input.storageLocation),
      analysisHint: blankToNull(input.hint)?.slice(0, 200) ?? null,
      analysisStatus: 'queued',
      listingFieldsManual: [],
    });

    await this.stateGuard.transitionItem(item.id, { type: 'UPLOAD_PHOTO', actor });

    const uploaded = await Promise.all(
      files.map((file) =>
        this.storage.upload({
          buffer: file.buffer,
          mimeType: file.mimeType,
          originalName: file.originalName,
        }),
      ),
    );

    const saved = await this.dataSource.manager.save(
      ItemPhotoEntity,
      uploaded.map((file, index) => ({
        itemId: item.id,
        url: file.url,
        storageKey: file.key,
        shot: null,
        sortOrder: index,
        enhancementStatus: 'pending' as const,
        preferEnhanced: true,
        tips: [],
        suggestedCover: false,
      })),
    );
    await this.photoEnhancement.enqueue(saved.map((photo) => photo.id));
    await this.analysisQueue.enqueue(item.id, input.hint);

    return this.dataSource.manager.findOneByOrFail(ItemEntity, { id: item.id });
  }

  async retry(itemId: string, actor: ActorContext): Promise<ItemEntity> {
    const item = await this.dataSource.manager.findOneBy(ItemEntity, { id: itemId });
    if (!item) throw new NotFoundException('Den Artikel gibt es nicht mehr.');
    if (item.userId !== actor.userId) throw new NotFoundException('Den Artikel gibt es nicht mehr.');

    const photos = await this.dataSource.manager.find(ItemPhotoEntity, { where: { itemId } });
    if (photos.length === 0) {
      throw new BadRequestException('Keine Fotos vorhanden für die Analyse.');
    }

    if (item.status === 'NEW') {
      await this.stateGuard.transitionItem(itemId, { type: 'UPLOAD_PHOTO', actor });
    } else if (item.status !== 'ANALYZING') {
      throw new BadRequestException(
        `Erneut analysieren geht nur, solange die Analyse fehlgeschlagen oder noch nicht fertig ist (aktuell: ${item.status}).`,
      );
    }

    await this.analysisQueue.enqueue(itemId, item.analysisHint);
    return this.dataSource.manager.findOneByOrFail(ItemEntity, { id: itemId });
  }
}

function blankToNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
