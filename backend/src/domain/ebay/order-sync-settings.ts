const DEFAULT_INTERVAL_MS = 15 * 60 * 1000;
const DEFAULT_LOOKBACK_HOURS = 48;
const DEFAULT_OVERLAP_MINUTES = 60;

export interface EbayOrderSyncSettings {
  enabled: boolean;
  intervalMs: number;
  lookbackHours: number;
  overlapMinutes: number;
}

/** Alle Werte sind optional. Leer oder ungültig lässt den Standard stehen. */
export function readEbayOrderSyncSettings(env: NodeJS.ProcessEnv): EbayOrderSyncSettings {
  return {
    enabled: !isOff(env.EBAY_ORDER_SYNC_ENABLED),
    intervalMs: boundedInt(env.EBAY_ORDER_SYNC_INTERVAL_MS, DEFAULT_INTERVAL_MS, 60_000, 24 * 60 * 60 * 1000),
    lookbackHours: boundedInt(env.EBAY_ORDER_SYNC_LOOKBACK_HOURS, DEFAULT_LOOKBACK_HOURS, 1, 24 * 30),
    overlapMinutes: boundedInt(env.EBAY_ORDER_SYNC_OVERLAP_MINUTES, DEFAULT_OVERLAP_MINUTES, 0, 24 * 60),
  };
}

export function orderSyncWindow(settings: EbayOrderSyncSettings, now: Date): { from: Date; to: Date } {
  const spanMs = settings.lookbackHours * 60 * 60 * 1000 + settings.overlapMinutes * 60 * 1000;
  return { from: new Date(now.getTime() - spanMs), to: now };
}

function isOff(value: string | undefined): boolean {
  const raw = value?.trim().toLowerCase() ?? '';
  return raw === 'false' || raw === '0' || raw === 'off' || raw === 'no';
}

function boundedInt(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value == null || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const rounded = Math.round(parsed);
  if (rounded < min || rounded > max) return fallback;
  return rounded;
}
