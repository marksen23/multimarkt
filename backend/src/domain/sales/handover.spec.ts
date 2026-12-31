import { groupHandovers, HandoverRow } from './handover';

function row(overrides: Partial<HandoverRow> = {}): HandoverRow {
  return {
    id: 'a',
    title: 'Jacke',
    storageLocation: 'Regal 2',
    privateNote: null,
    buyer: null,
    portal: null,
    pickup: false,
    soldOn: '2026-12-20',
    bundleId: null,
    bundleTitle: null,
    ...overrides,
  };
}

describe('groupHandovers', () => {
  it('keeps single items apart and in order', () => {
    const entries = groupHandovers([row({ buyer: 'Max', portal: 'eBay' }), row({ id: 'b', pickup: true })]);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ buyer: 'Max', portal: 'eBay', method: 'shipping', bundleTitle: null });
    expect(entries[1]).toMatchObject({ method: 'pickup' });
  });

  it('turns a sold bundle into one shipment with every location', () => {
    const bundle = { bundleId: 'x', bundleTitle: 'Winterpaket' };
    const entries = groupHandovers([
      row(bundle),
      row({ id: 'c' }),
      row({ id: 'b', storageLocation: 'Keller', ...bundle }),
    ]);
    expect(entries).toHaveLength(2);
    expect(entries[0].bundleTitle).toBe('Winterpaket');
    expect(entries[0].parts.map((part) => part.storageLocation)).toEqual(['Regal 2', 'Keller']);
  });
});
