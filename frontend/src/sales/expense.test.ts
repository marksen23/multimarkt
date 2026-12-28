import { describe, expect, it } from 'vitest';
import { inRange, parseExpenseAmount } from './expense';

describe('parseExpenseAmount', () => {
  it.each([
    ['12,50', 12.5],
    ['12.50', 12.5],
    [' 7 ', 7],
    ['1.200', 1200],
    ['1.234,56', 1234.56],
  ])('reads %s', (raw, value) => {
    expect(parseExpenseAmount(raw)).toBe(value);
  });

  it.each(['', '0', '0,00', '-5', '12,505', '1.2.3', '12 €', 'abc'])('rejects %j', (raw) => {
    expect(parseExpenseAmount(raw)).toBeNull();
  });
});

describe('inRange', () => {
  it('includes both ends and everything without limits', () => {
    expect(inRange('2026-11-01', '2026-11-01', '2026-11-30')).toBe(true);
    expect(inRange('2026-11-30', '2026-11-01', '2026-11-30')).toBe(true);
    expect(inRange('2026-12-01', '2026-11-01', '2026-11-30')).toBe(false);
    expect(inRange('1999-01-01', null, null)).toBe(true);
  });
});
