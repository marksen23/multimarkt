import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiRequestError } from '../api/client';
import { systemApi, type BackupRunView, type BackupStatus } from '../api/system';
import {
  backupStatusLabel,
  backupTarget,
  formatBackupSize,
  formatBackupTime,
  scheduleLabel,
} from '../lib/backup-status';
import { Button, Card, Disclosure, Notice } from '../ui';

function pillClass(status: BackupRunView['status'] | null): string {
  if (status === 'succeeded') return 'bg-accent-soft text-accent';
  if (status === 'failed') return 'bg-danger-soft text-danger';
  if (status === 'running') return 'bg-warning-soft text-warning';
  return 'bg-surface-hover text-ink-muted';
}

export function BackupCard() {
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const clickAt = useRef<number | null>(null);

  const load = useCallback((active: () => boolean = () => true) => {
    return systemApi
      .backup()
      .then((next) => {
        if (!active()) return;
        setStatus(next);
        setError(null);
        const began = next.latest ? new Date(next.latest.startedAt).getTime() : 0;
        const clicked = clickAt.current;
        if (clicked != null && began >= clicked - 1000 && next.latest?.status !== 'running') {
          clickAt.current = null;
          setStarting(false);
        }
      })
      .catch((caught: unknown) => {
        if (!active()) return;
        setError(
          caught instanceof ApiRequestError
            ? caught.body.message
            : 'Der Sicherungsstatus ist gerade nicht erreichbar.',
        );
      });
  }, []);

  useEffect(() => {
    let active = true;
    void load(() => active);
    return () => {
      active = false;
    };
  }, [load]);

  useEffect(() => {
    if (!starting && status?.latest?.status !== 'running') return;
    const timer = setInterval(() => {
      void load();
    }, 3000);
    return () => clearInterval(timer);
  }, [starting, status?.latest?.status, load]);

  async function start() {
    clickAt.current = Date.now();
    setStarting(true);
    setError(null);
    try {
      await systemApi.startBackup();
      await load();
    } catch (caught) {
      clickAt.current = null;
      setStarting(false);
      setError(
        caught instanceof ApiRequestError
          ? caught.body.message
          : 'Die Sicherung konnte nicht gestartet werden.',
      );
    }
  }

  const latest = status?.latest ?? null;
  const running = starting || latest?.status === 'running';
  const when = latest ? formatBackupTime(latest.finishedAt ?? latest.startedAt) : 'Noch keine Sicherung';

  return (
    <Card className="p-4 space-y-3" aria-label="Sicherung">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-title text-ink">Sicherung</h2>
        <span
          className={`shrink-0 inline-flex items-center h-6 px-2 rounded-full text-micro normal-case tracking-normal ${pillClass(latest?.status ?? null)}`}
        >
          {backupStatusLabel(latest?.status ?? null)}
        </span>
      </div>
      <p className="text-body text-ink-muted">
        {status
          ? status.enabled
            ? scheduleLabel(status.cron, status.timezone)
            : 'Die Nacht-Sicherung ist aus. Du kannst trotzdem jetzt sichern.'
          : 'Lädt…'}
      </p>
      {error && <Notice tone="danger">{error}</Notice>}
      {status?.readError && <Notice tone="danger">{status.readError}</Notice>}
      {latest?.status === 'failed' && latest.error && <Notice tone="danger">{latest.error}</Notice>}
      <Disclosure plain title="Letzte Sicherung" summary={when}>
        <dl className="grid grid-cols-[5.5rem_1fr] gap-y-1 text-label">
          <dt className="text-ink-faint font-normal">Größe</dt>
          <dd className="text-ink">{formatBackupSize(latest?.sizeBytes ?? null)}</dd>
          <dt className="text-ink-faint font-normal">Ziel</dt>
          <dd className="text-ink">{status ? backupTarget(status) : '—'}</dd>
          <dt className="text-ink-faint font-normal">Status</dt>
          <dd className="text-ink">{backupStatusLabel(latest?.status ?? null)}</dd>
        </dl>
        {latest?.targetPath && (
          <p className="text-label font-normal text-ink-faint break-all">{latest.targetPath}</p>
        )}
      </Disclosure>
      <Button variant="soft" block size="md" onClick={() => void start()} disabled={running} loading={running}>
        Jetzt sichern
      </Button>
    </Card>
  );
}
