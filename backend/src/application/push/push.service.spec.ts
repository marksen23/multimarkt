import type { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';
import type { AnkaufWatchOfferEntity, DetectedEbaySaleEntity, PushNoticeEntity, PushSubscriptionEntity } from '../../infrastructure/database/entities';
import type { NewQuestion } from '../../domain/push/notices';
import type { EbayQuestionService } from '../ebay/ebay-question.service';
import type { OpsStatusService } from '../ops-status/ops-status.service';
import type { PushResult, PushSender } from './push-sender';
import { PushService } from './push.service';

const USER = '00000000-0000-0000-0000-000000000000';

function setup(options: { devices?: string[]; codes?: string[]; sales?: Partial<DetectedEbaySaleEntity>[]; offers?: object[]; questions?: NewQuestion[]; result?: PushResult | PushResult[] }) {
  const state = {
    devices: (options.devices ?? ['a']).map((id) => ({ id, createdAt: new Date() })) as PushSubscriptionEntity[],
    codes: options.codes ?? [],
    known: [] as string[],
  };
  const results = Array.isArray(options.result) ? options.result : null;
  const send = jest.fn(async (target: { id?: string }, _message: { title: string }) =>
    results ? results[state.devices.findIndex((device) => device.id === target.id)] : ((options.result as PushResult) ?? 'delivered'),
  );
  const removed: string[] = [];
  const builder: Record<string, jest.Mock> = {};
  for (const name of ['where', 'andWhere', 'orderBy']) builder[name] = jest.fn(() => builder);
  builder.getMany = jest.fn(async () => (options.sales ?? []).filter((sale) => !state.known.includes(`sale:${sale.id}`)));
  const announced: string[] = [];
  const offerBuilder: Record<string, jest.Mock> = {};
  for (const name of ['innerJoinAndSelect', 'where', 'andWhere', 'orderBy']) offerBuilder[name] = jest.fn(() => offerBuilder);
  offerBuilder.getMany = jest.fn(async () =>
    ((options.offers ?? []) as { id: string }[]).filter((offer) => !announced.includes(offer.id)),
  );
  const service = new PushService(
    { send } as unknown as PushSender,
    { status: async () => ({ warnings: state.codes.map((code) => ({ code })) }) } as unknown as OpsStatusService,
    { unreadSince: async () => options.questions ?? [] } as unknown as EbayQuestionService,
    { get: () => USER } as unknown as ConfigService,
    {
      find: async () => [...state.devices],
      delete: async (ids: string[]) => removed.push(...ids),
      upsert: jest.fn(),
    } as unknown as Repository<PushSubscriptionEntity>,
    {
      findBy: async () => state.known.map((noticeKey) => ({ noticeKey })),
      upsert: async (rows: { noticeKey: string }[]) => state.known.push(...rows.map((row) => row.noticeKey)),
      delete: async ({ noticeKey }: { noticeKey: { value: string[] } }) => {
        state.known = state.known.filter((key) => !noticeKey.value.includes(key));
      },
    } as unknown as Repository<PushNoticeEntity>,
    { createQueryBuilder: () => builder } as unknown as Repository<DetectedEbaySaleEntity>,
    {
      createQueryBuilder: () => offerBuilder,
      update: async ({ id }: { id: { value: string[] } }) => announced.push(...id.value),
    } as unknown as Repository<AnkaufWatchOfferEntity>,
  );
  return { service, state, send, removed };
}

describe('PushService.notifyDue', () => {
  it('meldet eine Störung einmal und nach der Behebung erneut', async () => {
    const { service, state, send } = setup({ codes: ['job.backup.failed'] });
    await service.notifyDue();
    await service.notifyDue();
    expect(send).toHaveBeenCalledTimes(1);
    state.codes = [];
    await service.notifyDue();
    state.codes = ['job.backup.failed'];
    await service.notifyDue();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('hält eine Störung nicht für behoben, wenn der Status unlesbar war', async () => {
    const { service, state, send } = setup({ codes: ['ebay.invalid'] });
    await service.notifyDue();
    state.codes = ['check.ebay'];
    await service.notifyDue();
    state.codes = ['ebay.invalid'];
    await service.notifyDue();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('meldet einen erkannten Verkauf einmal', async () => {
    const { service, send } = setup({ sales: [{ id: 's1', title: 'Lampe', salePriceEur: 25, status: 'pending' }] });
    await service.notifyDue();
    await service.notifyDue();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1].title).toBe('Verkauf auf eBay erkannt');
  });

  it('meldet jede Käuferfrage einmal, mit Artikel', async () => {
    const { service, send } = setup({
      questions: [
        { id: 'm1', text: 'Ist die Lampe\nnoch da?', item: { id: 'i1', title: 'Lampe' } },
        { id: 'm2', text: '', item: null },
      ],
    });
    expect(await service.notifyDue()).toBe(2);
    expect(await service.notifyDue()).toBe(0);
    expect(send.mock.calls.map(([, message]) => message)).toEqual([
      expect.objectContaining({ title: 'Frage zu: Lampe', body: 'Ist die Lampe noch da?', url: '/items/i1' }),
      expect.objectContaining({ title: 'Neue Nachricht auf eBay', url: '/' }),
    ]);
  });

  it('meldet neue Angebote je Suchauftrag einmal', async () => {
    const offer = (id: string, watchId: string, keywords: string) => ({
      id,
      watchId,
      title: `Angebot ${id}`,
      priceEur: 20,
      watch: { keywords },
    });
    const { service, state, send } = setup({
      offers: [offer('o1', 'w1', 'Lampe'), offer('o2', 'w1', 'Lampe'), offer('o3', 'w2', 'Jacke')],
    });
    expect(await service.notifyDue()).toBe(2);
    expect(await service.notifyDue()).toBe(0);
    expect(send.mock.calls.map(([, message]) => message.title)).toEqual(['2 neue Angebote: Lampe', 'Neues Angebot: Jacke']);
    expect(state.known).toEqual([]);
  });

  it('versucht es erneut, wenn kein Gerät erreicht wurde', async () => {
    const { service, send } = setup({ codes: ['job.backup.failed'], result: 'failed' });
    expect(await service.notifyDue()).toBe(0);
    await service.notifyDue();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('entfernt abgemeldete Geräte und schickt ihnen nichts mehr', async () => {
    const { service, send, removed } = setup({
      devices: ['alt', 'neu'],
      codes: ['job.backup.failed', 'ebay.invalid'],
      result: ['gone', 'delivered'],
    });
    expect(await service.notifyDue()).toBe(2);
    expect(removed).toEqual(['alt']);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('prüft nichts, solange kein Gerät angemeldet ist', async () => {
    const { service, send } = setup({ devices: [], codes: ['job.backup.failed'] });
    expect(await service.notifyDue()).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('PushService.subscribe', () => {
  it('lehnt fremde Adressen ab', async () => {
    const { service } = setup({});
    const target = { endpoint: 'https://10.0.0.5/x', p256dh: 'x', auth: 'y' };
    await expect(service.subscribe(USER, target)).rejects.toThrow('keine bekannte Push-Adresse');
  });
});
