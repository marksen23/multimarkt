export const DELIVERY_MODES = ['shipping', 'pickup', 'both'] as const;
export type DeliveryMode = (typeof DELIVERY_MODES)[number];

export const LISTING_TEMPLATE_FIELDS = [
  'deliveryMode',
  'weightGrams',
  'lengthCm',
  'widthCm',
  'heightCm',
  'logisticsBulky',
  'shippingCostEur',
  'packageSize',
  'pickupNote',
  'returnPolicyText',
  'paymentMethodNote',
] as const;

export type ListingTemplateField = (typeof LISTING_TEMPLATE_FIELDS)[number];

export interface ListingTemplateMatchInput {
  id: string;
  categoryFilter: string | null;
  isDefault: boolean;
}

export interface TemplateApplySource {
  deliveryMode: DeliveryMode;
  weightGrams: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  logisticsBulky: boolean;
  shippingCostEur: number | null;
  packageSize: string | null;
  pickupNote: string | null;
  returnPolicyText: string | null;
  paymentMethodNote: string | null;
}

export interface TemplateApplyTarget {
  logisticsCaptured: boolean;
  pickupOnly: boolean;
  shippingPossible: boolean;
  logisticsBulky: boolean;
  weightGrams: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  shippingCostEur: number | null;
  packageSize: string | null;
  pickupNote: string | null;
  returnPolicyText: string | null;
  paymentMethodNote: string | null;
  listingFieldsManual: string[] | null;
}

export interface TemplateApplyResult {
  patch: Partial<TemplateApplyTarget> & {
    pickupOnly: boolean;
    shippingPossible: boolean;
    logisticsBulky: boolean;
    logisticsCaptured: boolean;
  };
  applied: ListingTemplateField[];
  skipped: ListingTemplateField[];
}

/**
 * Kategorie-Treffer vor globalem Fallback. Eine Standard-Vorlage derselben
 * Kategorie gewinnt vor einer Standard-Vorlage für alle Kategorien.
 */
export function matchListingTemplate<T extends ListingTemplateMatchInput>(
  templates: T[],
  category: string | null | undefined,
): T | null {
  if (templates.length === 0) return null;
  const cat = normalizeCategory(category);
  const defaults = templates.filter((template) => template.isDefault);

  if (cat) {
    const categoryDefault = defaults.find((template) => normalizeCategory(template.categoryFilter) === cat);
    if (categoryDefault) return categoryDefault;
  }
  const globalDefault = defaults.find((template) => !normalizeCategory(template.categoryFilter));
  if (globalDefault) return globalDefault;

  if (cat) {
    const scoped = templates.find((template) => normalizeCategory(template.categoryFilter) === cat);
    if (scoped) return scoped;
  }
  return templates.find((template) => !normalizeCategory(template.categoryFilter)) ?? templates[0] ?? null;
}

export function deliveryFlags(mode: DeliveryMode, bulky: boolean): {
  pickupOnly: boolean;
  shippingPossible: boolean;
  logisticsBulky: boolean;
} {
  if (bulky || mode === 'pickup') {
    return { pickupOnly: true, shippingPossible: false, logisticsBulky: bulky };
  }
  if (mode === 'shipping') {
    return { pickupOnly: false, shippingPossible: true, logisticsBulky: false };
  }
  return { pickupOnly: false, shippingPossible: true, logisticsBulky: false };
}

export function applyTemplateToItem(
  item: TemplateApplyTarget,
  template: TemplateApplySource,
  options: { overwrite: boolean },
): TemplateApplyResult {
  const manual = new Set(item.listingFieldsManual ?? []);
  const applied: ListingTemplateField[] = [];
  const skipped: ListingTemplateField[] = [];
  const flags = deliveryFlags(template.deliveryMode, template.logisticsBulky);

  const patch: TemplateApplyResult['patch'] = {
    pickupOnly: item.pickupOnly,
    shippingPossible: item.shippingPossible,
    logisticsBulky: item.logisticsBulky,
    logisticsCaptured: item.logisticsCaptured,
  };

  const take = (field: ListingTemplateField, empty: boolean, apply: () => void) => {
    if (!options.overwrite && (manual.has(field) || !empty)) {
      skipped.push(field);
      return;
    }
    apply();
    applied.push(field);
  };

  take('deliveryMode', !item.logisticsCaptured, () => {
    patch.pickupOnly = flags.pickupOnly;
    patch.shippingPossible = flags.shippingPossible;
    patch.logisticsBulky = flags.logisticsBulky;
    patch.logisticsCaptured = true;
  });
  take('logisticsBulky', !item.logisticsCaptured, () => {
    patch.logisticsBulky = flags.logisticsBulky;
    patch.logisticsCaptured = true;
  });
  take('weightGrams', item.weightGrams == null, () => {
    patch.weightGrams = template.weightGrams;
  });
  take('lengthCm', item.lengthCm == null, () => {
    patch.lengthCm = template.lengthCm;
  });
  take('widthCm', item.widthCm == null, () => {
    patch.widthCm = template.widthCm;
  });
  take('heightCm', item.heightCm == null, () => {
    patch.heightCm = template.heightCm;
  });
  take('shippingCostEur', item.shippingCostEur == null, () => {
    patch.shippingCostEur = template.shippingCostEur;
  });
  take('packageSize', isBlank(item.packageSize), () => {
    patch.packageSize = blankToNull(template.packageSize);
  });
  take('pickupNote', isBlank(item.pickupNote), () => {
    patch.pickupNote = blankToNull(template.pickupNote);
  });
  take('returnPolicyText', isBlank(item.returnPolicyText), () => {
    patch.returnPolicyText = blankToNull(template.returnPolicyText);
  });
  take('paymentMethodNote', isBlank(item.paymentMethodNote), () => {
    patch.paymentMethodNote = blankToNull(template.paymentMethodNote);
  });

  return { patch, applied, skipped };
}

export function appendListingNotes(
  body: string,
  notes: {
    pickupNote?: string | null;
    returnPolicyText?: string | null;
    paymentMethodNote?: string | null;
    shippingCostEur?: number | null;
    packageSize?: string | null;
  },
): string {
  const lines: string[] = [];
  const pickup = notes.pickupNote?.trim();
  const returns = notes.returnPolicyText?.trim();
  const payment = notes.paymentMethodNote?.trim();
  const size = notes.packageSize?.trim();
  if (pickup && !body.includes(pickup)) lines.push(pickup);
  if (size && !body.includes(size)) lines.push(`Paketgröße: ${size}.`);
  if (notes.shippingCostEur != null && Number.isFinite(notes.shippingCostEur)) {
    const formatted = notes.shippingCostEur.toFixed(2).replace('.', ',');
    const sentence = `Versandkosten: ${formatted} €.`;
    if (!body.includes(sentence) && !body.includes('Versandkosten:')) lines.push(sentence);
  }
  if (returns && !body.includes(returns)) lines.push(returns);
  if (payment && !body.includes(payment)) lines.push(`Zahlung: ${payment}`);
  if (lines.length === 0) return body;
  return `${body.trim()}\n\n${lines.join('\n')}`;
}

function normalizeCategory(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function isBlank(value: string | null | undefined): boolean {
  return value == null || value.trim() === '';
}

function blankToNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
