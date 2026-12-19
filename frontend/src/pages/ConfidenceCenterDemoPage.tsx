import { useState } from 'react';
import { ConfidenceCenter } from '../components/ConfidenceCenter';
import type { ItemDetail } from '../api/types';

const initialDetail: ItemDetail = {
  item: {
    id: 'demo-item-1',
    userId: 'demo-user',
    status: 'REVIEW_REQUIRED',
    title: 'Herrenjacke, schwarz',
    condition: null,
    purchasePriceEur: null,
    purchasePortal: null,
    purchaseDate: null,
    purchaseCondition: null,
    purchaseUrl: null,
    saleProceedsEur: null,
    salePortal: null,
    saleFeeEur: null,
    saleFeeSource: null,
    saleShippingEur: null,
    saleShippingSource: null,
    saleBuyerShippingEur: null,
    salePaymentMethod: null,
    salePurchasePriceEur: null,
    saleNetProfitEur: null,
    saleDate: null,
    saleBuyer: null,
    saleNotes: null,
    soldAt: null,
    weightGrams: null,
    lengthCm: null,
    widthCm: null,
    heightCm: null,
    logisticsBulky: false,
    pickupOnly: false,
    shippingPossible: false,
    postalCode: null,
    logisticsCaptured: false,
    analysisStatus: null,
    analysisError: null,
    analysisHint: null,
    pickupNote: null,
    returnPolicyText: null,
    paymentMethodNote: null,
    shippingCostEur: null,
    packageSize: null,
    listingTemplateId: null,
    listingFieldsManual: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  listings: [],
  photos: [],
  attributes: [
    {
      id: 'a1',
      itemId: 'demo-item-1',
      attributeKey: 'category',
      attributeValue: 'Kleidung',
      truthState: 'INFERRED',
      source: 'mock-gemini-vision-stub-v1',
      confidence: null,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'a1b',
      itemId: 'demo-item-1',
      attributeKey: 'categoryDetail',
      attributeValue: 'Bekleidung > Herren > Jacken',
      truthState: 'INFERRED',
      source: 'mock-gemini-vision-stub-v1',
      confidence: null,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'a2',
      itemId: 'demo-item-1',
      attributeKey: 'color',
      attributeValue: 'Schwarz',
      truthState: 'INFERRED',
      source: 'mock-gemini-vision-stub-v1',
      confidence: null,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'a3',
      itemId: 'demo-item-1',
      attributeKey: 'material',
      attributeValue: 'Polyester',
      truthState: 'INFERRED',
      source: 'mock-gemini-vision-stub-v1',
      confidence: null,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'a4',
      itemId: 'demo-item-1',
      attributeKey: 'brand',
      attributeValue: null,
      truthState: 'UNKNOWN',
      source: 'mock-gemini-vision-stub-v1',
      confidence: null,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'a5',
      itemId: 'demo-item-1',
      attributeKey: 'size',
      attributeValue: null,
      truthState: 'UNKNOWN',
      source: 'mock-gemini-vision-stub-v1',
      confidence: null,
      createdAt: new Date().toISOString(),
    },
  ],
};

/**
 * Reine Design-/Demo-Seite (kein Backend-Call) — zeigt das Confidence
 * Center mit realistischen Beispieldaten, damit das Ampelsystem auch ohne
 * laufende DB/Backend begutachtet werden kann.
 */
export function ConfidenceCenterDemoPage() {
  const [detail, setDetail] = useState(initialDetail);
  const [saving, setSaving] = useState(false);

  return (
    <ConfidenceCenter
      detail={detail}
      saving={saving}
      onConfirmCondition={async (condition) => {
        setSaving(true);
        await new Promise((r) => setTimeout(r, 400));
        setDetail((prev) => ({ ...prev, item: { ...prev.item, condition } }));
        setSaving(false);
      }}
      onConfirmAttribute={async (key, value) => {
        setSaving(true);
        await new Promise((r) => setTimeout(r, 400));
        setDetail((prev) => {
          const nextValue = value ?? prev.attributes.find((a) => a.attributeKey === key)?.attributeValue ?? null;
          const exists = prev.attributes.some((a) => a.attributeKey === key);
          const confirmed = {
            id: key,
            itemId: prev.item.id,
            attributeKey: key,
            attributeValue: nextValue,
            truthState: 'USER_CONFIRMED' as const,
            source: 'USER_INPUT',
            confidence: null,
            createdAt: new Date().toISOString(),
          };
          return {
            ...prev,
            attributes: exists
              ? prev.attributes.map((a) => (a.attributeKey === key ? { ...a, ...confirmed } : a))
              : [...prev.attributes, confirmed],
          };
        });
        setSaving(false);
      }}
    />
  );
}
