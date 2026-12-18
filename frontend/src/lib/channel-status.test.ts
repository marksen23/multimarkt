import { describe, expect, it } from 'vitest';
import type { ListingSummary } from '../api/types';
import { channelChips, matchesChannelFilter } from './channel-status';

function listing(projections: { marketplaceId: string; status: ListingSummary['projections'][number]['status'] }[]): ListingSummary {
  return {
    id: 'listing-1',
    sellingPrice: 20,
    descriptionText: '',
    projections: projections.map((projection, index) => ({
      id: `p-${index}`,
      marketplaceId: projection.marketplaceId,
      status: projection.status,
      externalPlatformId: null,
    })),
  };
}

describe('channelChips', () => {
  it('keeps the strongest status per channel and a stable order', () => {
    const chips = channelChips([
      listing([
        { marketplaceId: 'VINTED', status: 'DRAFT' },
        { marketplaceId: 'EBAY', status: 'DRAFT' },
        { marketplaceId: 'EBAY', status: 'ONLINE' },
        { marketplaceId: 'KLEINANZEIGEN', status: 'COPIED' },
      ]),
    ]);
    expect(chips.map((chip) => `${chip.label}:${chip.statusLabel}`)).toEqual([
      'Kleinanzeigen:Kopiert',
      'eBay:Online',
      'Vinted:Entwurf',
    ]);
  });

  it('shows an ended or price-adjusted eBay offer instead of the raw status', () => {
    const listings = [listing([{ marketplaceId: 'EBAY', status: 'CANCELLED' }])];
    listings[0].projections[0].externalStatus = 'NOT_FOUND';
    expect(channelChips(listings).map((chip) => chip.statusLabel)).toEqual(['Beendet']);

    const priced = [listing([{ marketplaceId: 'EBAY', status: 'ONLINE' }])];
    priced[0].projections[0].externalStatus = 'ACTIVE';
    priced[0].projections[0].priceAdjusted = true;
    expect(channelChips(priced).map((chip) => chip.statusLabel)).toEqual(['Preis angepasst']);
  });
});

describe('matchesChannelFilter', () => {
  it('filters by channel and treats a cancelled-only item as not online anywhere', () => {
    const online = [listing([{ marketplaceId: 'EBAY', status: 'ONLINE' }])];
    const cancelled = [listing([{ marketplaceId: 'KLEINANZEIGEN', status: 'CANCELLED' }])];
    const fresh: ListingSummary[] = [];

    expect(matchesChannelFilter(online, 'EBAY')).toBe(true);
    expect(matchesChannelFilter(online, 'KLEINANZEIGEN')).toBe(false);
    expect(matchesChannelFilter(online, 'none')).toBe(false);
    expect(matchesChannelFilter(cancelled, 'KLEINANZEIGEN')).toBe(false);
    expect(matchesChannelFilter(cancelled, 'none')).toBe(true);
    expect(matchesChannelFilter(fresh, 'none')).toBe(true);
    expect(matchesChannelFilter(fresh, 'all')).toBe(true);
  });
});
