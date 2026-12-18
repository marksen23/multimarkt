export interface NormalizedEbayLine {
  orderId: string;
  lineItemId: string;
  sku: string | null;
  legacyItemId: string | null;
  offerId: string | null;
  title: string | null;
  salePriceEur: number | null;
  /** Vom Käufer gezahlter Versand, nicht die Kosten des Verkäufers. */
  shippingEur: number | null;
  /** totalMarketplaceFee in EUR, sonst null. Kein neuer OAuth-Scope. */
  marketplaceFeeEur: number | null;
  paidEur: number | null;
  currency: string | null;
  soldAt: Date | null;
  buyer: string | null;
  /** Bezahlt und nicht storniert. Sonst noch kein Verkaufsvorschlag. */
  payable: boolean;
}

export interface EbayListingCandidate {
  projectionId: string;
  itemId: string | null;
  status: string;
  externalPlatformId: string | null;
  sku: string | null;
  offerId: string | null;
  listingId: string | null;
}

export interface PlannedDetectedSale {
  ebayOrderId: string;
  ebayLineItemId: string;
  projectionId: string | null;
  itemId: string | null;
  status: 'pending' | 'unmatched';
  salePriceEur: number;
  shippingEur: number | null;
  marketplaceFeeEur: number | null;
  paidEur: number | null;
  currency: string;
  soldAt: Date;
  buyer: string | null;
  title: string | null;
  sku: string | null;
  listingId: string | null;
}

export interface PlannedSync {
  rows: PlannedDetectedSale[];
  skipped: number;
}

export function ebayLineKey(orderId: string, lineItemId: string): string {
  return `${orderId}\n${lineItemId}`;
}

/**
 * Ordnet eine eBay-Position einer Online-Karte zu.
 * SKU schlägt die Anzeigen-ID, die schlägt die Angebots-ID.
 * Mehrere Treffer derselben Stufe bleiben unzugeordnet.
 */
export function planDetectedSales(input: {
  lines: NormalizedEbayLine[];
  candidates: EbayListingCandidate[];
  existingKeys: ReadonlySet<string>;
}): PlannedSync {
  const online = input.candidates.filter((candidate) => candidate.status === 'ONLINE');
  const rows: PlannedDetectedSale[] = [];
  let skipped = 0;
  for (const line of input.lines) {
    const key = ebayLineKey(line.orderId, line.lineItemId);
    if (!line.orderId || !line.lineItemId || input.existingKeys.has(key)) {
      skipped += 1;
      continue;
    }
    const planned = planLine(line, online);
    if (!planned) {
      skipped += 1;
      continue;
    }
    rows.push(planned);
  }
  return { rows, skipped };
}

function planLine(line: NormalizedEbayLine, online: EbayListingCandidate[]): PlannedDetectedSale | null {
  if (!line.payable || line.soldAt == null) return null;
  const currency = (line.currency ?? 'EUR').toUpperCase();
  const price = line.salePriceEur;
  const base = {
    ebayOrderId: line.orderId,
    ebayLineItemId: line.lineItemId,
    shippingEur: line.shippingEur,
    marketplaceFeeEur: line.marketplaceFeeEur,
    paidEur: line.paidEur,
    currency,
    soldAt: line.soldAt,
    buyer: line.buyer,
    title: line.title,
    sku: line.sku,
    listingId: line.legacyItemId,
  };
  if (currency !== 'EUR' || price == null || price <= 0) {
    return { ...base, salePriceEur: price != null && price > 0 ? price : 0, projectionId: null, itemId: null, status: 'unmatched' };
  }
  const match = matchListing(line, online);
  if (match.kind === 'one') {
    return {
      ...base,
      salePriceEur: price,
      projectionId: match.candidate.projectionId,
      itemId: match.candidate.itemId,
      status: 'pending',
    };
  }
  return { ...base, salePriceEur: price, projectionId: null, itemId: null, status: 'unmatched' };
}

function matchListing(
  line: NormalizedEbayLine,
  online: EbayListingCandidate[],
): { kind: 'one'; candidate: EbayListingCandidate } | { kind: 'none' } | { kind: 'many' } {
  const bySku = line.sku ? online.filter((candidate) => sameId(candidate.sku, line.sku)) : [];
  if (bySku.length === 1) return { kind: 'one', candidate: bySku[0] };
  if (bySku.length > 1) return { kind: 'many' };
  const byListing = line.legacyItemId
    ? online.filter(
        (candidate) =>
          sameId(candidate.listingId, line.legacyItemId) || sameId(candidate.externalPlatformId, line.legacyItemId),
      )
    : [];
  if (byListing.length === 1) return { kind: 'one', candidate: byListing[0] };
  if (byListing.length > 1) return { kind: 'many' };
  const byOffer = line.offerId ? online.filter((candidate) => sameId(candidate.offerId, line.offerId)) : [];
  if (byOffer.length === 1) return { kind: 'one', candidate: byOffer[0] };
  return { kind: 'none' };
}

function sameId(left: string | null | undefined, right: string | null | undefined): boolean {
  const a = left?.trim() ?? '';
  const b = right?.trim() ?? '';
  return a.length > 0 && a === b;
}
