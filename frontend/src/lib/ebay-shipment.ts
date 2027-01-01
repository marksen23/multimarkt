/** Kürzel wie im Backend (domain/ebay/shipment.ts). */
export const EBAY_CARRIERS = [
  { code: 'DHL', label: 'DHL' },
  { code: 'DeutschePost', label: 'Deutsche Post' },
  { code: 'Hermes', label: 'Hermes' },
  { code: 'DPD', label: 'DPD' },
  { code: 'GLS', label: 'GLS' },
  { code: 'UPS', label: 'UPS' },
  { code: 'Other', label: 'Anderer Dienst' },
] as const;

export function carrierLabel(code: string | null): string | null {
  return EBAY_CARRIERS.find((entry) => entry.code === code)?.label ?? code;
}

/** Leerzeichen und Striche zählen nicht, die nimmt die App beim Melden heraus. */
export function trackingDiffers(saved: string | null, reported: string | null): boolean {
  const clean = (value: string | null) => (value ?? '').replace(/[\s\-./]/g, '').toLowerCase();
  return clean(saved) !== clean(reported);
}
