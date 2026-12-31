import { buffer } from 'node:stream/consumers';
import { DataSource } from 'typeorm';
import { SalesArchiveService } from './sales-archive.service';
import type { SalesOverviewService } from './sales-overview.service';

const now = new Date('2027-01-02T12:00:00.000Z');
const expense = { id: 'expense-1', spentOn: '2026-03-04', amountEur: 12.5, category: 'packaging', note: 'Kartons; groß/klein', receiptCount: 2 };

function receipt(overrides: Record<string, unknown>) {
  return { id: 'r', filename: 'Rechnung.pdf', expense_id: null, item_id: null, title: null, purchased_on: null, ...overrides };
}

type Find = (options: { where: { id: string } }) => Promise<{ content: Buffer } | null>;

function setup(rows: unknown[], find: Find = async ({ where }) => ({ content: Buffer.from(`inhalt-${where.id}`) })) {
  const findOne = jest.fn(find);
  const query = jest.fn(async () => rows);
  const overview = jest.fn(async () => ({
    from: '2026-01-01',
    to: '2026-12-31',
    items: [{ id: 'sold-item', saleDate: '2026-05-06', channel: 'eBay', title: 'Lampe', refunds: [] }],
    expenses: { items: [expense] },
  }));
  const service = new SalesArchiveService(
    { query, getRepository: () => ({ findOne }) } as unknown as DataSource,
    { overview } as unknown as SalesOverviewService,
  );
  return { service, query, overview, findOne };
}

describe('SalesArchiveService', () => {
  it('collects the receipts of the period under readable, unique names', async () => {
    const { service, overview, query, findOne } = setup([
      receipt({ id: 'r1', expense_id: 'expense-1' }),
      receipt({ id: 'r2', expense_id: 'expense-1', filename: 'rechnung.pdf' }),
      receipt({ id: 'r3', expense_id: 'expense-2025' }),
      receipt({ id: 'r4', item_id: 'sold-item', title: 'Lampe', purchased_on: '2025-11-01' }),
      receipt({ id: 'r5', item_id: 'bought-item', title: null, purchased_on: '2026-12-31' }),
      receipt({ id: 'r6', item_id: 'other-item', title: 'Alt', purchased_on: '2025-11-01' }),
    ]);
    const archive = await service.archive('user-1', 'last_year', now);
    const zip = (await buffer(archive.content)).toString('utf8');

    expect(overview).toHaveBeenCalledWith('user-1', 'last_year', now);
    expect(query).toHaveBeenCalledWith(expect.any(String), ['user-1']);
    expect(findOne.mock.calls.map(([options]) => options.where)).toEqual(
      ['r1', 'r2', 'r4', 'r5'].map((id) => ({ id, userId: 'user-1' })),
    );
    expect(archive.filename).toBe('unterlagen-2026-01-01_2026-12-31.zip');
    const first = 'belege/ausgaben/2026-03-04 Kartons; groß klein - Rechnung.pdf';
    const second = 'belege/ausgaben/2026-03-04 Kartons; groß klein - rechnung (2).pdf';
    expect(zip).toContain(`04.03.2026;Verpackung;"Kartons; groß/klein";12,50;"${first}, ${second}"`);
    expect(zip).toContain(`${second}inhalt-r2`);
    expect(zip).toContain('belege/einkauf/2025-11-01 Lampe - Rechnung.pdfinhalt-r4');
    expect(zip).toContain('belege/einkauf/2026-12-31 Artikel bought-i - Rechnung.pdfinhalt-r5');
  });

  it('skips a receipt that is gone and never ends cleanly after a database error', async () => {
    const rows = [receipt({ id: 'r1', expense_id: 'expense-1' })];
    const gone = await setup(rows, async () => null).service.archive('user-1', undefined, now);
    expect((await buffer(gone.content)).subarray(-22, -18).toString('hex')).toBe('504b0506');

    const broken = await setup(rows, () => Promise.reject(new Error('weg'))).service.archive('user-1', undefined, now);
    await expect(buffer(broken.content)).rejects.toThrow('weg');
  });
});
