import type { IntegrationStatus } from '../api/types';
import { alertLabel, type AlertLevel } from './ops-status';

/**
 * Die eine Hinweiszeile über allen Seiten. Was genau fehlt, steht auf
 * „Einrichtung“. `null` heißt: nichts zu melden, keine Zeile.
 */
export function noticeLine(
  alert: { count: number; level: AlertLevel },
  integrations: Pick<IntegrationStatus, 'geminiLive' | 'ebayLive'> | null,
): { text: string; tone: 'danger' | 'warning' } | null {
  const missing: string[] = [];
  if (integrations && !integrations.geminiLive) missing.push('Gemini');
  if (integrations && !integrations.ebayLive) missing.push('eBay');
  const parts: string[] = [];
  if (alert.level !== 'ok') parts.push(alertLabel(alert.count, alert.level));
  if (missing.length > 0) parts.push(`${missing.join(' und ')} ${missing.length === 1 ? 'fehlt' : 'fehlen'}`);
  if (parts.length === 0) return null;
  return { text: parts.join(' · '), tone: alert.level === 'error' ? 'danger' : 'warning' };
}
