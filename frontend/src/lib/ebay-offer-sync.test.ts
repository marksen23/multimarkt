import { describe, expect, it } from 'vitest';
import { ebayChipStatusLabel, ebayOfferSyncLine, formatGermanDateTime } from './ebay-offer-sync';

describe('ebay offer sync labels', () => {
  it('formats the sync time in Berlin and describes the offer', () => {
    expect(formatGermanDateTime('2026-12-18T14:04:00.000Z')).toBe('18.12.2026, 15:04');
    expect(
      ebayOfferSyncLine({
        marketplaceId: 'EBAY',
        externalStatus: 'ACTIVE',
        priceAdjusted: true,
        lastSyncedAt: '2026-12-18T14:04:00.000Z',
      }),
    ).toBe('Preis von eBay übernommen · Abgleich 18.12.2026, 15:04');
    expect(ebayOfferSyncLine({ marketplaceId: 'EBAY', externalStatus: 'NOT_FOUND', lastSyncedAt: '2026-12-18T14:04:00.000Z' })).toContain(
      'Angebot bei eBay gelöscht',
    );
    expect(ebayOfferSyncLine({ marketplaceId: 'EBAY', externalStatus: 'OUT_OF_STOCK' })).toBe('Bei eBay nicht mehr vorrätig');
    expect(ebayOfferSyncLine({ marketplaceId: 'VINTED', externalStatus: 'ENDED', lastSyncedAt: '2026-12-18T14:04:00.000Z' })).toBeNull();
    expect(ebayChipStatusLabel('Storniert', 'ENDED')).toBe('Beendet');
    expect(ebayChipStatusLabel('Online', 'ACTIVE', true)).toBe('Preis angepasst');
    expect(ebayChipStatusLabel('Online', 'ACTIVE', false)).toBe('Online');
  });
});
