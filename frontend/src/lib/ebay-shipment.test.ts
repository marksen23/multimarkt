import { describe, expect, it } from 'vitest';
import { carrierLabel, trackingDiffers } from './ebay-shipment';

describe('ebay shipment', () => {
  it('ignores the separators that are stripped before reporting', () => {
    expect(trackingDiffers('0034 0434-16', '0034043416')).toBe(false);
    expect(trackingDiffers('0034', '0035')).toBe(true);
  });

  it('names known carriers and keeps unknown codes', () => {
    expect(carrierLabel('DeutschePost')).toBe('Deutsche Post');
    expect(carrierLabel('FedEx')).toBe('FedEx');
    expect(carrierLabel(null)).toBeNull();
  });
});
