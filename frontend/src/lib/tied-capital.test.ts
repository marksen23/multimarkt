import { describe, expect, it } from 'vitest';
import type { ItemListEntry } from '../api/types';
import { missingPurchasePrice, parsePrice, tiedCapital } from './tied-capital';

const now = new Date(2027, 0, 2, 12);
const entry = (id: string, purchasePriceEur: number | null, more: object = {}) =>
  ({
    item: {
      id,
      title: id,
      status: 'READY',
      purchasePriceEur,
      purchaseDate: null,
      createdAt: new Date(2027, 0, 1, 9).toISOString(),
      ...more,
    },
    listings: [],
  }) as unknown as ItemListEntry;

describe('tiedCapital', () => {
  it('adds up what unsold articles cost and counts missing prices apart', () => {
    const result = tiedCapital(
      [
        entry('a', 0.1),
        entry('b', 0.2, { status: 'LISTED' }),
        entry('bundle', 10, { status: 'BUNDLED' }),
        entry('gift', 0),
        entry('unknown', null, { status: 'NEW' }),
        entry('sold', 50, { status: 'SOLD' }),
        entry('archived', 50, { status: 'ARCHIVED' }),
        entry('cancelled', null, { status: 'CANCELLED' }),
      ],
      5,
      now,
    );
    expect(result).toMatchObject({ totalEur: 10.3, counted: 4, missing: 1 });
    expect(result.longest.map(({ id }) => id)).toEqual(['bundle', 'b', 'a']);
  });

  it('lists the longest lying first, by purchase date or else the day it was added', () => {
    const { longest } = tiedCapital(
      [
        entry('added yesterday', 5),
        entry('old', 5, { purchaseDate: '2026-12-01' }),
        entry('future', 5, { purchaseDate: '2027-02-01' }),
        entry('older', 5, { purchaseDate: '2026-11-30' }),
      ],
      3,
      now,
    );
    expect(longest.map(({ id, days }) => [id, days])).toEqual([
      ['older', 33],
      ['old', 32],
      ['added yesterday', 1],
    ]);
  });

  it('lists unsold articles without a price, oldest first', () => {
    const list = missingPurchasePrice([
      entry('new', null),
      entry('old', null, { createdAt: '2026-01-01T00:00:00.000Z' }),
      entry('gift', 0),
      entry('sold', null, { status: 'SOLD' }),
    ]);
    expect(list.map(({ item }) => item.id)).toEqual(['old', 'new']);
  });

  it('reads prices with comma or point and refuses the rest', () => {
    expect(['12', '12,5', ' 12.50 ', '0'].map(parsePrice)).toEqual([12, 12.5, 12.5, 0]);
    expect(['', '-1', '1.234', '1.234,50', '12 €', 'abc'].map(parsePrice)).toEqual([null, null, null, null, null, null]);
  });
});
