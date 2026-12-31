import { describe, expect, it } from 'vitest';
import type { Item, ListingSummary } from '../api/types';
import { buyerMessages } from './buyer-messages';

const today = '2027-01-02';
const item = (more: Partial<Item> = {}) => ({ status: 'LISTED', title: 'Jacke', ...more }) as Item;
const listing = (sellingPrice: number, ...suggested: (number | null)[]) =>
  [{ sellingPrice, projections: suggested.map((suggestedPrice) => ({ suggestedPrice })) }] as unknown as ListingSummary[];
const texts = (...args: Parameters<typeof buyerMessages>) => buyerMessages(args[0], args[1], today).map(({ text }) => text);

describe('buyerMessages', () => {
  it('names price and delivery only when they are certain', () => {
    expect(texts(item(), [])).toEqual(['Hallo, ja, „Jacke“ ist noch zu haben.']);
    expect(texts(item({ logisticsCaptured: true, shippingPossible: true }), listing(45, null, 45))).toEqual([
      'Hallo, ja, „Jacke“ ist noch zu haben. Der Preis ist 45,00 €. Versand ist möglich.',
    ]);
    expect(texts(item({ logisticsCaptured: true, pickupOnly: true }), listing(45, 49))).toEqual([
      'Hallo, ja, „Jacke“ ist noch zu haben. Nur Abholung, Versand ist nicht möglich.',
    ]);
  });

  it('tells the buyer and everyone else about a reservation until it ends', () => {
    const reserved = (reservedUntil: string) => item({ reservedFor: 'Anna', reservedUntil });
    expect(texts(reserved('2027-01-05'), [])).toEqual([
      'Hallo Anna, „Jacke“ ist bis einschließlich 05.01.2027 für dich reserviert.',
      'Hallo, „Jacke“ ist gerade reserviert. Wenn es nicht klappt, melde ich mich bei dir.',
    ]);
    expect(texts(reserved(today), [])[0]).toContain('nur noch heute');
    expect(buyerMessages(reserved('2027-01-01'), [], today).map(({ id }) => id)).toEqual(['available']);
  });

  it('follows a sale from thanks to shipping', () => {
    const sold = (more: Partial<Item>) => item({ status: 'SOLD', saleBuyer: 'Max', ...more });
    expect(texts(sold({ handoverStatus: 'open' }), [])).toEqual([
      'Hallo Max, danke für den Kauf. Ich melde mich, sobald „Jacke“ verschickt ist.',
    ]);
    expect(texts(sold({ handoverStatus: 'open', pickupOnly: true, saleBuyer: null }), [])).toEqual([
      'Hallo, „Jacke“ liegt für dich bereit. Wann passt dir die Abholung?',
    ]);
    expect(texts(sold({ handoverStatus: 'shipped', trackingNumber: '0034' }), [])).toEqual([
      'Hallo Max, „Jacke“ ist unterwegs zu dir. Die Sendungsnummer ist 0034. Viel Freude damit!',
    ]);
    expect(texts(sold({ handoverStatus: 'picked_up' }), [])).toEqual([]);
    expect(texts(item({ status: 'NEW' }), [])).toEqual([]);
  });
});
