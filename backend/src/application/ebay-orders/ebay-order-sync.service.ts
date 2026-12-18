import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { ebayLineKey, planDetectedSales, type EbayListingCandidate, type NormalizedEbayLine } from '../../domain/ebay/ebay-order-match';
import { EBAY_FULFILLMENT_SCOPE_NOTICE } from '../../domain/ebay/fulfillment-scope';
import { orderSyncWindow, readEbayOrderSyncSettings } from '../../domain/ebay/order-sync-settings';
import { EbayFulfillmentScopeError } from '../../domain/errors/ebay-fulfillment-scope.error';
import { InvalidStateTransitionException } from '../../domain/errors/state-transition.errors';
import { channelFeeEur, channelFeesFromUser } from '../../domain/pricing/channel-fees';
import { berlinIsoDate } from '../../domain/sales/recent-weeks';
import { resolveSaleDate, saleInstant } from '../../domain/sales/sale-date';
import {
  CanonicalListingEntity,
  DetectedEbaySaleEntity,
  ItemEntity,
  MarketplaceProjectionEntity,
  UserEntity,
  type DetectedEbaySaleStatus,
} from '../../infrastructure/database/entities';
import { EbayFulfillmentClient } from '../../marketplaces/ebay/ebay-fulfillment.client';
import { ebayErrorText, EbaySetupService } from '../ebay/ebay-setup.service';
import { JobRunRecorder } from '../ops-status/job-run.recorder';
import { SaleIngestionService, type EvaluateSaleOutcome } from '../sale-conflict/sale-ingestion.service';
import { SaleCloseoutService } from '../sales/sale-closeout.service';
import { EBAY_ORDER_SYNC_JOB_KEY } from './ebay-order-sync.scheduler';

export interface DetectedSaleView {
  id: string;
  status: DetectedEbaySaleStatus;
  itemId: string | null;
  itemTitle: string | null;
  projectionId: string | null;
  ebayOrderId: string;
  ebayLineItemId: string;
  salePriceEur: number;
  shippingEur: number | null;
  marketplaceFeeEur: number | null;
  paidEur: number | null;
  currency: string;
  soldAt: string;
  soldOn: string;
  buyer: string | null;
  title: string | null;
  sku: string | null;
  listingId: string | null;
}

export interface EbayOrderSyncResult {
  status: 'synced' | 'not_connected' | 'missing_scope';
  message: string;
  created: number;
  matched: number;
  unmatched: number;
  skipped: number;
}

export interface ConfirmDetectedSaleInput {
  proceedsEur?: number;
  portal?: string;
  feeEur?: number;
  shippingEur?: number;
  feeSource?: 'estimated' | 'actual' | null;
  shippingSource?: 'estimated' | 'actual' | null;
  buyerShippingEur?: number | null;
  paymentMethod?: string | null;
  soldOn?: string | null;
  buyer?: string | null;
  notes?: string | null;
}

@Injectable()
export class EbayOrderSyncService {
  private readonly logger = new Logger(EbayOrderSyncService.name);

  constructor(
    private readonly ebay: EbaySetupService,
    private readonly fulfillment: EbayFulfillmentClient,
    private readonly sales: SaleIngestionService,
    private readonly closeout: SaleCloseoutService,
    private readonly runs: JobRunRecorder,
    private readonly config: ConfigService,
    @InjectRepository(DetectedEbaySaleEntity) private readonly detected: Repository<DetectedEbaySaleEntity>,
    @InjectRepository(MarketplaceProjectionEntity) private readonly projections: Repository<MarketplaceProjectionEntity>,
    @InjectRepository(CanonicalListingEntity) private readonly listings: Repository<CanonicalListingEntity>,
    @InjectRepository(ItemEntity) private readonly items: Repository<ItemEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async run(options?: { force?: boolean }): Promise<EbayOrderSyncResult> {
    const startedAt = new Date();
    try {
      const result = await this.sync(options?.force === true, startedAt);
      await this.runs.record({
        jobKey: EBAY_ORDER_SYNC_JOB_KEY,
        status: 'succeeded',
        startedAt,
        finishedAt: new Date(),
        error: null,
      });
      return result;
    } catch (error) {
      await this.runs.record({
        jobKey: EBAY_ORDER_SYNC_JOB_KEY,
        status: 'failed',
        startedAt,
        finishedAt: new Date(),
        error: ebayErrorText(error),
      });
      throw error;
    }
  }

  async listOpen(): Promise<{ pending: DetectedSaleView[]; unmatched: DetectedSaleView[] }> {
    const userId = this.userId();
    const rows = await this.detected.find({
      where: { userId, status: In(['pending', 'unmatched']) },
      order: { soldAt: 'DESC' },
    });
    const titles = await this.itemTitles(rows);
    const views = rows.map((row) => toView(row, titles.get(row.itemId ?? '') ?? null));
    return {
      pending: views.filter((view) => view.status === 'pending'),
      unmatched: views.filter((view) => view.status === 'unmatched'),
    };
  }

  /**
   * Dieselbe Verkaufsmeldung wie der Knopf „Verkauft“: stabil über die
   * eBay-Position, danach die bestehende Auswertung inklusive Konflikt.
   */
  async confirm(id: string, input: ConfirmDetectedSaleInput = {}): Promise<{ outcome: EvaluateSaleOutcome; itemId: string | null }> {
    const sale = await this.requireSale(id);
    if (sale.status === 'confirmed') {
      return { outcome: 'ALREADY_RESOLVED', itemId: sale.itemId };
    }
    if (sale.status !== 'pending' || !sale.projectionId) {
      throw new BadRequestException('Dieser Vorschlag ist keinem Artikel zugeordnet.');
    }
    const projection = await this.projections.findOneBy({ id: sale.projectionId });
    if (!projection) throw new NotFoundException('Die eBay-Karte gibt es nicht mehr.');
    if (projection.status !== 'ONLINE') {
      throw new InvalidStateTransitionException('Nur eine online geschaltete Karte kann als verkauft gemeldet werden.', {
        projectionId: projection.id,
        currentState: projection.status,
      });
    }
    const listing = await this.listings.findOneBy({ id: projection.canonicalListingId });
    if (!listing) throw new NotFoundException('Das Listing gibt es nicht mehr.');

    const proceeds = input.proceedsEur ?? sale.salePriceEur;
    if (!(proceeds > 0)) throw new BadRequestException('Der Verkaufspreis fehlt.');
    const resolvedDate = resolveSaleDate(input.soldOn?.trim() ? input.soldOn : berlinIsoDate(sale.soldAt), new Date());
    if (!resolvedDate.ok) throw new BadRequestException(resolvedDate.message);
    const soldOn = resolvedDate.date;
    const reportedAt = saleInstant(soldOn);

    await this.sales.reportSale({
      projectionId: projection.id,
      externalEventId: `ebay:${sale.ebayOrderId}:${sale.ebayLineItemId}`,
      reportedPrice: proceeds,
      reportedAt,
    });
    const outcome = listing.itemId
      ? await this.sales.evaluateItemSaleOutcome(listing.itemId)
      : await this.sales.evaluateBundleSaleOutcome(listing.bundleId!);

    if (outcome === 'SOLD' || outcome === 'ALREADY_RESOLVED') {
      const user = await this.users.findOneBy({ id: sale.userId });
      const marketplaceFee = positiveFee(sale.marketplaceFeeEur);
      const fee = input.feeEur ?? marketplaceFee ?? channelFeeEur(proceeds, channelFeesFromUser(user).EBAY);
      const feeSource =
        input.feeSource ?? (input.feeEur != null || marketplaceFee != null ? 'actual' : 'estimated');
      await this.closeout.recordForListingProjection(projection.id, {
        proceedsEur: proceeds,
        portal: input.portal?.trim() || 'eBay',
        feeEur: fee,
        feeSource,
        shippingEur: input.shippingEur ?? sale.shippingEur ?? 0,
        shippingSource: input.shippingSource ?? (input.shippingEur != null ? 'actual' : 'estimated'),
        buyerShippingEur: input.buyerShippingEur !== undefined ? input.buyerShippingEur : sale.shippingEur,
        paymentMethod: input.paymentMethod ?? null,
        soldOn,
        buyer: input.buyer !== undefined ? input.buyer : sale.buyer,
        notes: input.notes ?? null,
      });
    }
    if (outcome === 'NO_REPORTS') {
      throw new BadRequestException('Der Verkauf wurde nicht erfasst.');
    }
    sale.status = 'confirmed';
    await this.detected.save(sale);
    return { outcome, itemId: listing.itemId };
  }

  async dismiss(id: string): Promise<DetectedSaleView> {
    const sale = await this.requireSale(id);
    if (sale.status === 'confirmed') {
      throw new BadRequestException('Der Verkauf ist schon bestätigt.');
    }
    if (sale.status !== 'dismissed') {
      sale.status = 'dismissed';
      await this.detected.save(sale);
    }
    const titles = await this.itemTitles([sale]);
    return toView(sale, titles.get(sale.itemId ?? '') ?? null);
  }

  private async sync(force: boolean, now: Date): Promise<EbayOrderSyncResult> {
    const access = await this.ebay.prepareOrderAccess(force);
    if (access.kind === 'not_connected') {
      return result('not_connected', 'eBay ist nicht verbunden.', 0, 0, 0, 0);
    }
    if (access.kind === 'missing_scope') {
      return result('missing_scope', EBAY_FULFILLMENT_SCOPE_NOTICE, 0, 0, 0, 0);
    }
    const settings = readEbayOrderSyncSettings(process.env);
    const window = orderSyncWindow(settings, now);
    let lines: NormalizedEbayLine[];
    try {
      lines = await this.fulfillment.listOrders({
        environment: access.environment,
        accessToken: access.accessToken,
        from: window.from,
        to: window.to,
      });
    } catch (error) {
      if (error instanceof EbayFulfillmentScopeError) {
        await this.ebay.rememberFulfillmentScope('missing');
        return result('missing_scope', EBAY_FULFILLMENT_SCOPE_NOTICE, 0, 0, 0, 0);
      }
      throw error;
    }
    const userId = this.userId();
    const [candidates, known] = await Promise.all([this.catalog(userId), this.knownKeys(userId)]);
    const planned = planDetectedSales({ lines, candidates, existingKeys: known });
    const created = await this.insertNew(userId, planned.rows);
    const matched = planned.rows.filter((row) => row.status === 'pending').length;
    const unmatched = planned.rows.filter((row) => row.status === 'unmatched').length;
    if (unmatched > 0) {
      this.logger.log(`eBay-Bestellabgleich: ${unmatched} ohne passende Anzeige.`);
    }
    const message =
      created === 0
        ? 'Keine neuen Bestellungen.'
        : `${created} ${created === 1 ? 'neue Bestellung' : 'neue Bestellungen'}, ${matched} davon mit Artikel.`;
    return result('synced', message, created, matched, unmatched, planned.skipped);
  }

  private async catalog(userId: string): Promise<EbayListingCandidate[]> {
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `
        SELECT p.id, p.status, p.external_platform_id, p.publish_meta, l.item_id
        FROM marketplace_projections p
        INNER JOIN canonical_listings l ON l.id = p.canonical_listing_id
        WHERE p.marketplace_id = 'EBAY' AND l.user_id = $1
      `,
      [userId],
    );
    return rows.map((row) => {
      const meta = row.publish_meta && typeof row.publish_meta === 'object' ? (row.publish_meta as Record<string, unknown>) : {};
      return {
        projectionId: String(row.id),
        itemId: row.item_id == null ? null : String(row.item_id),
        status: String(row.status),
        externalPlatformId: text(row.external_platform_id),
        sku: text(meta.sku),
        offerId: text(meta.offerId),
        listingId: text(meta.listingId),
      };
    });
  }

  private async knownKeys(userId: string): Promise<Set<string>> {
    const rows = await this.detected.find({
      where: { userId },
      select: { id: true, ebayOrderId: true, ebayLineItemId: true },
    });
    return new Set(rows.map((row) => ebayLineKey(row.ebayOrderId, row.ebayLineItemId)));
  }

  private async insertNew(userId: string, rows: ReturnType<typeof planDetectedSales>['rows']): Promise<number> {
    if (rows.length === 0) return 0;
    const inserted = await this.detected
      .createQueryBuilder()
      .insert()
      .into(DetectedEbaySaleEntity)
      .values(
        rows.map((row) => ({
          userId,
          ebayOrderId: row.ebayOrderId,
          ebayLineItemId: row.ebayLineItemId,
          projectionId: row.projectionId,
          itemId: row.itemId,
          status: row.status,
          salePriceEur: row.salePriceEur,
          shippingEur: row.shippingEur,
          marketplaceFeeEur: row.marketplaceFeeEur,
          paidEur: row.paidEur,
          currency: row.currency,
          soldAt: row.soldAt,
          buyer: row.buyer,
          title: row.title,
          sku: row.sku,
          listingId: row.listingId,
        })),
      )
      .orIgnore()
      .returning('id')
      .execute();
    return Array.isArray(inserted.raw) ? inserted.raw.length : 0;
  }

  private async requireSale(id: string): Promise<DetectedEbaySaleEntity> {
    const sale = await this.detected.findOneBy({ id, userId: this.userId() });
    if (!sale) throw new NotFoundException('Den Vorschlag gibt es nicht.');
    return sale;
  }

  private async itemTitles(rows: Array<{ itemId: string | null }>): Promise<Map<string, string>> {
    const ids = [...new Set(rows.map((row) => row.itemId).filter((id): id is string => Boolean(id)))];
    if (ids.length === 0) return new Map();
    const items = await this.items.find({ where: { id: In(ids) }, select: { id: true, title: true } });
    return new Map(items.map((item) => [item.id, item.title ?? '']));
  }

  private userId(): string {
    const id = this.config.get<string>('APP_USER_ID')?.trim();
    if (!id) {
      throw new BadRequestException('APP_USER_ID fehlt. Die eBay-Verbindung hängt an dem einen Nutzer.');
    }
    return id;
  }
}

function result(
  status: EbayOrderSyncResult['status'],
  message: string,
  created: number,
  matched: number,
  unmatched: number,
  skipped: number,
): EbayOrderSyncResult {
  return { status, message, created, matched, unmatched, skipped };
}

function toView(row: DetectedEbaySaleEntity, itemTitle: string | null): DetectedSaleView {
  return {
    id: row.id,
    status: row.status,
    itemId: row.itemId,
    itemTitle,
    projectionId: row.projectionId,
    ebayOrderId: row.ebayOrderId,
    ebayLineItemId: row.ebayLineItemId,
    salePriceEur: row.salePriceEur,
    shippingEur: row.shippingEur,
    marketplaceFeeEur: row.marketplaceFeeEur,
    paidEur: row.paidEur,
    currency: row.currency,
    soldAt: row.soldAt.toISOString(),
    soldOn: berlinIsoDate(row.soldAt),
    buyer: row.buyer,
    title: row.title,
    sku: row.sku,
    listingId: row.listingId,
  };
}

function positiveFee(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value) || value < 0) return null;
  return value;
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
