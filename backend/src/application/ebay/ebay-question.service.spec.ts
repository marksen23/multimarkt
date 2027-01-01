import type { DataSource } from 'typeorm';
import { EbayMessageClient } from '../../marketplaces/ebay/ebay-message.client';
import { EbayQuestionService } from './ebay-question.service';
import type { EbaySetupService } from './ebay-setup.service';

const SINCE = new Date('2027-01-01T00:00:00.000Z');

function setup(access: object | null, response: () => Response) {
  const client = new EbayMessageClient();
  const fetchMock = jest.fn(async (_url: URL) => response());
  client.bindFetch(fetchMock as unknown as typeof fetch);
  const service = new EbayQuestionService(
    { prepareMessageAccess: async () => access } as unknown as EbaySetupService,
    client,
    { query: async (_sql: string, [, id]: string[]) => (id === '123' ? [{ id: 'i1', title: 'Lampe' }] : []) } as unknown as DataSource,
  );
  return { service, fetchMock };
}

const ACCESS = { accessToken: 't', environment: null, ownUsername: 'verkauf_de' };
const message = (messageId: string, createdDate: string, referenceId: string) => ({
  referenceType: 'LISTING',
  referenceId,
  latestMessage: { messageId, messageBody: 'Noch da?', createdDate, senderUsername: 'k', readStatus: false },
});

describe('EbayQuestionService', () => {
  it('asks for unread member messages and links the item, without older ones', async () => {
    const { service, fetchMock } = setup(ACCESS, () =>
      Response.json({
        conversations: [
          message('neu', '2027-01-01T10:00:00.000Z', '123'),
          message('fremd', '2027-01-01T11:00:00.000Z', '999'),
          message('alt', '2026-12-01T10:00:00.000Z', '123'),
        ],
      }),
    );
    await expect(service.unreadSince('u', SINCE)).resolves.toEqual([
      { id: 'neu', text: 'Noch da?', item: { id: 'i1', title: 'Lampe' } },
      { id: 'fremd', text: 'Noch da?', item: null },
    ]);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'https://api.ebay.com/commerce/message/v1/conversation?conversation_type=FROM_MEMBERS&conversation_status=UNREAD&limit=50',
    );
  });

  it('stays quiet without access and when eBay fails', async () => {
    const without = setup(null, () => Response.json({}));
    await expect(without.service.unreadSince('u', SINCE)).resolves.toEqual([]);
    expect(without.fetchMock).not.toHaveBeenCalled();
    const failing = setup(ACCESS, () => Response.json({ errors: [{ errorId: 1, message: 'kaputt' }] }, { status: 500 }));
    await expect(failing.service.unreadSince('u', SINCE)).resolves.toEqual([]);
  });
});
