/** Lesen der Käufernachrichten. Die App schreibt und löscht nichts. */
export const EBAY_MESSAGE_SCOPE = 'https://api.ebay.com/oauth/api_scope/commerce.message';

/** An, solange die Variable nicht ausdrücklich ausschaltet. Aus fragt auch das Recht nicht mehr an. */
export function ebayMessagesEnabled(value: string | null | undefined): boolean {
  return !['false', '0', 'off', 'no'].includes((value ?? '').trim().toLowerCase());
}

export interface BuyerMessage {
  messageId: string;
  listingId: string | null;
  text: string;
  sentAt: Date;
}

/** Liest getConversations. Eigene, gelesene und unvollständige Nachrichten fallen weg. */
export function readBuyerMessages(body: unknown, ownUsername: string | null): BuyerMessage[] {
  const list = (body as { conversations?: unknown } | null)?.conversations;
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry) => {
    const conversation = (entry ?? {}) as Record<string, unknown>;
    const latest = (conversation.latestMessage ?? {}) as Record<string, unknown>;
    const messageId = text(latest.messageId);
    const sentAt = new Date(text(latest.createdDate) ?? '');
    const own = ownUsername != null && text(latest.senderUsername)?.toLowerCase() === ownUsername.toLowerCase();
    if (!messageId || Number.isNaN(sentAt.getTime()) || own || latest.readStatus === true) return [];
    return [
      {
        messageId,
        listingId: conversation.referenceType === 'LISTING' ? text(conversation.referenceId) : null,
        text: text(latest.messageBody) ?? '',
        sentAt,
      },
    ];
  });
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
