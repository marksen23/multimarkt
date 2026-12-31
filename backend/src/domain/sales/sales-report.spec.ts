import {
  buildSalesCsv,
  canonicalChannel,
  dac7Progress,
  DAC7_PROCEEDS_THRESHOLD_EUR,
  DAC7_SALES_THRESHOLD,
  feesAndShippingEur,
  formatCsvAmount,
  rowProfitEur,
  summarizeCategories,
  SaleLedgerRow,
  summarizeSales,
} from './sales-report';

function row(overrides: Partial<SaleLedgerRow> = {}): SaleLedgerRow {
  return {
    saleId: 'sale-1',
    bundleId: null,
    id: 'item-1',
    title: 'Jacke',
    saleDate: '2026-11-11',
    createdOn: '2026-11-01',
    channel: 'eBay',
    category: null,
    proceedsEur: 40,
    feeEur: 4,
    feeSource: null,
    shippingEur: 5,
    shippingSource: null,
    buyerShippingEur: null,
    purchasePriceEur: 15,
    netProfitEur: 16,
    buyer: null,
    notes: null,
    paymentMethod: null,
    restocked: false,
    refunds: [],
    ...overrides,
  };
}

describe('summarizeCategories', () => {
  it('puts the best category first and averages only sales with a known profit', () => {
    const categories = summarizeCategories([
      row({ category: 'Medien', netProfitEur: 2 }),
      row({ category: 'Kleidung', netProfitEur: 16 }),
      row({ category: 'Kleidung', netProfitEur: 5, saleDate: '2026-11-05' }),
      row({ category: 'Kleidung', netProfitEur: null, purchasePriceEur: null }),
      row({ netProfitEur: null, purchasePriceEur: null }),
      row({ category: 'Möbel', netProfitEur: null, purchasePriceEur: null }),
    ]);

    expect(categories.map((entry) => entry.category)).toEqual(['Kleidung', 'Medien', 'Möbel', 'Ohne Warenart']);
    expect(categories[0]).toEqual({
      category: 'Kleidung',
      salesCount: 3,
      netProfitEur: 21,
      profitCount: 2,
      averageProfitEur: 10.5,
      averageDaysToSale: 8,
    });
    expect(categories[2]).toMatchObject({ netProfitEur: null, averageProfitEur: null, profitCount: 0 });
    expect(summarizeCategories([])).toEqual([]);
  });
});

describe('fees and profit', () => {
  it('adds fee and shipping after rounding each amount', () => {
    expect(feesAndShippingEur(4, 5)).toBe(9);
    expect(feesAndShippingEur(0.335, 0.335)).toBe(0.68);
    expect(feesAndShippingEur(null, null)).toBe(0);
  });

  it('uses the stored profit and otherwise subtracts costs from the proceeds', () => {
    expect(rowProfitEur(row({ netProfitEur: 16, purchasePriceEur: 99 }))).toBe(16);
    expect(
      rowProfitEur(
        row({
          netProfitEur: null,
          proceedsEur: 10,
          feeEur: 0.335,
          shippingEur: 0.335,
          purchasePriceEur: 8,
        }),
      ),
    ).toBe(1.32);
    expect(rowProfitEur(row({ netProfitEur: null, purchasePriceEur: null }))).toBeNull();
  });

  it('keeps a loss and ignores a sale without a purchase price in the profit sum', () => {
    const summary = summarizeSales([
      row(),
      row({
        id: 'item-2',
        title: 'Lampe',
        channel: 'Kleinanzeigen',
        saleDate: '2026-11-04',
        createdOn: '2026-11-02',
        proceedsEur: 20,
        feeEur: 0,
        shippingEur: 0,
        purchasePriceEur: null,
        netProfitEur: null,
      }),
      row({
        id: 'item-3',
        title: 'Teller',
        channel: 'Vinted',
        proceedsEur: 10,
        feeEur: 0,
        shippingEur: 0,
        purchasePriceEur: 25,
        netProfitEur: -15,
        saleDate: '2026-11-20',
        createdOn: '2026-11-20',
      }),
    ]);

    expect(summary.kpis).toMatchObject({
      salesCount: 3,
      proceedsEur: 70,
      proceedsMissingCount: 0,
      feesAndShippingEur: 9,
      purchaseCostEur: 40,
      purchaseRecordedCount: 2,
      purchaseMissingCount: 1,
      netProfitEur: 1,
      averageDaysToSale: 4,
      daysToSaleCount: 3,
    });
    expect(summary.channels.map((channel) => channel.channel)).toEqual([
      'eBay',
      'Kleinanzeigen',
      'Vinted',
    ]);
    expect(summary.channels[1]).toMatchObject({
      channel: 'Kleinanzeigen',
      salesCount: 1,
      proceedsEur: 20,
      feesAndShippingEur: 0,
      purchaseCostEur: 0,
      netProfitEur: null,
    });
  });

  it('returns a zero profit for an empty period and clamps negative durations to zero', () => {
    expect(summarizeSales([]).kpis.netProfitEur).toBe(0);
    expect(summarizeSales([]).kpis.averageDaysToSale).toBeNull();
    const backdated = summarizeSales([
      row({ saleDate: '2026-10-01', createdOn: '2026-11-01', netProfitEur: 1, purchasePriceEur: 1 }),
    ]);
    expect(backdated.kpis.averageDaysToSale).toBe(0);
  });

  it('does not let a missing sale price become zero proceeds', () => {
    const summary = summarizeSales([
      row({ proceedsEur: null, feeEur: null, shippingEur: null, netProfitEur: null, purchasePriceEur: null }),
    ]);
    expect(summary.kpis.proceedsEur).toBe(0);
    expect(summary.kpis.proceedsMissingCount).toBe(1);
    expect(summary.kpis.netProfitEur).toBeNull();
  });
});

describe('canonicalChannel', () => {
  it('merges spelling variants and keeps an unknown name', () => {
    expect(canonicalChannel(' EBAY.de ')).toBe('eBay');
    expect(canonicalChannel('kleinanzeigen')).toBe('Kleinanzeigen');
    expect(canonicalChannel('Sonstiges')).toBe('Sonstiges');
    expect(canonicalChannel('')).toBe('Ohne Kanal');
    expect(canonicalChannel('Flohmarkt')).toBe('Flohmarkt');
  });
});

describe('dac7Progress', () => {
  it('counts a sold bundle as one sale and adds up its proceeds', () => {
    const rows = [
      row({ id: 'a', bundleId: 'bundle-1' }),
      row({ id: 'b', bundleId: 'bundle-1', proceedsEur: 10 }),
      row({ id: 'c', bundleId: 'bundle-2' }),
      row({ id: 'd', saleId: null }),
      row({ id: 'e', saleId: null }),
    ];
    expect(dac7Progress(rows, 2026)).toEqual([expect.objectContaining({ salesCount: 4, proceedsEur: 170 })]);
  });

  it('counts only the given calendar year and flags 30 sales or 2000 euro', () => {
    const ebay = Array.from({ length: DAC7_SALES_THRESHOLD }, (_, index) =>
      row({
        id: `ebay-${index}`,
        proceedsEur: 10,
        feeEur: 0,
        shippingEur: 0,
        purchasePriceEur: 1,
        netProfitEur: 9,
        saleDate: '2026-03-01',
      }),
    );
    const vinted = row({
      id: 'vinted',
      channel: 'Vinted',
      proceedsEur: DAC7_PROCEEDS_THRESHOLD_EUR,
      feeEur: 0,
      shippingEur: 0,
      purchasePriceEur: null,
      netProfitEur: null,
      saleDate: '2026-08-01',
    });
    const lastYear = row({
      id: 'old',
      channel: 'Kleinanzeigen',
      proceedsEur: 5000,
      saleDate: '2025-12-01',
    });

    const progress = dac7Progress([...ebay, vinted, lastYear], 2026);

    expect(progress.map((entry) => entry.channel)).toEqual(['eBay', 'Vinted']);
    expect(progress[0]).toMatchObject({
      year: 2026,
      salesCount: 30,
      proceedsEur: 300,
      salesReached: true,
      proceedsReached: false,
      thresholdReached: true,
      salesThreshold: 30,
      proceedsThresholdEur: 2000,
    });
    expect(progress[1]).toMatchObject({
      salesCount: 1,
      proceedsEur: 2000,
      salesReached: false,
      proceedsReached: true,
      thresholdReached: true,
    });
  });

  it('stays empty when the year has no dated sales', () => {
    expect(dac7Progress([row({ saleDate: null })], 2026)).toEqual([]);
  });
});

describe('buildSalesCsv', () => {
  it('writes a German Excel file with BOM, semicolon and decimal comma', () => {
    const csv = buildSalesCsv([
      row({
        title: 'Jacke; "Winter"',
        buyer: 'Max',
        notes: 'Abholung\nbar',
        paymentMethod: 'Bar',
      }),
      row({
        id: 'item-2',
        title: 'Lampe',
        channel: 'Kleinanzeigen',
        proceedsEur: 20.5,
        feeEur: null,
        shippingEur: null,
        purchasePriceEur: null,
        netProfitEur: null,
        saleDate: '2026-11-04',
      }),
    ]);

    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.includes('\r\n')).toBe(true);
    expect(csv.startsWith('\uFEFFDatum;Artikel;Kanal;Verkaufspreis EUR;')).toBe(true);
    expect(csv).toContain('"Jacke; ""Winter"""');
    expect(csv).toContain('11.11.2026');
    expect(csv).toContain('40,00;4,00;geschätzt;5,00;geschätzt;;15,00;;;;;16,00');
    expect(csv).toContain('Gebühr Art;Versand EUR;Versand Art;Käufer-Versand EUR');
    expect(csv).toContain('20,50;;;');
    expect(csv).not.toContain('40.00');
    expect(csv).toContain('"Abholung\nbar"');
    expect(formatCsvAmount(-15)).toBe('-15,00');
    expect(formatCsvAmount(null)).toBe('');
  });

  it('marks an entered fee as actual and keeps a corrected profit after a partial refund', () => {
    const csv = buildSalesCsv([
      row({
        feeSource: 'actual',
        shippingSource: 'actual',
        buyerShippingEur: 4.99,
        refunds: [{ kind: 'partial', amountEur: 10, feeRefundEur: 1, refundedOn: '2026-11-20' }],
      }),
    ]);
    expect(csv).toContain('40,00;4,00;echt;5,00;echt;4,99;15,00;10,00;20.11.2026;1,00;teilweise;7,00');
    expect(rowProfitEur(row({
      feeSource: 'actual',
      refunds: [{ kind: 'partial', amountEur: 10, feeRefundEur: 1, refundedOn: '2026-11-20' }],
    }))).toBe(7);
  });
});

describe('returns and DAC7', () => {
  it('drops a full return from the count and the revenue, and keeps a partial sale', () => {
    const full = row({
      id: 'full',
      saleId: 'sale-full',
      proceedsEur: 40,
      netProfitEur: 16,
      refunds: [{ kind: 'full', amountEur: 40, feeRefundEur: 4, refundedOn: '2026-11-21' }],
    });
    const partial = row({
      id: 'partial',
      saleId: 'sale-partial',
      proceedsEur: 40,
      netProfitEur: 16,
      refunds: [{ kind: 'partial', amountEur: 10, feeRefundEur: null, refundedOn: '2026-11-22' }],
    });
    const progress = dac7Progress([full, partial], 2026);
    expect(progress).toEqual([
      expect.objectContaining({ channel: 'eBay', salesCount: 1, proceedsEur: 30 }),
    ]);
    const summary = summarizeSales([full, partial]);
    expect(summary.kpis.salesCount).toBe(2);
    expect(summary.kpis.proceedsEur).toBe(30);
    expect(summary.kpis.netProfitEur).toBe(-14);
    expect(rowProfitEur(full)).toBe(-20);
    expect(rowProfitEur(partial)).toBe(6);
  });

  it('leaves the purchase out of a restocked full return and still charges the shipping', () => {
    const restocked = row({
      restocked: true,
      refunds: [{ kind: 'full', amountEur: 40, feeRefundEur: 4, refundedOn: '2026-12-01' }],
    });
    expect(rowProfitEur(restocked)).toBe(-5);
    const summary = summarizeSales([restocked]);
    expect(summary.kpis.purchaseCostEur).toBe(0);
    expect(summary.kpis.netProfitEur).toBe(-5);
    expect(dac7Progress([restocked], 2026)).toEqual([]);
  });
});
