import type { BackupRunView, BackupStatus } from '../api/system';

export function scheduleLabel(cron: string, timezone: string): string {
  if (cron === '0 3 * * *') return `Jede Nacht um 03:00 Uhr (${timezone}).`;
  return `Zeitplan ${cron} (${timezone}).`;
}

export function backupStatusLabel(status: BackupRunView['status'] | null): string {
  if (status === 'succeeded') return 'Erfolgreich';
  if (status === 'failed') return 'Fehlgeschlagen';
  if (status === 'running') return 'Läuft gerade';
  return 'Noch keine';
}

export function formatBackupTime(iso: string | null): string {
  if (!iso) return 'Noch keine Sicherung';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Noch keine Sicherung';
  return date.toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function formatBackupSize(bytes: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${formatNumber(kilobytes, kilobytes >= 10 ? 0 : 1)} KB`;
  const megabytes = kilobytes / 1024;
  if (megabytes < 1024) return `${formatNumber(megabytes, megabytes >= 10 ? 0 : 1)} MB`;
  return `${formatNumber(megabytes / 1024, 1)} GB`;
}

function formatNumber(value: number, digits: number): string {
  return value.toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function backupTarget(status: BackupStatus): string {
  return status.latest?.target || status.target;
}
