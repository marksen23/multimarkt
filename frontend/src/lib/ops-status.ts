import type { OpsSeverity, OpsWarning } from '../api/system';

export type AlertLevel = 'ok' | 'warn' | 'error';

export function alertLevel(warnings: Pick<OpsWarning, 'severity'>[]): AlertLevel {
  if (warnings.some((warning) => warning.severity === 'error')) return 'error';
  if (warnings.some((warning) => warning.severity === 'warn')) return 'warn';
  return 'ok';
}

/** Nur warn und error. info bleibt in der Karte, ohne Punkt in der Navigation. */
export function alertCount(warnings: Pick<OpsWarning, 'severity'>[]): number {
  return warnings.filter((warning) => warning.severity === 'warn' || warning.severity === 'error').length;
}

export function alertLabel(count: number, level: AlertLevel): string {
  if (level === 'error') return count === 1 ? '1 Problem im Betrieb' : `${count} Probleme im Betrieb`;
  if (level === 'warn') return count === 1 ? '1 Hinweis im Betrieb' : `${count} Hinweise im Betrieb`;
  return 'Betrieb in Ordnung';
}

export function opsHeadline(level: AlertLevel): string {
  if (level === 'error') return 'Problem';
  if (level === 'warn') return 'Achtung';
  return 'In Ordnung';
}

export function formatOpsTime(iso: string | null, empty = 'noch keiner'): string {
  if (!iso) return empty;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return empty;
  return date.toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function formatRemaining(ms: number | null): string {
  if (ms == null) return 'kein Datum';
  if (ms <= 0) return 'abgelaufen';
  return `noch ${formatDuration(ms)}`;
}

export function formatBytes(bytes: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1;
  return `${value.toFixed(digits).replace('.', ',')} ${units[unit]}`;
}

export function warningTone(severity: OpsSeverity): 'danger' | 'warning' | 'info' {
  if (severity === 'error') return 'danger';
  if (severity === 'warn') return 'warning';
  return 'info';
}

function formatDuration(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 90) return minutes === 1 ? '1 Minute' : `${minutes} Minuten`;
  const hours = minutes / 60;
  if (hours < 36) {
    const rounded = Math.max(1, Math.round(hours));
    return rounded === 1 ? '1 Stunde' : `${rounded} Stunden`;
  }
  const days = Math.max(1, Math.round(hours / 24));
  return days === 1 ? '1 Tag' : `${days} Tage`;
}
