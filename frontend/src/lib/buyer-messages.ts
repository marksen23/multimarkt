import type { Item, ListingSummary } from '../api/types';
import { formatEuro } from './format';
import { localDay, reservationOf } from './reservation';

export interface BuyerMessage {
  id: 'available' | 'reserved' | 'taken' | 'thanks' | 'pickup' | 'shipped';
  label: string;
  text: string;
}

const germanDay = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');

/** Nur ein Preis, der auf allen Portalen gleich ist. Sonst nennt der Text womöglich den falschen. */
function commonPrice(listings: ListingSummary[]): number | null {
  const listing = listings[0];
  if (!listing) return null;
  const same = listing.projections.every(
    ({ suggestedPrice }) => suggestedPrice == null || Number(suggestedPrice) === Number(listing.sellingPrice),
  );
  return same ? Number(listing.sellingPrice) : null;
}

/** Nur was der Verkäufer erfasst hat. Ohne Angabe zu Versand oder Abholung sagt der Text nichts dazu. */
function deliverySentence(item: Item): string | null {
  if (!item.logisticsCaptured) return null;
  if (item.pickupOnly || item.logisticsBulky) return 'Nur Abholung, Versand ist nicht möglich.';
  return item.shippingPossible ? 'Versand ist möglich.' : null;
}

const join = (...parts: (string | null | false)[]) => parts.filter(Boolean).join(' ');

/** Fertige Nachrichten, die zum Stand des Artikels passen. */
export function buyerMessages(item: Item, listings: ListingSummary[], today = localDay()): BuyerMessage[] {
  const name = `„${item.title ?? 'der Artikel'}“`;

  if (item.status === 'READY' || item.status === 'LISTED') {
    const reservation = reservationOf(item);
    if (reservation && reservation.reservedUntil >= today) {
      const { reservedFor, reservedUntil } = reservation;
      return [
        {
          id: 'reserved',
          label: 'An die Person mit der Reservierung',
          text:
            reservedUntil === today
              ? `Hallo ${reservedFor}, ${name} ist nur noch heute für dich reserviert. Hast du noch Interesse?`
              : `Hallo ${reservedFor}, ${name} ist bis einschließlich ${germanDay(reservedUntil)} für dich reserviert.`,
        },
        {
          id: 'taken',
          label: 'An alle anderen',
          text: `Hallo, ${name} ist gerade reserviert. Wenn es nicht klappt, melde ich mich bei dir.`,
        },
      ];
    }
    const price = commonPrice(listings);
    return [
      {
        id: 'available',
        label: 'Noch zu haben',
        text: join(
          `Hallo, ja, ${name} ist noch zu haben.`,
          price != null && price > 0 && `Der Preis ist ${formatEuro(price)}.`,
          deliverySentence(item),
        ),
      },
    ];
  }

  if (item.status !== 'SOLD') return [];
  const hello = item.saleBuyer ? `Hallo ${item.saleBuyer}` : 'Hallo';
  if (item.handoverStatus === 'shipped') {
    return [
      {
        id: 'shipped',
        label: 'Verschickt',
        text: join(
          `${hello}, ${name} ist unterwegs zu dir.`,
          item.trackingNumber && `Die Sendungsnummer ist ${item.trackingNumber}.`,
          'Viel Freude damit!',
        ),
      },
    ];
  }
  if (item.handoverStatus !== 'open') return [];
  return item.pickupOnly || item.logisticsBulky
    ? [{ id: 'pickup', label: 'Abholbereit', text: `${hello}, ${name} liegt für dich bereit. Wann passt dir die Abholung?` }]
    : [{ id: 'thanks', label: 'Danke für den Kauf', text: `${hello}, danke für den Kauf. Ich melde mich, sobald ${name} verschickt ist.` }];
}
