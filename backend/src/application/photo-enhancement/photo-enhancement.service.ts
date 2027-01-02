import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { DataSource, In } from 'typeorm';
import { PHOTO_TIP_PROVIDER, PhotoTipProvider } from '../../domain/ai/photo-tip-provider.interface';
import { enhanceListingPhoto } from '../../domain/photo/enhance-photo';
import { PhotoTip } from '../../domain/photo/photo-enhancement.types';
import { coverScore, heuristicTips } from '../../domain/photo/photo-tips';
import { comparePhotoOrder } from '../../domain/photo/publishable-photo';
import { STORAGE_PROVIDER, StorageProvider } from '../../domain/storage/storage-provider.interface';
import { ItemEntity, ItemPhotoEntity, MarketplaceProjectionEntity } from '../../infrastructure/database/entities';
import { PHOTO_ENHANCEMENT_QUEUE } from '../../infrastructure/queue/queue-names';

const FAILED_MESSAGE = 'Die Verbesserung ist fehlgeschlagen. Das Original bleibt erhalten.';

/**
 * Legt die Verbesserung in BullMQ ab und schreibt das Ergebnis als zweite
 * Datei. Der Upload selbst wartet nicht auf sharp oder Gemini.
 */
@Injectable()
export class PhotoEnhancementService {
  private readonly logger = new Logger(PhotoEnhancementService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @InjectQueue(PHOTO_ENHANCEMENT_QUEUE) private readonly queue: Queue,
    @Inject(PHOTO_TIP_PROVIDER) private readonly tips: PhotoTipProvider,
    private readonly config: ConfigService,
  ) {}

  async enqueue(photoIds: string[]): Promise<void> {
    if (photoIds.length === 0) return;
    if (!this.enhancementEnabled()) {
      await this.dataSource.manager.update(
        ItemPhotoEntity,
        { id: In(photoIds) },
        { enhancementStatus: 'skipped' },
      );
      return;
    }
    for (const photoId of photoIds) {
      await this.enqueueOne(photoId);
    }
  }

  async enhancePhoto(photoId: string): Promise<void> {
    const photo = await this.dataSource.manager.findOneBy(ItemPhotoEntity, { id: photoId });
    if (!photo) return;
    if (!this.enhancementEnabled()) {
      photo.enhancementStatus = 'skipped';
      await this.dataSource.manager.save(photo);
      return;
    }

    await this.dataSource.manager.update(
      ItemPhotoEntity,
      { id: photoId },
      { enhancementStatus: 'processing', enhancementError: null },
    );

    const original = await this.storage.read(photo.storageKey);
    const siblings = await this.photosForItem(photo.itemId);
    const isCover = siblings[0]?.id === photo.id;
    const result = await enhanceListingPhoto(original, {
      whiteBackground: isCover && this.whiteBackgroundEnabled(),
    });
    const stored = await this.storage.upload({
      buffer: result.buffer,
      mimeType: result.mimeType,
      originalName: `enhanced-${photo.id}.jpg`,
    });
    const previousKey = photo.enhancedStorageKey;
    const tips = await this.tipsFor(original, photo.storageKey, result.capture);

    // Nur die eigenen Felder: Reihenfolge und Zuordnung können sich inzwischen
    // geändert haben, und ein gelöschtes Foto darf nicht wieder auftauchen.
    const { affected } = await this.dataSource.manager.update(
      ItemPhotoEntity,
      { id: photoId },
      {
        enhancedUrl: stored.url,
        enhancedStorageKey: stored.key,
        enhancementStatus: 'ready',
        enhancementError: null,
        tips,
        coverScore: coverScore(result.capture),
      },
    );
    if (affected === 0) {
      await this.deleteFile(stored.key);
      return;
    }

    if (previousKey && previousKey !== stored.key) await this.deleteFile(previousKey);
    await this.refreshCoverSuggestion(photo.itemId);
  }

  async markFailed(photoId: string): Promise<void> {
    await this.dataSource.manager.update(
      ItemPhotoEntity,
      { id: photoId },
      { enhancementStatus: 'failed', enhancementError: FAILED_MESSAGE },
    );
  }

  async markRetry(photoId: string): Promise<void> {
    await this.dataSource.manager.update(
      ItemPhotoEntity,
      { id: photoId },
      { enhancementStatus: 'pending', enhancementError: null },
    );
  }

  async makeCover(itemId: string, photoId: string): Promise<ItemPhotoEntity[]> {
    const photos = await this.photosForItem(itemId);
    if (!photos.some((photo) => photo.id === photoId)) throw new NotFoundException('Das Foto gibt es nicht mehr.');
    return this.applyOrder(photos, [photoId, ...photos.map((photo) => photo.id).filter((id) => id !== photoId)]);
  }

  /** Legt die Reihenfolge fest. Sie gilt für Galerie, ZIP, Teilen und eBay. */
  async reorder(itemId: string, photoIds: string[]): Promise<ItemPhotoEntity[]> {
    const photos = await this.photosForItem(itemId);
    const known = new Set(photos.map((photo) => photo.id));
    if (photoIds.length !== photos.length || new Set(photoIds).size !== photos.length || !photoIds.every((id) => known.has(id))) {
      throw new ConflictException('Die Fotos haben sich inzwischen geändert. Lade die Seite neu.');
    }
    return this.applyOrder(photos, photoIds);
  }

  /** Löscht ein Foto mit beiden Dateien. Das nächste Foto rückt als Titelbild nach. */
  async remove(itemId: string, photoId: string): Promise<ItemPhotoEntity[]> {
    const photos = await this.photosForItem(itemId);
    const photo = photos.find((candidate) => candidate.id === photoId);
    if (!photo) throw new NotFoundException('Das Foto gibt es nicht mehr.');
    if (photos.length === 1) {
      throw new ConflictException('Ein Foto muss bleiben. Füge zuerst ein anderes hinzu.');
    }
    const item = await this.dataSource.manager.findOneBy(ItemEntity, { id: itemId });
    if (item?.status === 'ANALYZING' || item?.analysisStatus === 'queued' || item?.analysisStatus === 'running') {
      throw new ConflictException('Die Fotos werden gerade analysiert. Lösche das Foto danach.');
    }
    // eBay bekommt die Fotos als Adresse. Ob dort eine Kopie liegt, ist nicht gesichert.
    const liveOnEbay = await this.dataSource.manager.countBy(MarketplaceProjectionEntity, {
      marketplaceId: 'EBAY',
      status: In(['PUBLISHING', 'ONLINE', 'CANCEL_PENDING']),
      canonicalListing: { itemId },
    });
    if (liveOnEbay > 0) {
      throw new ConflictException('Der Artikel ist auf eBay online, und die Anzeige nutzt dieses Foto. Beende sie zuerst.');
    }

    await this.dataSource.manager.delete(ItemPhotoEntity, { id: photoId });
    await this.deleteFile(photo.storageKey);
    if (photo.enhancedStorageKey) await this.deleteFile(photo.enhancedStorageKey);

    const remaining = photos.filter((candidate) => candidate.id !== photoId);
    if (photos[0].id === photoId) await this.renewCovers(remaining, [remaining[0].id]);
    else await this.refreshCoverSuggestion(itemId);
    return this.photosForItem(itemId);
  }

  private async applyOrder(photos: ItemPhotoEntity[], photoIds: string[]): Promise<ItemPhotoEntity[]> {
    const ordered = photoIds.map((id) => photos.find((photo) => photo.id === id)!);
    for (const [index, photo] of ordered.entries()) {
      photo.sortOrder = index;
      await this.dataSource.manager.update(ItemPhotoEntity, { id: photo.id }, { sortOrder: index });
    }
    if (ordered[0].id !== photos[0].id) await this.renewCovers(ordered, [ordered[0].id, photos[0].id]);
    return ordered;
  }

  /** Nur das Titelbild bekommt den weißen Hintergrund. Nach einem Wechsel werden die betroffenen Fotos neu gerechnet. */
  private async renewCovers(photos: ItemPhotoEntity[], changedIds: string[]): Promise<void> {
    for (const photo of photos) {
      photo.suggestedCover = false;
      const patch: Partial<ItemPhotoEntity> = { suggestedCover: false };
      if (changedIds.includes(photo.id)) {
        Object.assign(patch, { enhancementStatus: 'pending', enhancementError: null });
        Object.assign(photo, patch);
      }
      await this.dataSource.manager.update(ItemPhotoEntity, { id: photo.id }, patch);
    }
    await this.enqueue(changedIds);
  }

  private async deleteFile(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (error) {
      this.logger.warn(`Fotodatei bleibt liegen: ${(error as Error).message}`);
    }
  }

  private async tipsFor(
    original: Buffer,
    storageKey: string,
    capture: Parameters<typeof heuristicTips>[0],
  ): Promise<PhotoTip[]> {
    const pixel = heuristicTips(capture);
    if (pixel.length === 0 || !this.tips.available) return pixel;
    try {
      const text = await this.tips.advise({
        buffer: original,
        mimeType: mimeFromKey(storageKey),
        issues: pixel.map((tip) => tip.code),
      });
      if (!text) return pixel;
      return pixel.map((tip) => ({ ...tip, message: text, source: 'gemini' as const }));
    } catch (error) {
      this.logger.warn(`Foto-Tipp ausgelassen: ${(error as Error).message}`);
      return pixel;
    }
  }

  private async refreshCoverSuggestion(itemId: string): Promise<void> {
    const photos = await this.photosForItem(itemId);
    const ranked = photos.filter((photo) => photo.enhancementStatus === 'ready' && photo.coverScore != null);
    let suggestedId: string | null = null;
    if (ranked.length >= 2 && photos[0]) {
      const best = ranked
        .slice()
        .sort((a, b) => (b.coverScore ?? 0) - (a.coverScore ?? 0) || a.sortOrder - b.sortOrder)[0];
      const cover = photos[0];
      if (best.id !== cover.id && (best.coverScore ?? 0) > (cover.coverScore ?? 0) + 0.05) {
        suggestedId = best.id;
      }
    }
    for (const photo of photos) {
      const suggested = photo.id === suggestedId;
      if (photo.suggestedCover !== suggested) {
        await this.dataSource.manager.update(ItemPhotoEntity, { id: photo.id }, { suggestedCover: suggested });
      }
    }
  }

  private async photosForItem(itemId: string): Promise<ItemPhotoEntity[]> {
    const photos = await this.dataSource.manager.find(ItemPhotoEntity, { where: { itemId } });
    photos.sort(comparePhotoOrder);
    return photos;
  }

  private async enqueueOne(photoId: string): Promise<void> {
    const jobId = `photo-enhance-${photoId}`;
    try {
      const existing = await this.queue.getJob(jobId);
      if (existing) {
        const state = await existing.getState();
        if (state === 'active') {
          await this.queue.add(
            'enhance',
            { photoId },
            {
              delay: 4_000,
              jobId: `${jobId}-follow-${Date.now()}`,
              attempts: 3,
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
        'enhance',
        { photoId },
        {
          jobId,
          attempts: 3,
          backoff: { type: 'exponential', delay: 2_000 },
          removeOnComplete: true,
          removeOnFail: 50,
        },
      );
    } catch (error) {
      this.logger.error(`Foto ${photoId} konnte nicht eingeplant werden: ${(error as Error).message}`);
      await this.markFailed(photoId);
    }
  }

  private enhancementEnabled(): boolean {
    return !isOff(this.config.get<string>('PHOTO_ENHANCEMENT_ENABLED'));
  }

  private whiteBackgroundEnabled(): boolean {
    return !isOff(this.config.get<string>('PHOTO_COVER_WHITE_BACKGROUND'));
  }
}

function isOff(raw: string | undefined): boolean {
  if (raw == null || raw === '') return false;
  return ['0', 'false', 'off', 'no'].includes(raw.toLowerCase());
}

function mimeFromKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.heic')) return 'image/heic';
  return 'image/jpeg';
}
