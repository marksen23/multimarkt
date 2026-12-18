export interface EbayOfferSyncFields {
  marketplaceId?: string;
  externalStatus?: string | null;
  lastSyncedAt?: string | null;
  priceAdjusted?: boolean;
}

export function formatGermanDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(date);
}

/** Kurzes Label für die Bestandsliste. */
export function ebayChipStatusLabel(statusLabel: string, externalStatus?: string | null, priceAdjusted?: boolean): string {
  if (externalStatus === 'OUT_OF_STOCK') return 'Nicht vorrätig';
  if (externalStatus === 'UNPUBLISHED') return 'Zurückgezogen';
  if (externalStatus === 'ENDED' || externalStatus === 'NOT_FOUND') return 'Beendet';
  if (externalStatus === 'ACTIVE' && priceAdjusted) return 'Preis angepasst';
  return statusLabel;
}

/** Eine Zeile für Artikel und Angebot. Leer, wenn der Abgleich diese Karte noch nicht gesehen hat. */
export function ebayOfferSyncLine(fields: EbayOfferSyncFields): string | null {
  if (fields.marketplaceId && fields.marketplaceId !== 'EBAY') return null;
  const when = formatGermanDateTime(fields.lastSyncedAt);
  if (!when && !fields.externalStatus) return null;
  const parts: string[] = [];
  if (fields.externalStatus === 'OUT_OF_STOCK') parts.push('Bei eBay nicht mehr vorrätig');
  else if (fields.externalStatus === 'UNPUBLISHED') parts.push('Bei eBay zurückgezogen');
  else if (fields.externalStatus === 'NOT_FOUND') parts.push('Angebot bei eBay gelöscht');
  else if (fields.externalStatus === 'ENDED') parts.push('Bei eBay beendet');
  else if (fields.externalStatus === 'ACTIVE' && fields.priceAdjusted) parts.push('Preis von eBay übernommen');
  if (when) parts.push(`Abgleich ${when}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}
