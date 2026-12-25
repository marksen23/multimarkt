import { describe, expect, it } from 'vitest';
import { formatEur } from './sale-closeout';

describe('formatEur', () => {
  it('schreibt Beträge mit deutschem Dezimalkomma', () => {
    expect(formatEur(5)).toBe('5,00 €');
    expect(formatEur(1234.5)).toBe('1.234,50 €');
    expect(formatEur(-2.7)).toBe('-2,70 €');
  });

  it('zeigt einen Strich, wenn kein Betrag da ist', () => {
    expect(formatEur(null)).toBe('—');
    expect(formatEur(undefined)).toBe('—');
  });
});
