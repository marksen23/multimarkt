import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, type QueryDeepPartialEntity } from 'typeorm';
import type { ActorContext } from '../../domain/actor-context';
import {
  classifyLiveOffer,
  mergeOfferMeta,
  offerSyncSummary,
  type EndedOfferStatus,
  type LiveEbayOffer,
  type OfferSyncAction,
} from '../../domain/ebay/offer-sync';
import { EbaySellException } from '../../domain/errors/ebay-sell.exception';
import { InvalidStateTransitionException } from '../../domain/errors/state-transition.errors';
import { roundMoney } from '../../domain/pricing/expected-margin';
import { CanonicalListingEntity, MarketplaceProjectionEntity } from '../../infrastructure/database/entities';
import { EbayInventoryOfferClient } from '../../marketplaces/ebay/ebay-inventory-offer.client';
import { ebayErrorText, EbaySetupService } from '../ebay/ebay-setup.service';
import { JobRunRecorder } from '../ops-status/job-run.recorder';
import { StateGuardService } from '../state-guard/state-guard.service';
import { EBAY_OFFER_SYNC_JOB_KEY } from './ebay-offer-sync.scheduler';

const SYSTEM: ActorContext = { type: 'SYSTEM' };

export interface EbayOfferSyncResult {
  status: 'synced' | 'not_connected';
  message: string;
  checked: number;
  unchanged: number;
  priceAdjusted: number;
  ended: number;
  skipped: number;
}

interface OnlineOfferRow {
  projectionId: string;
  listingId: string;
  externalPlatformId: string | null;
  publishMeta: Record<string, unknown>;
  sellingPrice: number;
}

/**
 * Gleicht online geschaltete eBay-Angebote mit Sell Inventory ab.
 * Ein beendetes Angebot verlässt ONLINE, ohne den Artikel zu löschen
 * und ohne einen Verkauf anzulegen. Der Preis in der App folgt eBay.
 */
@Injectable()
export class EbayOfferSyncService {
  private readonly logger = new Logger(EbayOfferSyncService.name);

  constructor(
    private readonly ebay: EbaySetupService,
    private readonly offers: EbayInventoryOfferClient,
    private readonly runs: JobRunRecorder,
    private readonly stateGuard: StateGuardService,
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async run(): Promise<EbayOfferSyncResult> {
    const startedAt = new Date();
    try {
      const result = await this.sync(startedAt);
      await this.runs.record({
        jobKey: EBAY_OFFER_SYNC_JOB_KEY,
        status: 'succeeded',
        startedAt,
        finishedAt: new Date(),
        error: null,
      });
      return result;
    } catch (error) {
      await this.runs.record({
        jobKey: EBAY_OFFER_SYNC_JOB_KEY,
        status: 'failed',
        startedAt,
        finishedAt: new Date(),
        error: ebayErrorText(error),
      });
      throw error;
    }
  }

  private async sync(now: Date): Promise<EbayOfferSyncResult> {
    const access = await this.ebay.prepareInventoryAccess();
    if (access.kind === 'not_connected') {
      return result(false, { checked: 0, unchanged: 0, priceAdjusted: 0, ended: 0, skipped: 0 });
    }
    const rows = await this.onlineOffers(this.userId());
    const counts = { checked: 0, unchanged: 0, priceAdjusted: 0, ended: 0, skipped: 0 };
    const problems: string[] = [];
    for (const row of rows) {
      const key = lookupKey(row);
      if (!key) {
        counts.skipped += 1;
        continue;
      }
      counts.checked += 1;
      let action: OfferSyncAction;
      let offer: LiveEbayOffer | null = null;
      try {
        const read = await this.offers.readOffer(access.env, key);
        if (read.kind === 'error') {
          if (read.status === 401 || read.status === 403) {
            throw new EbaySellException(read.message, { status: read.status }, read.status === 401);
          }
          problems.push(read.message);
          continue;
        }
        offer = read.kind === 'found' ? read.offer : null;
        action = classifyLiveOffer({
          found: read.kind === 'found',
          offer,
          storedPriceEur: row.sellingPrice,
        });
      } catch (error) {
        if (error instanceof EbaySellException) throw error;
        problems.push(ebayErrorText(error));
        continue;
      }
      const applied = await this.apply(row, action, offer, now);
      if (applied === 'price') counts.priceAdjusted += 1;
      else if (applied === 'ended') counts.ended += 1;
      else if (applied === 'unchanged') counts.unchanged += 1;
      else counts.skipped += 1;
    }
    if (problems.length > 0) {
      const head = problems[0];
      throw new EbaySellException(
        problems.length === 1 ? head : `${problems.length} Angebote konnten nicht abgeglichen werden. ${head}`,
      );
    }
    return result(true, counts);
  }

  private async apply(
    row: OnlineOfferRow,
    action: OfferSyncAction,
    offer: LiveEbayOffer | null,
    now: Date,
  ): Promise<'unchanged' | 'price' | 'ended' | 'skipped'> {
    if (action.type === 'ended') return (await this.applyEnded(row, action.externalStatus, offer, now)) ? 'ended' : 'skipped';
    if (action.type === 'price') return this.applyPrice(row, action.priceEur, offer, now);
    return (await this.touchActive(row, offer, now, false)) ? 'unchanged' : 'skipped';
  }

  /**
   * `update` statt `save`: die Arbeitsliste liest `updated_at` als
   * „online seit“. Ein Abgleich darf diese Uhr nicht vorstellen.
   */
  private async touchActive(
    row: OnlineOfferRow,
    offer: LiveEbayOffer | null,
    now: Date,
    priceAdjusted: boolean,
  ): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const projection = await this.lockOnline(manager, row.projectionId);
      if (!projection) return false;
      await manager.update(
        MarketplaceProjectionEntity,
        { id: projection.id, status: 'ONLINE' },
        {
          externalStatus: 'ACTIVE',
          lastSyncedAt: now,
          priceAdjusted,
          publishMeta: asMeta(mergeOfferMeta(projection.publishMeta, offer ?? emptyOffer())),
        },
      );
      return true;
    });
  }

  private async applyPrice(
    row: OnlineOfferRow,
    price: number,
    offer: LiveEbayOffer | null,
    now: Date,
  ): Promise<'price' | 'unchanged' | 'skipped'> {
    return this.dataSource.transaction(async (manager) => {
      const projection = await this.lockOnline(manager, row.projectionId);
      if (!projection) return 'skipped';
      const listing = await manager.findOne(CanonicalListingEntity, {
        where: { id: row.listingId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!listing) return 'skipped';
      const previous = roundMoney(Number(listing.sellingPrice));
      const next = roundMoney(price);
      const meta = mergeOfferMeta(projection.publishMeta, offer ?? emptyOffer());
      if (Math.abs(previous - next) <= 0.009) {
        await manager.update(
          MarketplaceProjectionEntity,
          { id: projection.id, status: 'ONLINE' },
          { externalStatus: 'ACTIVE', lastSyncedAt: now, priceAdjusted: false, publishMeta: asMeta(meta) },
        );
        return 'unchanged';
      }
      await manager.update(CanonicalListingEntity, { id: listing.id }, { sellingPrice: next });
      await manager.update(
        MarketplaceProjectionEntity,
        { id: projection.id, status: 'ONLINE' },
        {
          suggestedPrice: next,
          externalStatus: 'ACTIVE',
          lastSyncedAt: now,
          priceAdjusted: true,
          publishMeta: asMeta(meta),
        },
      );
      return 'price';
    });
  }

  private async applyEnded(
    row: OnlineOfferRow,
    externalStatus: EndedOfferStatus,
    offer: LiveEbayOffer | null,
    now: Date,
  ): Promise<boolean> {
    try {
      await this.stateGuard.transitionProjection(row.projectionId, {
        type: 'CANCEL_PENDING_TRIGGERED',
        actor: SYSTEM,
      });
      await this.stateGuard.transitionProjection(row.projectionId, {
        type: 'CONFIRM_CANCELLATION',
        actor: SYSTEM,
      });
    } catch (error) {
      if (error instanceof InvalidStateTransitionException || error instanceof NotFoundException) {
        this.logger.warn(`eBay-Angebot ${row.projectionId} nicht als beendet markiert: ${error.message}`);
        return false;
      }
      throw error;
    }
    await this.dataSource.transaction(async (manager) => {
      const projection = await manager.findOne(MarketplaceProjectionEntity, { where: { id: row.projectionId } });
      if (!projection) return;
      await manager.update(
        MarketplaceProjectionEntity,
        { id: projection.id },
        {
          externalStatus,
          lastSyncedAt: now,
          priceAdjusted: false,
          publishMeta: asMeta(mergeOfferMeta(projection.publishMeta, offer ?? emptyOffer())),
        },
      );
    });
    return true;
  }

  private async lockOnline(manager: EntityManager, projectionId: string): Promise<MarketplaceProjectionEntity | null> {
    const projection = await manager.findOne(MarketplaceProjectionEntity, {
      where: { id: projectionId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!projection || projection.status !== 'ONLINE') return null;
    return projection;
  }

  private async onlineOffers(userId: string): Promise<OnlineOfferRow[]> {
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `
        SELECT p.id, p.external_platform_id, p.publish_meta,
               l.id AS listing_id, l.selling_price
        FROM marketplace_projections p
        INNER JOIN canonical_listings l ON l.id = p.canonical_listing_id
        WHERE p.marketplace_id = 'EBAY' AND p.status = 'ONLINE' AND l.user_id = $1
      `,
      [userId],
    );
    return rows.map((row) => ({
      projectionId: String(row.id),
      listingId: String(row.listing_id),
      externalPlatformId: text(row.external_platform_id),
      publishMeta: metaOf(row.publish_meta),
      sellingPrice: numberOf(row.selling_price) ?? 0,
    }));
  }

  private userId(): string {
    const id = this.config.get<string>('APP_USER_ID')?.trim();
    if (!id) {
      throw new BadRequestException('APP_USER_ID fehlt. Die eBay-Verbindung hängt an dem einen Nutzer.');
    }
    return id;
  }
}

function asMeta(meta: Record<string, unknown>): QueryDeepPartialEntity<Record<string, unknown>> {
  return meta as QueryDeepPartialEntity<Record<string, unknown>>;
}

function result(
  connected: boolean,
  counts: Pick<EbayOfferSyncResult, 'checked' | 'unchanged' | 'priceAdjusted' | 'ended' | 'skipped'>,
): EbayOfferSyncResult {
  return {
    status: connected ? 'synced' : 'not_connected',
    message: offerSyncSummary({ connected, ...counts }),
    ...counts,
  };
}

function lookupKey(row: OnlineOfferRow): { offerId: string | null; sku: string | null } | null {
  if (row.externalPlatformId?.startsWith('ebay-mock-')) return null;
  const offerId = text(row.publishMeta.offerId);
  const sku = text(row.publishMeta.sku);
  if (!offerId && !sku) return null;
  return { offerId, sku };
}

function emptyOffer(): LiveEbayOffer {
  return {
    offerId: null,
    sku: null,
    status: null,
    listingStatus: null,
    listingId: null,
    priceEur: null,
    currency: null,
  };
}

function metaOf(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function numberOf(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}
