import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { resolveCategory } from '../../domain/category/taxonomy';
import { summarizeExpenses, type ExpenseSummary, type ExpenseView } from '../../domain/sales/expense';
import { berlinIsoDate } from '../../domain/sales/recent-weeks';
import {
  adjustSaleMoney,
  type MoneySource,
  type RefundKind,
  type SaleRefundInput,
} from '../../domain/sales/sale-adjustment';
import {
  buildSalesCsv,
  canonicalChannel,
  CategoryBreakdown,
  ChannelBreakdown,
  dac7Progress,
  Dac7PlatformProgress,
  SaleLedgerRow,
  SalesKpis,
  salesCsvFilename,
  summarizeCategories,
  summarizeSales,
} from '../../domain/sales/sales-report';
import { inSalesPeriod, parseSalesPeriod, periodRange, SalesPeriod } from '../../domain/sales/sales-period';
import { ExpenseService } from './expense.service';

export interface SalesOverview {
  period: SalesPeriod;
  from: string | null;
  to: string | null;
  /** Kalenderjahr des Plattform-Zählers: das Jahr des Zeitraums, bei „Alle“ das laufende. */
  year: number;
  kpis: SalesKpis;
  channels: ChannelBreakdown[];
  categories: CategoryBreakdown[];
  dac7: Dac7PlatformProgress[];
  items: SaleLedgerRow[];
  /** Ausgaben ohne Artikelbezug im selben Zeitraum. */
  expenses: ExpenseSummary & { items: ExpenseView[] };
}

export interface SalesCsvFile {
  filename: string;
  body: string;
}

interface SoldRow {
  category?: string | null;
  bundle_id?: string | null;
  sale_id?: string | null;
  id: string;
  title: string | null;
  created_at: Date | string;
  sale_portal: string | null;
  sale_proceeds_eur: string | number | null;
  sale_fee_eur: string | number | null;
  sale_fee_source?: string | null;
  sale_shipping_eur: string | number | null;
  sale_shipping_source?: string | null;
  sale_buyer_shipping_eur?: string | number | null;
  sale_purchase_price_eur: string | number | null;
  sale_net_profit_eur: string | number | null;
  sale_payment_method: string | null;
  sale_buyer: string | null;
  sale_notes: string | null;
  sold_at: Date | string | null;
  sale_date: Date | string | null;
  restocked?: boolean | string | null;
  refunds?: unknown;
}

/**
 * Eine Auswertung für einen Einzelverkäufer: Zeitraum, Kennzahlen,
 * Kanäle, DAC7-Zähler und die Zeilen für die CSV. Keine Buchhaltung.
 */
@Injectable()
export class SalesOverviewService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly expenses: ExpenseService,
  ) {}

  async overview(userId: string, periodParam?: string, now = new Date()): Promise<SalesOverview> {
    const period = this.period(periodParam);
    const range = periodRange(period, now);
    const [rows, expenses] = await Promise.all([this.load(userId), this.expenses.list(userId, range)]);
    const selected = rows.filter((row) => inSalesPeriod(row.saleDate, range));
    const year = Number((range.from ?? berlinIsoDate(now)).slice(0, 4));
    const summary = summarizeSales(selected);
    return {
      period,
      from: range.from,
      to: range.to,
      year,
      kpis: summary.kpis,
      channels: summary.channels,
      categories: summarizeCategories(selected),
      dac7: dac7Progress(rows, year),
      items: selected,
      expenses: { ...summarizeExpenses(expenses, summary.kpis.netProfitEur), items: expenses },
    };
  }

  async csv(userId: string, periodParam?: string, now = new Date()): Promise<SalesCsvFile> {
    const report = await this.overview(userId, periodParam, now);
    return {
      filename: salesCsvFilename(report.period, { from: report.from, to: report.to }),
      body: buildSalesCsv(report.items),
    };
  }

  private period(periodParam: string | undefined): SalesPeriod {
    const period = parseSalesPeriod(periodParam);
    if (period == null) {
      throw new BadRequestException(
        'Der Zeitraum ist unbekannt. Erlaubt sind this_month, last_month, this_year, last_year und all.',
      );
    }
    return period;
  }

  private async load(userId: string): Promise<SaleLedgerRow[]> {
    const rows: SoldRow[] = await this.dataSource.query(
      `
      SELECT sales.*, sold_bundle.id AS bundle_id, kind.attribute_value AS category FROM (
          SELECT s.id AS sale_id,
                 i.id,
                 i.title,
                 i.created_at,
                 s.portal AS sale_portal,
                 s.proceeds_eur AS sale_proceeds_eur,
                 s.fee_eur AS sale_fee_eur,
                 s.fee_source AS sale_fee_source,
                 s.shipping_eur AS sale_shipping_eur,
                 s.shipping_source AS sale_shipping_source,
                 s.buyer_shipping_eur AS sale_buyer_shipping_eur,
                 s.purchase_price_eur AS sale_purchase_price_eur,
                 s.net_profit_eur AS sale_net_profit_eur,
                 s.payment_method AS sale_payment_method,
                 s.buyer AS sale_buyer,
                 s.notes AS sale_notes,
                 s.sold_at,
                 s.sale_date,
                 s.restocked,
                 COALESCE(r.refunds, '[]'::json) AS refunds
          FROM item_sales s
          INNER JOIN items i ON i.id = s.item_id
          LEFT JOIN LATERAL (
              SELECT json_agg(
                         json_build_object(
                             'kind', rf.kind,
                             'amountEur', rf.amount_eur::float,
                             'feeRefundEur', rf.fee_refund_eur::float,
                             'refundedOn', to_char(rf.refunded_on, 'YYYY-MM-DD'),
                             'note', rf.note
                         )
                         ORDER BY rf.refunded_on, rf.created_at
                     ) AS refunds
              FROM sale_refunds rf
              WHERE rf.sale_id = s.id
          ) r ON TRUE
          WHERE s.user_id = $1
          UNION ALL
          SELECT NULL::uuid,
                 i.id,
                 i.title,
                 i.created_at,
                 i.sale_portal,
                 i.sale_proceeds_eur,
                 i.sale_fee_eur,
                 i.sale_fee_source,
                 i.sale_shipping_eur,
                 i.sale_shipping_source,
                 i.sale_buyer_shipping_eur,
                 i.sale_purchase_price_eur,
                 i.sale_net_profit_eur,
                 i.sale_payment_method,
                 i.sale_buyer,
                 i.sale_notes,
                 i.sold_at,
                 i.sale_date,
                 FALSE,
                 '[]'::json
          FROM items i
          WHERE i.user_id = $1
            AND i.status = 'SOLD'
            AND i.sale_proceeds_eur IS NULL
            AND NOT EXISTS (
                SELECT 1 FROM item_sales s
                WHERE s.item_id = i.id AND s.restocked = FALSE
            )
      ) sales
      -- Ein Verkauf mit Rückgabe ins Lager war vor dem Bundle.
      LEFT JOIN LATERAL (
          SELECT b.id
          FROM bundle_items bi
          INNER JOIN bundles b ON b.id = bi.bundle_id AND b.status = 'SOLD'
          WHERE bi.item_id = sales.id
            AND NOT sales.restocked
          LIMIT 1
      ) sold_bundle ON TRUE
      LEFT JOIN item_attributes kind
             ON kind.item_id = sales.id
            AND kind.attribute_key = 'category'
            AND kind.truth_state <> 'UNKNOWN'
      ORDER BY COALESCE(sale_date, (sold_at AT TIME ZONE 'Europe/Berlin')::date) DESC NULLS LAST,
               sold_at DESC NULLS LAST,
               sales.id ASC
      `,
      [userId],
    );
    return rows.map((row) => this.toLedger(row));
  }

  private toLedger(row: SoldRow): SaleLedgerRow {
    const saleDate = isoDay(row.sale_date) ?? (row.sold_at ? berlinIsoDate(asDate(row.sold_at)) : null);
    const createdOn = row.created_at ? berlinIsoDate(asDate(row.created_at)) : null;
    const refunds = readRefunds(row.refunds);
    const ledger: SaleLedgerRow = {
      saleId: row.sale_id ?? null,
      bundleId: row.bundle_id ?? null,
      id: row.id,
      title: row.title,
      saleDate,
      createdOn,
      channel: canonicalChannel(row.sale_portal),
      category: resolveCategory(row.category),
      proceedsEur: money(row.sale_proceeds_eur),
      feeEur: money(row.sale_fee_eur),
      feeSource: source(row.sale_fee_source),
      shippingEur: money(row.sale_shipping_eur),
      shippingSource: source(row.sale_shipping_source),
      buyerShippingEur: money(row.sale_buyer_shipping_eur ?? null),
      purchasePriceEur: money(row.sale_purchase_price_eur),
      netProfitEur: money(row.sale_net_profit_eur),
      buyer: row.sale_buyer,
      notes: row.sale_notes,
      paymentMethod: row.sale_payment_method,
      restocked: row.restocked === true || row.restocked === 't' || row.restocked === 'true',
      refunds,
    };
    ledger.netProfitEur = adjustSaleMoney(ledger).netProfitEur;
    return ledger;
  }
}

function source(value: string | null | undefined): MoneySource | null {
  return value === 'actual' || value === 'estimated' ? value : null;
}

function readRefunds(value: unknown): SaleRefundInput[] {
  let parsed = value;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const refunds: SaleRefundInput[] = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const kind: RefundKind | null = record.kind === 'full' || record.kind === 'partial' ? record.kind : null;
    const amount = money(record.amountEur as string | number | null);
    if (!kind || amount == null) continue;
    refunds.push({
      kind,
      amountEur: amount,
      feeRefundEur: money(record.feeRefundEur as string | number | null),
      refundedOn: typeof record.refundedOn === 'string' ? record.refundedOn.slice(0, 10) : null,
      note: typeof record.note === 'string' ? record.note : null,
    });
  }
  return refunds;
}

function asDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function isoDay(value: Date | string | null): string | null {
  if (value == null) return null;
  const iso = (typeof value === 'string' ? value : value.toISOString()).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null;
}

function money(value: string | number | null): number | null {
  if (value == null || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null;
}
