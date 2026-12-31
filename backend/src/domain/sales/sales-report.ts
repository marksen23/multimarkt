/**
 * Verkäufe & Gewinn. Reine Rechnung über bereits erfasste Abschlüsse.
 *
 * Gewinn ist der gespeicherte Nettogewinn (Erlös − Gebühren − Versand −
 * Einkauf zum Zeitpunkt des Abschlusses). Fehlt der Einkauf, gibt es für
 * diese Zeile keinen Gewinn — die übrigen Beträge bleiben in den Summen.
 * Eine Erstattung rechnet den Gewinn neu: erstatteter Betrag runter,
 * erstattete Gebühr wieder rauf. Verkaufsdauer ist der Kalendertagabstand
 * von der Erfassung bis zum Verkaufstag, mindestens 0.
 *
 * DAC7-Zähler: 30 Verkäufe oder 2.000 € Erlös je Kanal im Kalenderjahr.
 * Eine volle Retoure oder Stornierung fällt aus Anzahl und Erlös dieses
 * Kanals. Eine Teilerstattung senkt nur den Erlös, die Anzahl bleibt.
 * Das ist ein Hinweis aus den eigenen Zahlen, keine Steuerberatung.
 */

import { roundMoney } from '../pricing/expected-margin';
import {
  adjustSaleMoney,
  refundKindLabel,
  sourceLabel,
  type MoneySource,
  type SaleRefundInput,
} from './sale-adjustment';

export const DAC7_SALES_THRESHOLD = 30;
export const DAC7_PROCEEDS_THRESHOLD_EUR = 2000;

const CHANNEL_ORDER = ['eBay', 'Kleinanzeigen', 'Vinted', 'Facebook', 'Sonstiges', 'Ohne Kanal'];

const CANONICAL_CHANNEL: Record<string, string> = {
  ebay: 'eBay',
  'ebay.de': 'eBay',
  kleinanzeigen: 'Kleinanzeigen',
  'kleinanzeigen.de': 'Kleinanzeigen',
  vinted: 'Vinted',
  facebook: 'Facebook',
  'facebook marketplace': 'Facebook',
  sonstiges: 'Sonstiges',
  sonstige: 'Sonstiges',
};

export interface SaleLedgerRow {
  saleId: string | null;
  /** Gesetzt, wenn der Artikel in einem Bundle verkauft wurde. */
  bundleId: string | null;
  id: string;
  title: string | null;
  saleDate: string | null;
  createdOn: string | null;
  channel: string;
  /** Warenart aus den Merkmalen, null ohne Angabe. */
  category: string | null;
  proceedsEur: number | null;
  feeEur: number | null;
  feeSource: MoneySource | null;
  shippingEur: number | null;
  shippingSource: MoneySource | null;
  buyerShippingEur: number | null;
  purchasePriceEur: number | null;
  netProfitEur: number | null;
  buyer: string | null;
  notes: string | null;
  paymentMethod: string | null;
  restocked: boolean;
  refunds: SaleRefundInput[];
}

export interface SalesKpis {
  salesCount: number;
  proceedsEur: number;
  proceedsMissingCount: number;
  feesAndShippingEur: number;
  purchaseCostEur: number;
  purchaseRecordedCount: number;
  purchaseMissingCount: number;
  netProfitEur: number | null;
  averageDaysToSale: number | null;
  daysToSaleCount: number;
}

export interface ChannelBreakdown {
  channel: string;
  salesCount: number;
  proceedsEur: number;
  feesAndShippingEur: number;
  purchaseCostEur: number;
  netProfitEur: number | null;
}

export interface CategoryBreakdown {
  category: string;
  salesCount: number;
  netProfitEur: number | null;
  /** So viele Verkäufe stecken im Gewinn. Ohne Verkaufs- oder Einkaufspreis fehlt einer. */
  profitCount: number;
  averageProfitEur: number | null;
  averageDaysToSale: number | null;
}

export const NO_CATEGORY = 'Ohne Warenart';

export interface Dac7PlatformProgress {
  channel: string;
  year: number;
  salesCount: number;
  proceedsEur: number;
  salesThreshold: number;
  proceedsThresholdEur: number;
  salesReached: boolean;
  proceedsReached: boolean;
  thresholdReached: boolean;
}

export function canonicalChannel(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return 'Ohne Kanal';
  return CANONICAL_CHANNEL[trimmed.toLocaleLowerCase('de-DE')] ?? trimmed;
}

export function calendarDaysBetween(startIso: string, endIso: string): number {
  const start = Date.parse(`${startIso}T00:00:00Z`);
  const end = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.round((end - start) / 86_400_000);
}

export function rowProfitEur(row: SaleLedgerRow): number | null {
  return adjustSaleMoney(row).netProfitEur;
}

export function feesAndShippingEur(feeEur: number | null, shippingEur: number | null): number {
  return roundMoney(roundMoney(feeEur ?? 0) + roundMoney(shippingEur ?? 0));
}

export function summarizeSales(rows: SaleLedgerRow[]): {
  kpis: SalesKpis;
  channels: ChannelBreakdown[];
} {
  const byChannel = new Map<string, SaleLedgerRow[]>();
  for (const row of rows) {
    const list = byChannel.get(row.channel) ?? [];
    list.push(row);
    byChannel.set(row.channel, list);
  }

  return {
    kpis: summarizeGroup(rows),
    channels: [...byChannel.entries()]
      .sort((a, b) => compareChannels(a[0], b[0]))
      .map(([channel, group]) => ({ channel, ...summarizeGroup(group) }))
      .map((group) => ({
        channel: group.channel,
        salesCount: group.salesCount,
        proceedsEur: group.proceedsEur,
        feesAndShippingEur: group.feesAndShippingEur,
        purchaseCostEur: group.purchaseCostEur,
        netProfitEur: group.netProfitEur,
      })),
  };
}

/** Je Warenart, der höchste Gewinn zuerst, Warenarten ohne bekannten Gewinn am Ende. */
export function summarizeCategories(rows: SaleLedgerRow[]): CategoryBreakdown[] {
  const byCategory = new Map<string, SaleLedgerRow[]>();
  for (const row of rows) {
    const category = row.category ?? NO_CATEGORY;
    byCategory.set(category, [...(byCategory.get(category) ?? []), row]);
  }
  return [...byCategory.entries()]
    .map(([category, group]) => {
      const { salesCount, netProfitEur, averageDaysToSale } = summarizeGroup(group);
      const profitCount = group.filter((row) => rowProfitEur(row) != null).length;
      return {
        category,
        salesCount,
        netProfitEur,
        profitCount,
        averageProfitEur: netProfitEur == null || profitCount === 0 ? null : roundMoney(netProfitEur / profitCount),
        averageDaysToSale,
      };
    })
    .sort(
      (a, b) =>
        (b.netProfitEur ?? -Infinity) - (a.netProfitEur ?? -Infinity) || a.category.localeCompare(b.category, 'de'),
    );
}

/** Ein verkauftes Bundle ist ein Verkauf, egal wie viele Artikel darin sind. */
export function dac7Progress(rows: SaleLedgerRow[], year: number): Dac7PlatformProgress[] {
  const prefix = `${year}-`;
  const buckets = new Map<string, { sales: Set<string>; proceedsCents: number }>();
  rows.forEach((row, index) => {
    if (row.saleDate == null || !row.saleDate.startsWith(prefix)) return;
    const money = adjustSaleMoney(row);
    if (!money.countsForDac7) return;
    const bucket = buckets.get(row.channel) ?? { sales: new Set<string>(), proceedsCents: 0 };
    bucket.sales.add(row.bundleId ?? `sale-${index}`);
    bucket.proceedsCents += toCents(money.dac7ProceedsEur);
    buckets.set(row.channel, bucket);
  });
  return [...buckets.entries()]
    .sort((a, b) => compareChannels(a[0], b[0]))
    .map(([channel, bucket]) => {
      const proceedsEur = fromCents(bucket.proceedsCents);
      const salesReached = bucket.sales.size >= DAC7_SALES_THRESHOLD;
      const proceedsReached = proceedsEur >= DAC7_PROCEEDS_THRESHOLD_EUR;
      return {
        channel,
        year,
        salesCount: bucket.sales.size,
        proceedsEur,
        salesThreshold: DAC7_SALES_THRESHOLD,
        proceedsThresholdEur: DAC7_PROCEEDS_THRESHOLD_EUR,
        salesReached,
        proceedsReached,
        thresholdReached: salesReached || proceedsReached,
      };
    });
}

const CSV_COLUMNS = [
  'Datum',
  'Artikel',
  'Kanal',
  'Verkaufspreis EUR',
  'Gebühren EUR',
  'Gebühr Art',
  'Versand EUR',
  'Versand Art',
  'Käufer-Versand EUR',
  'Einkauf EUR',
  'Erstattung EUR',
  'Erstattung Datum',
  'Erstattete Gebühr EUR',
  'Retoure',
  'Gewinn EUR',
  'Käufer',
  'Notiz',
  'Zahlungsweg',
  'Referenz',
];

/** UTF-8 mit BOM, Semikolon, Dezimalkomma, CRLF — öffnet in deutschem Excel. */
export function buildSalesCsv(rows: SaleLedgerRow[]): string {
  const lines = [CSV_COLUMNS.join(';')];
  for (const row of rows) {
    lines.push(
      [
        formatCsvDate(row.saleDate),
        csvCell(row.title ?? ''),
        csvCell(row.channel),
        formatCsvAmount(row.proceedsEur),
        formatCsvAmount(row.feeEur),
        sourceLabel(row.feeSource, row.feeEur),
        formatCsvAmount(row.shippingEur),
        sourceLabel(row.shippingSource, row.shippingEur),
        formatCsvAmount(row.buyerShippingEur),
        formatCsvAmount(row.purchasePriceEur),
        formatCsvAmount(refundAmount(row)),
        formatCsvDate(refundDate(row)),
        formatCsvAmount(refundFee(row)),
        refundKindLabel(adjustSaleMoney(row)),
        formatCsvAmount(rowProfitEur(row)),
        csvCell(row.buyer ?? ''),
        csvCell(row.notes ?? ''),
        csvCell(row.paymentMethod ?? ''),
        csvCell(row.id),
      ].join(';'),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function formatCsvAmount(value: number | null): string {
  if (value == null) return '';
  const negative = value < 0;
  const cents = Math.round(Math.abs(value) * 100);
  const euros = Math.floor(cents / 100);
  const rest = String(cents % 100).padStart(2, '0');
  return `${negative ? '-' : ''}${euros},${rest}`;
}

function refundAmount(row: SaleLedgerRow): number | null {
  if (row.refunds.length === 0) return null;
  return adjustSaleMoney(row).refundedAmountEur;
}

function refundFee(row: SaleLedgerRow): number | null {
  if (row.refunds.length === 0) return null;
  const fee = adjustSaleMoney(row).feeRefundEur;
  return fee === 0 ? null : fee;
}

function refundDate(row: SaleLedgerRow): string | null {
  if (row.refunds.length === 0) return null;
  return adjustSaleMoney(row).refundedOn;
}

export function formatCsvDate(iso: string | null): string {
  if (!iso) return '';
  const [year, month, day] = iso.slice(0, 10).split('-');
  if (!year || !month || !day) return '';
  return `${day}.${month}.${year}`;
}

export function salesCsvFilename(
  period: string,
  range: { from: string | null; to: string | null },
): string {
  if (period === 'all' || range.from == null || range.to == null) return 'verkaeufe-alle.csv';
  return `verkaeufe-${range.from}_${range.to}.csv`;
}

function summarizeGroup(rows: SaleLedgerRow[]): SalesKpis {
  let proceedsCents = 0;
  let proceedsMissingCount = 0;
  let feesCents = 0;
  let purchaseCents = 0;
  let purchaseRecordedCount = 0;
  let purchaseMissingCount = 0;
  let profitCents = 0;
  let profitCount = 0;
  let daysSum = 0;
  let daysToSaleCount = 0;

  for (const row of rows) {
    const money = adjustSaleMoney(row);
    if (row.proceedsEur == null && !money.fullyRefunded) proceedsMissingCount += 1;
    else proceedsCents += toCents(money.netProceedsEur ?? 0);
    feesCents += toCents(feesAndShippingEur(money.netFeeEur, row.shippingEur));
    if (money.purchaseCounts && row.purchasePriceEur != null) {
      purchaseRecordedCount += 1;
      purchaseCents += toCents(row.purchasePriceEur);
    } else if (row.purchasePriceEur == null && !money.fullyRefunded) {
      purchaseMissingCount += 1;
    }
    const profit = rowProfitEur(row);
    if (profit != null) {
      profitCount += 1;
      profitCents += toCents(profit);
    }
    if (row.saleDate && row.createdOn) {
      daysSum += Math.max(0, calendarDaysBetween(row.createdOn, row.saleDate));
      daysToSaleCount += 1;
    }
  }

  return {
    salesCount: rows.length,
    proceedsEur: fromCents(proceedsCents),
    proceedsMissingCount,
    feesAndShippingEur: fromCents(feesCents),
    purchaseCostEur: fromCents(purchaseCents),
    purchaseRecordedCount,
    purchaseMissingCount,
    netProfitEur: profitCount > 0 ? fromCents(profitCents) : rows.length === 0 ? 0 : null,
    averageDaysToSale:
      daysToSaleCount > 0 ? Math.round((daysSum / daysToSaleCount) * 10) / 10 : null,
    daysToSaleCount,
  };
}

function compareChannels(a: string, b: string): number {
  const rankA = channelRank(a);
  const rankB = channelRank(b);
  if (rankA !== rankB) return rankA - rankB;
  return a.localeCompare(b, 'de');
}

function channelRank(name: string): number {
  const index = CHANNEL_ORDER.indexOf(name);
  return index === -1 ? CHANNEL_ORDER.length : index;
}

function toCents(value: number): number {
  return Math.round(roundMoney(value) * 100);
}

function fromCents(cents: number): number {
  return cents / 100;
}

export function csvCell(value: string): string {
  if (/[;"\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
