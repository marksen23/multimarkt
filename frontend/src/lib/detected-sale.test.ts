import { describe, expect, it } from 'vitest';
import { detectedSaleSummary, formatSaleDay } from './detected-sale';

describe('detectedSaleSummary', () => {
  it('shows the prefilled price, date, buyer and shipping', () => {
    expect(formatSaleDay('2026-12-18')).toBe('18.12.2026');
    expect(
      detectedSaleSummary({
        salePriceEur: 25,
        soldOn: '2026-12-18',
        buyer: 'Anna Beispiel (kaeufer_de)',
        shippingEur: 4.99,
        marketplaceFeeEur: 2.7,
        paidEur: 29.99,
      }),
    ).toBe('25,00 € · 18.12.2026 · Anna Beispiel (kaeufer_de) · Gebühr 2,70 € echt · Käufer-Versand 4,99 € · bezahlt 29,99 €');
  });
});
