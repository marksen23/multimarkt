import { allocateCents, allocateMarketplaceAmounts } from './marketplace-fee';

describe('allocateMarketplaceAmounts', () => {
  it('returns nothing when the fee is missing', () => {
    expect(allocateMarketplaceAmounts(null, [{ own: null, weight: 10 }, { own: null, weight: 20 }])).toEqual([
      null,
      null,
    ]);
  });

  it('gives a single line the whole order fee', () => {
    expect(allocateMarketplaceAmounts(2.7, [{ own: null, weight: 25 }])).toEqual([2.7]);
  });

  it('puts the leftover cent on the last line', () => {
    expect(allocateCents(5, [1, 1, 1])).toEqual([1, 1, 3]);
    expect(allocateCents(100, [1, 1, 1])).toEqual([33, 33, 34]);
    expect(allocateMarketplaceAmounts(0.05, [
      { own: null, weight: 1 },
      { own: null, weight: 1 },
    ])).toEqual([0.02, 0.03]);
  });

  it('keeps a line fee and does not add the order fee on top', () => {
    expect(
      allocateMarketplaceAmounts(3, [
        { own: 1.1, weight: 10 },
        { own: 1.9, weight: 20 },
      ]),
    ).toEqual([1.1, 1.9]);
  });
});
