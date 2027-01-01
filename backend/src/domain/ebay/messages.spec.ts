import { ebayMessagesEnabled, readBuyerMessages } from './messages';

const conversation = (latest: object, patch: object = {}) => ({
  conversationId: 'c1',
  referenceType: 'LISTING',
  referenceId: '123',
  latestMessage: {
    messageId: 'm1',
    messageBody: ' Noch da? ',
    createdDate: '2027-01-01T10:00:00.000Z',
    senderUsername: 'kaeufer',
    readStatus: false,
    ...latest,
  },
  ...patch,
});

describe('buyer messages', () => {
  it('keeps an unread buyer message with its listing', () => {
    expect(readBuyerMessages({ conversations: [conversation({})] }, 'verkauf_de')).toEqual([
      { messageId: 'm1', listingId: '123', text: 'Noch da?', sentAt: new Date('2027-01-01T10:00:00.000Z') },
    ]);
  });

  it('drops own, read and broken messages', () => {
    const conversations = [
      conversation({ senderUsername: 'Verkauf_DE' }),
      conversation({ readStatus: true }),
      conversation({ messageId: '' }),
      conversation({ createdDate: 'gestern' }),
      null,
    ];
    expect(readBuyerMessages({ conversations }, 'verkauf_de')).toEqual([]);
    expect(readBuyerMessages(null, null)).toEqual([]);
  });

  it('is on unless switched off', () => {
    expect([undefined, '', 'true', 'off', '0'].map(ebayMessagesEnabled)).toEqual([true, true, true, false, false]);
  });
});
