import type { DetectedSale } from '../api/system';
import { formatEuro } from './format';

export function formatSaleDay(iso: string | null): string {
  if (!iso) return '—';
  const [year, month, day] = iso.split('-');
  if (!year || !month || !day) return '—';
  return `${day}.${month}.${year}`;
}

/** Eine Zeile für die Karte „Verkauf erkannt“. Versand ist der Betrag des Käufers. */
export function detectedSaleSummary(
  sale: Pick<DetectedSale, 'salePriceEur' | 'soldOn' | 'buyer' | 'shippingEur' | 'paidEur' | 'marketplaceFeeEur'>,
): string {
  const parts = [formatEuro(sale.salePriceEur), formatSaleDay(sale.soldOn)];
  if (sale.buyer) parts.push(sale.buyer);
  if (sale.marketplaceFeeEur != null) parts.push(`Gebühr ${formatEuro(sale.marketplaceFeeEur)} echt`);
  if (sale.shippingEur != null) parts.push(`Käufer-Versand ${formatEuro(sale.shippingEur)}`);
  if (sale.paidEur != null) parts.push(`bezahlt ${formatEuro(sale.paidEur)}`);
  return parts.join(' · ');
}
