import type { ItemAttributeEntity, ItemEntity } from '../../infrastructure/database/entities';

/** Herkunft übernommener Merkmale. Sie sind Vorschläge, kein Mensch hat sie am neuen Stück bestätigt. */
export const COPY_SOURCE = 'copy';

/** Unter der Grenze, ab der die Prüfung ein Merkmal nicht mehr als unsicher zeigt. */
const COPY_CONFIDENCE = 0.5;

/** Gilt nur für das einzelne Stück oder entsteht aus seinen Fotos. */
const PIECE_ONLY = new Set(['condition', 'visible_defects', 'functionChecked', 'title', 'description', 'searchTerms']);

/**
 * Was ein ähnlicher Artikel vom Vorbild übernimmt: Titel, Lagerort und
 * Versandangaben. Einkauf, Verkauf, Zustand und Reservierung bleiben leer.
 */
export function copyItemFields(source: ItemEntity) {
  return {
    title: source.title,
    storageLocation: source.storageLocation,
    weightGrams: source.weightGrams,
    lengthCm: source.lengthCm,
    widthCm: source.widthCm,
    heightCm: source.heightCm,
    logisticsBulky: source.logisticsBulky,
    pickupOnly: source.pickupOnly,
    shippingPossible: source.shippingPossible,
    postalCode: source.postalCode,
    logisticsCaptured: source.logisticsCaptured,
    pickupNote: source.pickupNote,
    returnPolicyText: source.returnPolicyText,
    paymentMethodNote: source.paymentMethodNote,
    shippingCostEur: source.shippingCostEur,
    packageSize: source.packageSize,
    listingTemplateId: source.listingTemplateId,
    listingFieldsManual: source.listingFieldsManual,
  };
}

type Attribute = Pick<ItemAttributeEntity, 'attributeKey' | 'attributeValue'>;

export function copyAttributes(source: Attribute[]) {
  return source
    .filter(({ attributeKey, attributeValue }) => attributeValue && !PIECE_ONLY.has(attributeKey))
    .map(({ attributeKey, attributeValue }) => ({
      attributeKey,
      attributeValue,
      truthState: 'INFERRED' as const,
      source: COPY_SOURCE,
      confidence: COPY_CONFIDENCE,
    }));
}
