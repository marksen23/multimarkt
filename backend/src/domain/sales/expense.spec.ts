import { summarizeExpenses } from './expense';

describe('summarizeExpenses', () => {
  it('adds in cents and subtracts from the profit', () => {
    expect(summarizeExpenses([{ amountEur: 0.1 }, { amountEur: 0.2 }], 16)).toEqual({
      totalEur: 0.3,
      profitAfterExpensesEur: 15.7,
    });
  });

  it('goes below zero without sales', () => {
    expect(summarizeExpenses([{ amountEur: 12.5 }], 0).profitAfterExpensesEur).toBe(-12.5);
  });

  it('keeps an unknown profit unknown', () => {
    expect(summarizeExpenses([{ amountEur: 5 }], null)).toEqual({
      totalEur: 5,
      profitAfterExpensesEur: null,
    });
  });
});
