import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import {
  ANKAUF_WATCH_LIMIT,
  WATCH_MISSING_KEYS_MESSAGE,
  WATCH_SEARCH_PROVIDER,
  watchErrorMessage,
  type AnkaufWatchOfferView,
  type AnkaufWatchView,
  type WatchCriteria,
  type WatchSearchProvider,
} from '../../domain/ankauf/watch';
import { MarketSearchError } from '../../domain/pricing/market-search-error';
import { AnkaufWatchEntity, AnkaufWatchOfferEntity } from '../../infrastructure/database/entities';

const FORGET_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class AnkaufWatchService {
  private readonly logger = new Logger(AnkaufWatchService.name);

  constructor(
    @Inject(WATCH_SEARCH_PROVIDER) private readonly provider: WatchSearchProvider,
    @InjectRepository(AnkaufWatchEntity) private readonly watches: Repository<AnkaufWatchEntity>,
    @InjectRepository(AnkaufWatchOfferEntity) private readonly offers: Repository<AnkaufWatchOfferEntity>,
  ) {}

  async list(userId: string): Promise<AnkaufWatchView[]> {
    const rows = await this.watches.find({ where: { userId }, order: { createdAt: 'DESC' } });
    return Promise.all(rows.map((row) => this.toView(row)));
  }

  /** Der erste Lauf folgt sofort. Was er findet, steht in der Liste, klingelt aber nicht. */
  async create(userId: string, input: WatchCriteria): Promise<AnkaufWatchView> {
    if (!this.provider.available()) throw new BadRequestException(WATCH_MISSING_KEYS_MESSAGE);
    const keywords = input.keywords.trim().replace(/\s+/g, ' ');
    if (!keywords) throw new BadRequestException('Der Suchbegriff fehlt.');
    if (input.minPriceEur !== null && input.minPriceEur >= input.maxPriceEur) {
      throw new BadRequestException('Der Mindestpreis muss unter dem Höchstpreis liegen.');
    }
    const existing = await this.watches.findBy({ userId });
    if (existing.some((row) => row.keywords.toLowerCase() === keywords.toLowerCase())) {
      throw new ConflictException('Für diesen Suchbegriff gibt es schon einen Suchauftrag.');
    }
    if (existing.length >= ANKAUF_WATCH_LIMIT) {
      throw new BadRequestException(`Mehr als ${ANKAUF_WATCH_LIMIT} Suchaufträge gehen nicht. Lösche zuerst einen.`);
    }
    const watch = await this.watches.save(
      this.watches.create({
        userId,
        keywords,
        minPriceEur: input.minPriceEur,
        maxPriceEur: input.maxPriceEur,
        lastCheckedAt: null,
        lastError: null,
      }),
    );
    await this.check(watch);
    return this.toView(watch);
  }

  async remove(userId: string, id: string): Promise<void> {
    const { affected } = await this.watches.delete({ id, userId });
    if (!affected) throw new NotFoundException('Diesen Suchauftrag gibt es nicht mehr.');
  }

  /** Nur Anzeigen, die der letzte Lauf noch gesehen hat. */
  async listOffers(userId: string, id: string): Promise<AnkaufWatchOfferView[]> {
    const watch = await this.watches.findOneBy({ id, userId });
    if (!watch) throw new NotFoundException('Diesen Suchauftrag gibt es nicht mehr.');
    if (!watch.lastCheckedAt) return [];
    const rows = await this.offers.find({
      where: { watchId: id, lastSeenAt: watch.lastCheckedAt },
      order: { createdAt: 'DESC', priceEur: 'ASC' },
      take: 50,
    });
    return rows.map((row) => ({
      id: row.id,
      listingId: row.listingId,
      title: row.title,
      priceEur: row.priceEur,
      shippingKnown: row.shippingKnown,
      url: row.url,
      condition: row.condition,
      foundAt: row.createdAt.toISOString(),
    }));
  }

  /** Ein Durchgang über alle Aufträge, nacheinander. */
  async checkAll(): Promise<void> {
    const rows = await this.watches.find({ order: { createdAt: 'ASC' } });
    for (const watch of rows) {
      const failure = await this.check(watch);
      // Fehlende Schlüssel oder ein erreichtes Limit treffen auch alle weiteren Abfragen.
      if (failure && failure !== 'UNAVAILABLE') {
        await this.watches.createQueryBuilder().update().set({ lastError: watchErrorMessage(failure) }).execute();
        return;
      }
    }
  }

  private async check(watch: AnkaufWatchEntity): Promise<MarketSearchError['code'] | null> {
    try {
      const found = await this.provider.findOffers(watch);
      const now = new Date();
      const announcedAt = watch.lastCheckedAt === null ? now : null;
      if (found.length > 0) {
        await this.offers
          .createQueryBuilder()
          .insert()
          .values(found.map((offer) => ({ ...offer, watchId: watch.id, lastSeenAt: now, announcedAt, createdAt: now })))
          .orUpdate(
            ['title', 'price_eur', 'shipping_known', 'url', 'condition', 'last_seen_at'],
            ['watch_id', 'listing_id'],
          )
          .execute();
      }
      watch.lastCheckedAt = now;
      watch.lastError = null;
      await this.watches.update(watch.id, { lastCheckedAt: now, lastError: null });
      await this.offers.delete({ watchId: watch.id, lastSeenAt: LessThan(new Date(now.getTime() - FORGET_AFTER_MS)) });
      return null;
    } catch (error) {
      const code = error instanceof MarketSearchError ? error.code : 'UNAVAILABLE';
      this.logger.warn(`Suchauftrag ${watch.id}: ${(error as Error).message}`);
      watch.lastError = watchErrorMessage(code);
      await this.watches.update(watch.id, { lastError: watch.lastError });
      return code;
    }
  }

  private async toView(row: AnkaufWatchEntity): Promise<AnkaufWatchView> {
    return {
      id: row.id,
      keywords: row.keywords,
      minPriceEur: row.minPriceEur,
      maxPriceEur: row.maxPriceEur,
      lastCheckedAt: row.lastCheckedAt?.toISOString() ?? null,
      lastError: row.lastError,
      offerCount: row.lastCheckedAt
        ? await this.offers.countBy({ watchId: row.id, lastSeenAt: row.lastCheckedAt })
        : 0,
    };
  }
}
