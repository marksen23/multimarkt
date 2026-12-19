import {
  appendListingNotes,
  applyTemplateToItem,
  matchListingTemplate,
} from './listing-template';

const templates = [
  { id: 'global', categoryFilter: null, isDefault: true },
  { id: 'clothes', categoryFilter: 'Kleidung', isDefault: true },
  { id: 'books-plain', categoryFilter: 'Medien', isDefault: false },
];

describe('matchListingTemplate', () => {
  it('prefers the default template of the item category', () => {
    expect(matchListingTemplate(templates, 'Kleidung')?.id).toBe('clothes');
  });

  it('falls back to the global default', () => {
    expect(matchListingTemplate(templates, 'Elektronik')?.id).toBe('global');
  });

  it('uses a scoped template when no default matches', () => {
    const scoped = [
      { id: 'media', categoryFilter: 'Medien', isDefault: false },
      { id: 'other', categoryFilter: 'Sonstiges', isDefault: false },
    ];
    expect(matchListingTemplate(scoped, 'Medien')?.id).toBe('media');
  });
});

describe('applyTemplateToItem', () => {
  const template = {
    deliveryMode: 'pickup' as const,
    weightGrams: 400,
    lengthCm: 20,
    widthCm: 15,
    heightCm: 5,
    logisticsBulky: false,
    shippingCostEur: 0,
    packageSize: 'Päckchen',
    pickupNote: 'Abholung nach Absprache.',
    returnPolicyText: 'Keine Rückgabe.',
    paymentMethodNote: 'Bar bei Abholung',
  };

  const emptyItem = {
    logisticsCaptured: false,
    pickupOnly: false,
    shippingPossible: false,
    logisticsBulky: false,
    weightGrams: null,
    lengthCm: null,
    widthCm: null,
    heightCm: null,
    shippingCostEur: null,
    packageSize: null,
    pickupNote: null,
    returnPolicyText: null,
    paymentMethodNote: null,
    listingFieldsManual: [] as string[],
  };

  it('fills empty listing fields from the template', () => {
    const result = applyTemplateToItem(emptyItem, template, { overwrite: false });
    expect(result.patch.pickupOnly).toBe(true);
    expect(result.patch.pickupNote).toBe('Abholung nach Absprache.');
    expect(result.patch.paymentMethodNote).toBe('Bar bei Abholung');
    expect(result.skipped).toEqual([]);
  });

  it('does not overwrite fields the owner already edited', () => {
    const result = applyTemplateToItem(
      {
        ...emptyItem,
        pickupNote: 'Nur Samstag.',
        listingFieldsManual: ['pickupNote'],
        logisticsCaptured: true,
        pickupOnly: true,
      },
      template,
      { overwrite: false },
    );
    expect(result.patch.pickupNote).toBeUndefined();
    expect(result.skipped).toContain('pickupNote');
    expect(result.skipped).toContain('deliveryMode');
  });

  it('replaces edited fields when the owner explicitly overwrites', () => {
    const result = applyTemplateToItem(
      {
        ...emptyItem,
        pickupNote: 'Nur Samstag.',
        listingFieldsManual: ['pickupNote'],
        logisticsCaptured: true,
      },
      template,
      { overwrite: true },
    );
    expect(result.patch.pickupNote).toBe('Abholung nach Absprache.');
    expect(result.applied).toContain('pickupNote');
  });
});

describe('appendListingNotes', () => {
  it('adds pickup, payment and shipping notes once', () => {
    const text = appendListingNotes('Jacke in gutem Zustand.', {
      pickupNote: 'Abholung nach Absprache.',
      paymentMethodNote: 'PayPal Freunde',
      shippingCostEur: 4.49,
      packageSize: 'Päckchen M',
      returnPolicyText: 'Rückgabe nach Absprache.',
    });
    expect(text).toContain('Abholung nach Absprache.');
    expect(text).toContain('Zahlung: PayPal Freunde');
    expect(text).toContain('Versandkosten: 4,49 €.');
    expect(appendListingNotes(text, { pickupNote: 'Abholung nach Absprache.' })).toBe(text);
  });
});
