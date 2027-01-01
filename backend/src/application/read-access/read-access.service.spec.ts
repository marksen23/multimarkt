import { ReadAccessService } from './read-access.service';

/** Steht in jedem Feld, das nicht nach außen darf. */
const SECRET = 'GEHEIM';

const item = {
  id: 'i1',
  title: 'Jacke',
  status: 'SOLD',
  saleBuyer: SECRET,
  saleNotes: SECRET,
  privateNote: SECRET,
  reservedFor: SECRET,
  postalCode: SECRET,
  pickupNote: SECRET,
  purchaseUrl: SECRET,
};

function service() {
  const query: Record<string, jest.Mock> = { getManyAndCount: jest.fn(async () => [[item], 7]) };
  for (const name of ['where', 'andWhere', 'orderBy', 'take']) query[name] = jest.fn(() => query);
  const manager = {
    createQueryBuilder: () => query,
    findOneBy: jest.fn(async () => item),
    find: async () => [{ attributeKey: 'brand', attributeValue: 'Acme', truthState: 'USER_CONFIRMED' }],
  };
  const read = new ReadAccessService(
    { manager } as never,
    { forItemIds: async () => new Map(), forItem: async () => [] } as never,
    {
      overview: async () => ({
        period: 'all',
        kpis: { salesCount: 1 },
        expenses: { totalEur: 3, profitAfterExpensesEur: 4, items: [{ note: SECRET }] },
        items: [{ id: 'i1', title: 'Jacke', buyer: SECRET, notes: SECRET, paymentMethod: SECRET, netProfitEur: 7 }],
      }),
    } as never,
    {
      forUser: async () => ({
        groups: [{ id: 'PRICE_MISSING', entries: [{ kind: 'item', reason: 'SET_PRICE', staleDays: null, item }] }],
        handovers: [
          { bundleTitle: null, buyer: SECRET, portal: 'eBay', method: 'shipping', parts: [{ itemId: 'i1', title: 'Jacke', storageLocation: 'Regal 2', privateNote: SECRET }] },
        ],
      }),
    } as never,
    {
      status: async () => ({
        dependencies: { database: 'ok', redis: 'ok' },
        ebay: { connected: true, health: 'ok' },
        jobs: [{ label: 'Sicherung', lastFailureError: SECRET }],
        disks: [{ path: SECRET }],
        warnings: [],
      }),
    } as never,
  );
  return { read, query, manager };
}

describe('ReadAccessService', () => {
  it('gibt weder Käufer noch Notizen noch Pfade heraus', async () => {
    const { read } = service();
    const all = [
      await read.searchItems('u1', { limit: 5 }),
      await read.item('u1', 'i1'),
      await read.salesReport('u1', 'all'),
      await read.openTasks('u1'),
      await read.systemStatus(),
    ];
    expect(JSON.stringify(all)).not.toContain(SECRET);
    expect(all[2]).toMatchObject({ sales: [{ itemId: 'i1', netProfitEur: 7 }], expensesTotalEur: 3 });
    expect(all[3]).toMatchObject({ handovers: [{ items: [{ title: 'Jacke', storageLocation: 'Regal 2' }] }] });
  });

  it('sucht nur im Bestand des Nutzers und nennt die Zahl aller Treffer', async () => {
    const { read, query, manager } = service();
    expect(await read.searchItems('u1', { text: ' Jacke ', limit: 5 })).toMatchObject({ total: 7 });
    expect(query.where).toHaveBeenCalledWith('i.userId = :userId', { userId: 'u1' });
    expect(query.andWhere).toHaveBeenCalledWith(expect.any(String), { text: 'Jacke' });
    await read.item('u1', 'i1');
    expect(manager.findOneBy).toHaveBeenCalledWith(expect.anything(), { id: 'i1', userId: 'u1' });
  });
});
