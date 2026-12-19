import { ApiRequestError } from '../../api/client';
import type {
  ChannelCard,
  ChannelPackage,
  DescriptionChannel,
  DescriptionQualityResult,
  EstimatedTimeToSale,
  ListingChannel,
  PriceDescriptionAlignment,
  ProjectionLifecycleState,
  SalesGoal,
  SecondhandMarketplace,
} from '../../api/types';

export const SHIPPING_PORTALS = new Set<SecondhandMarketplace>(['EBAY', 'VINTED']);

/**
 * Portale mit gespeicherter Kanal-Karte (Titel, Text, Preis und Status je
 * Portal). Das Backend speichert immer alle drei zusammen.
 */
export const CARD_MARKETS: ListingChannel[] = ['KLEINANZEIGEN', 'VINTED', 'EBAY'];
export const isCardMarket = (m: SecondhandMarketplace): m is ListingChannel => (CARD_MARKETS as string[]).includes(m);

/** Texte einer Karte lassen sich nur bis „kopiert“ ändern, danach steht die Anzeige. */
export const EDITABLE_CARD_STATES = new Set<ProjectionLifecycleState>(['DRAFT', 'COPIED']);

export interface CardState {
  id: string;
  status: ProjectionLifecycleState;
  externalPlatformId: string | null;
  canEndViaApi: boolean;
  externalStatus: string | null;
  lastSyncedAt: string | null;
  priceAdjusted: boolean;
}

export function syncFields(source: {
  externalStatus?: string | null;
  lastSyncedAt?: string | null;
  priceAdjusted?: boolean;
}): Pick<CardState, 'externalStatus' | 'lastSyncedAt' | 'priceAdjusted'> {
  return {
    externalStatus: source.externalStatus ?? null,
    lastSyncedAt: source.lastSyncedAt ?? null,
    priceAdjusted: source.priceAdjusted === true,
  };
}

export function ebayItemUrl(id: string | null | undefined): string | null {
  if (!id || !/^\d{10,15}$/.test(id)) return null;
  return `https://www.ebay.de/itm/${id}`;
}

export function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof ApiRequestError) return e.body.message;
  return e instanceof Error && e.message ? e.message : fallback;
}

export interface PortalTextConfig {
  titleChannel: ListingChannel;
  descChannel: DescriptionChannel;
  titleMax: number;
}

export const TEXT_CONFIGS: Partial<Record<SecondhandMarketplace, PortalTextConfig>> = {
  KLEINANZEIGEN: { titleChannel: 'KLEINANZEIGEN', descChannel: 'KLEINANZEIGEN', titleMax: 65 },
  EBAY: { titleChannel: 'EBAY', descChannel: 'EBAY', titleMax: 80 },
  VINTED: { titleChannel: 'VINTED', descChannel: 'VINTED', titleMax: 80 },
  MARKT_DE: { titleChannel: 'KLEINANZEIGEN', descChannel: 'GENERIC', titleMax: 80 },
  QUOKA: { titleChannel: 'KLEINANZEIGEN', descChannel: 'GENERIC', titleMax: 80 },
  FACEBOOK: { titleChannel: 'KLEINANZEIGEN', descChannel: 'GENERIC', titleMax: 100 },
};

export const GOALS: { value: SalesGoal; label: string }[] = [
  { value: 'BALANCED', label: 'Ausgewogen' },
  { value: 'FAST_SALE', label: 'Schnell verkaufen' },
  { value: 'MAX_PROFIT', label: 'Maximaler Erlös' },
  { value: 'MINIMAL_EFFORT', label: 'Minimaler Aufwand' },
];

export const DESCRIPTION_MAX = 1500;

export type TextLoadState = 'loading' | 'loaded' | 'error';

export interface PortalDraft {
  loadState: TextLoadState;
  title: string;
  description: string;
  quality: DescriptionQualityResult | null;
  priceAlignment: PriceDescriptionAlignment | null;
  /** Eigener Preis der Karte; null folgt dem Startpreis. */
  price: string | null;
  /** Abweichend vom gespeicherten Stand der Kanal-Karte. */
  dirty: boolean;
}

export const emptyDraft = (loadState: TextLoadState): PortalDraft => ({
  loadState,
  title: '',
  description: '',
  quality: null,
  priceAlignment: null,
  price: null,
  dirty: false,
});

export function draftFromCard(card: ChannelCard): PortalDraft {
  return {
    ...emptyDraft('loaded'),
    title: card.title,
    description: card.descriptionText,
    price: card.suggestedPrice === null ? null : card.suggestedPrice.toFixed(2),
  };
}

export function cardStates(pack: ChannelPackage): Partial<Record<ListingChannel, CardState>> {
  const states: Partial<Record<ListingChannel, CardState>> = {};
  for (const card of pack.cards) {
    if (card.id && card.status) {
      states[card.marketplaceId] = {
        id: card.id,
        status: card.status,
        externalPlatformId: card.externalPlatformId ?? null,
        canEndViaApi: card.canEndViaApi ?? false,
        ...syncFields(card),
      };
    }
  }
  return states;
}


export function parsePrice(v: string): number | null {
  const n = parseFloat(v.replace(',', '.'));
  return isNaN(n) || n <= 0 ? null : n;
}

export const FACT_LABELS: Record<string, string> = {
  category: 'Kategorie',
  size: 'Größe',
  brand: 'Marke',
  measurements: 'Maße',
  functionChecked: 'Funktion geprüft?',
};

export const FACT_PLACEHOLDERS: Record<string, string> = {
  size: 'z. B. M, 42 oder 98 cm',
  brand: 'z. B. Bosch, Nike',
  measurements: 'z. B. 80 × 40 × 30 cm',
};

export const FUNCTION_CHECKED_OPTIONS = [
  { value: 'ja', label: 'Ja, funktioniert' },
  { value: 'nein', label: 'Nein / nicht geprüft' },
];

export const CATEGORY_OPTIONS = ['Kleidung', 'Schuhe', 'Elektronik', 'Medien', 'Haushalt', 'Möbel', 'Sonstiges'].map((c) => ({ value: c, label: c }));

export const TIME_LABEL: Record<EstimatedTimeToSale, string> = {
  INSTANT: 'Sofort',
  FAST: 'Schnell',
  MEDIUM: 'Mittel',
  SLOW: 'Langsam',
};
