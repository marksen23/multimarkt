export interface PushMessage {
  title: string;
  body: string;
  /** Seite in der App, die ein Tipp öffnet. */
  url: string;
  /** Gleicher tag ersetzt eine ältere Mitteilung auf dem Gerät. */
  tag: string;
}

/** `keys` gelten nach dem Versand als gemeldet, Angebote an ihrer eigenen Zeile, der Rest in push_notices. */
export interface PushNotice extends PushMessage {
  keys: string[];
}

export interface NewSale {
  id: string;
  title: string | null;
  salePriceEur: number;
  matched: boolean;
}

export interface NewOffer {
  id: string;
  watchId: string;
  keywords: string;
  title: string;
  priceEur: number;
}

export const ALERT_PREFIX = 'alert:';
export const SALE_PREFIX = 'sale:';
export const OFFER_PREFIX = 'offer:';
const MAX_TITLE = 80;

/** Nur diese Hinweise aus dem Betriebsstatus klingeln. Der Rest bleibt in der App. */
const ALERTS: Record<string, { title: string; body: string }> = {
  'job.backup.failed': {
    title: 'Sicherung fehlgeschlagen',
    body: 'Die letzte Sicherung hat nicht geklappt. Den Grund zeigt die Einrichtung.',
  },
  'job.backup.stale': {
    title: 'Sicherung überfällig',
    body: 'Es gab länger keine erfolgreiche Sicherung. In der Einrichtung kannst du sie starten.',
  },
  'ebay.refresh_expired': {
    title: 'eBay-Verbindung abgelaufen',
    body: 'Neue Verkäufe werden nicht mehr erkannt. In der Einrichtung neu verbinden.',
  },
  'ebay.invalid': {
    title: 'eBay-Verbindung ungültig',
    body: 'Neue Verkäufe werden nicht mehr erkannt. In der Einrichtung neu verbinden.',
  },
};

export function alertNotices(codes: readonly string[]): PushNotice[] {
  return codes
    .filter((code) => Object.hasOwn(ALERTS, code))
    .map((code) => ({ ...ALERTS[code], url: '/einrichtung', tag: code, keys: [`${ALERT_PREFIX}${code}`] }));
}

/** Mehrere Verkäufe aus einem Durchgang werden eine Mitteilung. */
export function saleNotice(sales: readonly NewSale[]): PushNotice | null {
  if (sales.length === 0) return null;
  const keys = sales.map((sale) => `${SALE_PREFIX}${sale.id}`);
  const base = { url: '/', tag: keys[0], keys };
  if (sales.length > 1) {
    const names = sales.slice(0, 3).map(nameOf).join(', ');
    const rest = sales.length > 3 ? ` und ${sales.length - 3} weitere` : '';
    return { ...base, title: `${sales.length} Verkäufe auf eBay erkannt`, body: `${names}${rest}. In der App bestätigen.` };
  }
  const [sale] = sales;
  return {
    ...base,
    title: 'Verkauf auf eBay erkannt',
    body: `${nameOf(sale)} für ${euro(sale.salePriceEur)}. ${
      sale.matched ? 'In der App bestätigen.' : 'Dazu gibt es keinen passenden Artikel.'
    }`,
  };
}

/** Neue Treffer eines Durchgangs: eine Mitteilung je Suchauftrag. */
export function offerNotices(offers: readonly NewOffer[]): PushNotice[] {
  return [...new Set(offers.map((offer) => offer.watchId))].map((watchId) => {
    const found = offers.filter((offer) => offer.watchId === watchId);
    const lines = found.slice(0, 3).map((offer) => `${nameOf(offer)} für ${euro(offer.priceEur)}`);
    const rest = found.length > 3 ? ` und ${found.length - 3} weitere` : '';
    return {
      title: found.length === 1 ? `Neues Angebot: ${found[0].keywords}` : `${found.length} neue Angebote: ${found[0].keywords}`,
      body: `${lines.join(', ')}${rest}`,
      url: `/ankauf?auftrag=${watchId}`,
      tag: `watch:${watchId}`,
      keys: found.map((offer) => `${OFFER_PREFIX}${offer.id}`),
    };
  });
}

function nameOf(sale: { title: string | null }): string {
  const title = sale.title?.trim() || 'Artikel ohne Titel';
  return title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 1)}…` : title;
}

function euro(value: number): string {
  return `${value.toFixed(2).replace('.', ',')} €`;
}
