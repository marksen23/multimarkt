import { api } from './client';
import type { Expense } from './expenses';

export type SalesPeriod = 'this_month' | 'last_month' | 'this_year' | 'last_year' | 'all';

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

export interface SalesChannel {
  channel: string;
  salesCount: number;
  proceedsEur: number;
  feesAndShippingEur: number;
  purchaseCostEur: number;
  netProfitEur: number | null;
}

export interface SalesCategory {
  category: string;
  salesCount: number;
  netProfitEur: number | null;
  /** So viele Verkäufe stecken im Gewinn. */
  profitCount: number;
  averageProfitEur: number | null;
  averageDaysToSale: number | null;
}

export interface Dac7Progress {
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

export interface SoldSaleItem {
  saleId: string | null;
  id: string;
  title: string | null;
  saleDate: string | null;
  createdOn: string | null;
  channel: string;
  proceedsEur: number | null;
  feeEur: number | null;
  feeSource: 'estimated' | 'actual' | null;
  shippingEur: number | null;
  shippingSource: 'estimated' | 'actual' | null;
  buyerShippingEur: number | null;
  purchasePriceEur: number | null;
  netProfitEur: number | null;
  buyer: string | null;
  notes: string | null;
  paymentMethod: string | null;
  restocked: boolean;
  refunds: Array<{
    kind: 'full' | 'partial';
    amountEur: number;
    feeRefundEur: number | null;
    refundedOn: string | null;
    note?: string | null;
  }>;
}

export interface SaleRecord {
  saleId: string;
  itemId: string;
  proceedsEur: number;
  feeEur: number;
  feeSource: 'estimated' | 'actual';
  shippingEur: number;
  shippingSource: 'estimated' | 'actual';
  buyerShippingEur: number | null;
  purchasePriceEur: number | null;
  netProfitEur: number | null;
  portal: string;
  saleDate: string | null;
  buyer: string | null;
  notes: string | null;
  restocked: boolean;
  fullyRefunded: boolean;
  partiallyRefunded: boolean;
  refundedAmountEur: number;
  feeRefundEur: number;
  refundedOn: string | null;
  countsForDac7: boolean;
  refunds: Array<{
    id: string;
    kind: 'full' | 'partial';
    refundedOn: string;
    amountEur: number;
    feeRefundEur: number | null;
    note: string | null;
    restock: boolean;
  }>;
}

export interface SalesOverview {
  period: SalesPeriod;
  from: string | null;
  to: string | null;
  /** Kalenderjahr des Plattform-Zählers. */
  year: number;
  kpis: SalesKpis;
  channels: SalesChannel[];
  categories: SalesCategory[];
  dac7: Dac7Progress[];
  items: SoldSaleItem[];
  /** Ausgaben ohne Artikelbezug im selben Zeitraum. */
  expenses: {
    totalEur: number;
    /** Null, solange der Netto-Gewinn unbekannt ist. */
    profitAfterExpensesEur: number | null;
    items: Expense[];
  };
}

export interface HandoverUpdate {
  status: 'open' | 'shipped' | 'picked_up';
  /** Fehlt das Feld, bleibt die gespeicherte Nummer stehen. */
  trackingNumber?: string | null;
}

/** Eine bestätigte eBay-Bestellung und was die App dafür gemeldet hat. */
export interface EbayShipment {
  ebayOrderId: string;
  reportedAt: string | null;
  trackingNumber: string | null;
  carrier: string | null;
}

export const salesApi = {
  ebayShipment: (itemId: string) => api.get<EbayShipment | null>(`/system/ebay/orders/for-item/${itemId}/shipment`),
  reportEbayShipment: (itemId: string, carrier: string) =>
    api.post<EbayShipment>(`/system/ebay/orders/for-item/${itemId}/shipment`, { carrier }),
  overview: (period: SalesPeriod) => api.get<SalesOverview>(`/sales?period=${period}`),
  csv: (period: SalesPeriod) => api.download(`/sales/csv?period=${period}`),
  archive: (period: SalesPeriod) => api.download(`/sales/archive?period=${period}`),
  forItem: (itemId: string) => api.get<SaleRecord | null>(`/sales/for-item/${itemId}`),
  updateHandover: (itemId: string, body: HandoverUpdate) =>
    api.patch<{ itemIds: string[] }>(`/sales/for-item/${itemId}/handover`, body),
  updateCosts: (saleId: string, body: { feeEur: number; shippingEur: number }) =>
    api.patch<SaleRecord>(`/sales/${saleId}/costs`, body),
  refund: (
    saleId: string,
    body: {
      kind: 'full' | 'partial';
      amountEur: number;
      feeRefundEur?: number | null;
      refundedOn?: string | null;
      note?: string | null;
      restock?: boolean;
    },
  ) => api.post<SaleRecord>(`/sales/${saleId}/refunds`, body),
};
