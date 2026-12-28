import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ebaySellGaps } from '../../domain/listing/ebay-sell-readiness';
import { EbaySetupService } from '../ebay/ebay-setup.service';
import {
  AttentionCard,
  decideManualDrop,
  DEFAULT_MARKDOWN_RETRY_MS,
  manualSkipMessage,
  marketplaceLabel,
} from '../../domain/pricing/markdown-plan';
import { ItemEntity } from '../../infrastructure/database/entities';
import { PriceRecommendationService } from '../pricing/price-recommendation.service';
import { EbayOfferPriceUpdater } from './ebay-offer-price';
import { type ManualDropResult, runManualDrop, runMarkdownItem } from './markdown-run';
import {
  ItemMarkdownInput,
  ItemMarkdownView,
  MarkdownSettingsView,
  MarkdownTaskView,
  TaskActionResult,
  TypeOrmMarkdownStore,
} from './markdown.store';

/**
 * Automatische Preissenkung und Wiedervorlage.
 * Der Takt kommt aus BullMQ. Dieser Service ändert keinen Preis,
 * wenn der Artikel nicht mehr LISTED ist.
 */
export interface ManualDropPreview {
  itemId: string;
  title: string | null;
  currentPrice: number | null;
  /** Null, wenn die Senkung nichts tut. Dann steht der Grund in `reason`. */
  nextPrice: number | null;
  reachedFloor: boolean;
  /** Portale, auf denen der Verkäufer den Preis selbst ändert. */
  manualPortals: string[];
  reason: string | null;
}

@Injectable()
export class MarkdownService {
  private readonly logger = new Logger(MarkdownService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly prices: PriceRecommendationService,
    private readonly ebay: EbayOfferPriceUpdater,
    private readonly ebaySetup: EbaySetupService,
    private readonly config: ConfigService,
  ) {}

  settings(userId: string): Promise<MarkdownSettingsView> {
    return this.store().settings(userId);
  }

  saveSettings(userId: string, input: MarkdownSettingsView): Promise<MarkdownSettingsView> {
    return this.store().saveSettings(userId, input);
  }

  forItem(userId: string, itemId: string, now = new Date()): Promise<ItemMarkdownView> {
    return this.store().view(userId, itemId, now);
  }

  async savePlan(userId: string, itemId: string, input: ItemMarkdownInput, now = new Date()): Promise<ItemMarkdownView> {
    await this.store().savePlan(userId, itemId, input);
    return this.forItem(userId, itemId, now);
  }

  attention(userId: string, now = new Date()): Promise<AttentionCard[]> {
    return this.store().attention(userId, now);
  }

  tasks(userId: string): Promise<MarkdownTaskView[]> {
    return this.store().openTasks(userId);
  }

  confirmTask(userId: string, taskId: string, now = new Date()): Promise<TaskActionResult> {
    return this.dataSource.transaction((manager) => this.store(manager).confirm(userId, taskId, now));
  }

  dismissTask(userId: string, taskId: string, now = new Date()): Promise<TaskActionResult> {
    return this.store().dismiss(userId, taskId, now);
  }

  /** Was eine Senkung um `percent` bei jedem Artikel täte. Ändert nichts. */
  async previewDrop(userId: string, itemIds: string[], percent: number, now = new Date()): Promise<ManualDropPreview[]> {
    const options = { now, ebayApiConfigured: await this.ebayApiConfigured() };
    const store = this.store();
    const previews: ManualDropPreview[] = [];
    for (const itemId of itemIds) {
      const state = await store.read(itemId);
      if (!state || state.userId !== userId) continue;
      const decision = decideManualDrop(state, percent, options);
      const drop = decision.type === 'drop' ? decision : null;
      previews.push({
        itemId,
        title: state.title,
        currentPrice: state.currentPrice,
        nextPrice: drop?.nextPrice ?? null,
        reachedFloor: drop?.reachedFloor ?? false,
        manualPortals: drop?.manual.map((task) => marketplaceLabel(task.marketplaceId)) ?? [],
        reason: decision.type === 'skip' ? manualSkipMessage(decision.reason) : null,
      });
    }
    return previews;
  }

  /** Senkt einen Artikel sofort. `seenPrice` ist der Preis aus der Vorschau. */
  async dropNow(userId: string, itemId: string, percent: number, seenPrice: number): Promise<ManualDropResult> {
    const options = { now: new Date(), ebayApiConfigured: await this.ebayApiConfigured() };
    const result = await this.dataSource.transaction((manager) =>
      runManualDrop(this.store(manager), this.ebay, { itemId, userId, percent, seenPrice }, options),
    );
    if (!result) throw new NotFoundException('Artikel nicht gefunden.');
    return result;
  }

  async runDue(now = new Date()): Promise<void> {
    const items = await this.dataSource.manager.find(ItemEntity, {
      where: { status: 'LISTED' },
      select: { id: true },
    });
    for (const item of items) {
      try {
        await this.runItem(item.id, now);
      } catch (error) {
        this.logger.error(`Preissenkung für ${item.id} fehlgeschlagen: ${(error as Error).message}`);
      }
    }
  }

  async runItem(itemId: string, now = new Date()): Promise<void> {
    const options = {
      now,
      retryMs: this.retryMs(),
      ebayApiConfigured: await this.ebayApiConfigured(),
    };
    await this.dataSource.transaction((manager) =>
      runMarkdownItem(this.store(manager), this.ebay, itemId, options),
    );
  }

  private async ebayApiConfigured(): Promise<boolean> {
    return ebaySellGaps(await this.ebaySetup.resolve()).length === 0;
  }

  private store(manager = this.dataSource.manager): TypeOrmMarkdownStore {
    return new TypeOrmMarkdownStore(manager, this.prices);
  }

  private retryMs(): number {
    const raw = Number(this.config.get('MARKDOWN_RETRY_MS', DEFAULT_MARKDOWN_RETRY_MS));
    return Number.isFinite(raw) && raw >= 60_000 ? raw : DEFAULT_MARKDOWN_RETRY_MS;
  }
}
