import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { ItemLifecycleState } from '../../domain/state-vocabulary';
import type { SalesPeriod } from '../../domain/sales/sales-period';
import { ItemAttributeEntity, ItemEntity } from '../../infrastructure/database/entities';
import { type ListingSummary, ListingSummaryService } from '../listing/listing-summary.service';
import { OpsStatusService } from '../ops-status/ops-status.service';
import { SalesOverviewService } from '../sales/sales-overview.service';
import { WorklistService } from '../worklist/worklist.service';

/**
 * Was ein KI-Assistent über den Lesezugang sieht. Jede Antwort zählt ihre
 * Felder einzeln auf, damit ein neues Feld an einer Entity nicht von selbst
 * nach außen geht. Käufernamen, Reservierungen und eigene Notizen fehlen
 * absichtlich.
 */
@Injectable()
export class ReadAccessService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly listings: ListingSummaryService,
    private readonly sales: SalesOverviewService,
    private readonly worklist: WorklistService,
    private readonly ops: OpsStatusService,
  ) {}

  async searchItems(userId: string, filter: { text?: string; status?: ItemLifecycleState; limit: number }) {
    const query = this.dataSource.manager
      .createQueryBuilder(ItemEntity, 'i')
      .where('i.userId = :userId', { userId })
      .orderBy('i.createdAt', 'DESC')
      .take(filter.limit);
    if (filter.status) query.andWhere('i.status = :status', { status: filter.status });
    const text = filter.text?.trim();
    if (text) query.andWhere('strpos(lower(i.title), lower(:text)) > 0', { text });
    const [items, total] = await query.getManyAndCount();
    const listings = await this.listings.forItemIds(items.map((item) => item.id));
    return { total, items: items.map((item) => itemView(item, listings.get(item.id) ?? [])) };
  }

  async item(userId: string, id: string) {
    const item = await this.dataSource.manager.findOneBy(ItemEntity, { id, userId });
    if (!item) return null;
    const attributes = await this.dataSource.manager.find(ItemAttributeEntity, { where: { itemId: id } });
    const listings = await this.listings.forItem(id);
    return {
      ...itemView(item, listings),
      descriptionText: listings[0]?.descriptionText ?? null,
      weightGrams: item.weightGrams,
      pickupOnly: item.pickupOnly,
      attributes: attributes.map((a) => ({ key: a.attributeKey, value: a.attributeValue, truthState: a.truthState })),
    };
  }

  async salesReport(userId: string, period: SalesPeriod) {
    const report = await this.sales.overview(userId, period);
    return {
      period: report.period,
      from: report.from,
      to: report.to,
      kpis: report.kpis,
      channels: report.channels,
      categories: report.categories,
      expensesTotalEur: report.expenses.totalEur,
      profitAfterExpensesEur: report.expenses.profitAfterExpensesEur,
      sales: report.items.map((row) => ({
        itemId: row.id,
        title: row.title,
        saleDate: row.saleDate,
        channel: row.channel,
        category: row.category,
        proceedsEur: row.proceedsEur,
        feeEur: row.feeEur,
        shippingEur: row.shippingEur,
        purchasePriceEur: row.purchasePriceEur,
        netProfitEur: row.netProfitEur,
      })),
    };
  }

  async openTasks(userId: string) {
    const view = await this.worklist.forUser(userId);
    return {
      groups: view.groups.map((group) => ({
        id: group.id,
        entries: group.entries.map((entry) =>
          entry.kind === 'item'
            ? { itemId: entry.item.id, title: entry.item.title, reason: entry.reason, staleDays: entry.staleDays }
            : { bundleId: entry.bundle.id, title: entry.bundle.title, reason: entry.reason, itemCount: entry.itemCount },
        ),
      })),
      handovers: view.handovers.map((entry) => ({
        bundleTitle: entry.bundleTitle,
        items: entry.parts.map((part) => ({
          itemId: part.itemId,
          title: part.title,
          storageLocation: part.storageLocation,
        })),
        portal: entry.portal,
        method: entry.method,
        soldOn: entry.soldOn,
      })),
    };
  }

  async systemStatus() {
    const status = await this.ops.status();
    return {
      checkedAt: status.checkedAt,
      commit: status.commit,
      dependencies: status.dependencies,
      ebay: { connected: status.ebay.connected, health: status.ebay.health },
      jobs: status.jobs.map((job) => ({
        label: job.label,
        enabled: job.enabled,
        lastSuccessAt: job.lastSuccessAt,
        lastFailureAt: job.lastFailureAt,
        lastFinishedStatus: job.lastFinishedStatus,
      })),
      warnings: status.warnings.map((warning) => ({ severity: warning.severity, message: warning.message })),
    };
  }
}

function itemView(item: ItemEntity, listings: ListingSummary[]) {
  return {
    id: item.id,
    title: item.title,
    status: item.status,
    condition: item.condition,
    createdAt: item.createdAt,
    purchasePriceEur: item.purchasePriceEur,
    purchaseDate: item.purchaseDate,
    storageLocation: item.storageLocation,
    saleDate: item.saleDate,
    saleProceedsEur: item.saleProceedsEur,
    listings: listings.map((listing) => ({
      sellingPrice: listing.sellingPrice,
      channels: listing.projections.map((p) => ({ marketplace: p.marketplaceId, status: p.status })),
    })),
  };
}
