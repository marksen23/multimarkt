import { useCallback, useEffect, useState } from 'react';
import { ApiRequestError } from '../api/client';
import { systemApi, type OpsStatus } from '../api/system';
import {
  alertLevel,
  formatBytes,
  formatOpsTime,
  formatRemaining,
  opsHeadline,
  warningTone,
} from '../lib/ops-status';
import { Button, Card, Disclosure, Notice } from '../ui';

const PILL: Record<'ok' | 'warn' | 'error', string> = {
  ok: 'bg-accent-soft text-accent',
  warn: 'bg-warning-soft text-warning',
  error: 'bg-danger-soft text-danger',
};

export function OpsStatusCard() {
  const [status, setStatus] = useState<OpsStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback((active: () => boolean = () => true) => {
    return systemApi
      .opsStatus()
      .then((next) => {
        if (!active()) return;
        setStatus(next);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!active()) return;
        setError(caught instanceof ApiRequestError ? caught.body.message : 'Der Betriebsstatus ist gerade nicht erreichbar.');
      })
      .finally(() => {
        if (active()) setLoading(false);
      });
  }, []);

  useEffect(() => {
    let active = true;
    void load(() => active);
    const timer = setInterval(() => {
      void load(() => active);
    }, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [load]);

  const level = status ? alertLevel(status.warnings) : 'ok';
  const notable = status?.warnings.filter((warning) => warning.severity !== 'info') ?? [];
  const notes = status?.warnings.filter((warning) => warning.severity === 'info') ?? [];

  return (
    <Card className="p-4 space-y-3" aria-label="Betriebsstatus">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-title text-ink">Betriebsstatus</h2>
          <p className="text-label font-normal text-ink-faint mt-1">
            Jobs, eBay, Speicher und ob Datenbank und Redis antworten.
          </p>
        </div>
        <span className={`shrink-0 inline-flex items-center h-6 px-2 rounded-full text-micro normal-case tracking-normal ${PILL[level]}`}>
          {status ? opsHeadline(level) : '…'}
        </span>
      </div>

      {error && <Notice tone="danger">{error}</Notice>}
      {loading && !status && !error && <p className="text-body text-ink-muted">Betriebsstatus wird geladen…</p>}

      {notable.map((warning) => (
        <Notice key={warning.code} tone={warningTone(warning.severity)}>
          {warning.message}
        </Notice>
      ))}
      {notes.map((warning) => (
        <p key={warning.code} className="text-label font-normal text-ink-muted">
          {warning.message}
        </p>
      ))}

      {status && (
        <Disclosure plain title="Technische Details" summary={`${status.jobs.length} Jobs, Speicher, Version`}>
          <ul className="space-y-3" aria-label="Geplante Jobs">
            {status.jobs.map((job) => (
              <li key={job.key} className="space-y-0.5">
                <p className="text-body font-semibold text-ink">
                  {job.label}
                  {!job.enabled && <span className="font-normal text-ink-faint"> · aus</span>}
                  {job.running && <span className="font-normal text-warning"> · läuft</span>}
                </p>
                <p className="text-label font-normal text-ink-muted">
                  Erfolg: {formatOpsTime(job.lastSuccessAt)}
                </p>
                <p className="text-label font-normal text-ink-muted">
                  Fehler:{' '}
                  {job.lastFailureAt
                    ? `${formatOpsTime(job.lastFailureAt, 'keiner')} — ${job.lastFailureError ?? 'ohne Text'}`
                    : 'keiner'}
                </p>
                <p className="text-label font-normal text-ink-muted">
                  Nächster Lauf: {job.enabled ? formatOpsTime(job.nextRunAt, 'nicht geplant') : 'aus'}
                </p>
              </li>
            ))}
          </ul>

          <div className="space-y-0.5">
            <p className="text-body font-semibold text-ink">eBay</p>
            <p className="text-label font-normal text-ink-muted">
              {status.ebay.connected
                ? status.ebay.source === 'environment'
                  ? 'Verbunden über die Umgebung.'
                  : 'Verbunden.'
                : 'Nicht verbunden.'}{' '}
              Refresh-Token: {formatRemaining(status.ebay.refreshRemainingMs)}. Zugangstoken:{' '}
              {status.ebay.accessRemainingMs == null
                ? 'keins im Speicher, wird bei Bedarf geholt und gilt dann etwa zwei Stunden.'
                : `${formatRemaining(status.ebay.accessRemainingMs)}.`}
            </p>
          </div>

          <ul className="space-y-1" aria-label="Speicherplatz">
            {status.disks.map((disk) => (
              <li key={disk.id} className="text-label font-normal text-ink-muted">
                <span className="text-ink">{disk.label}: </span>
                {disk.note ??
                  `${formatBytes(disk.freeBytes)} frei${disk.totalBytes != null ? ` von ${formatBytes(disk.totalBytes)}` : ''}${disk.path ? ` (${disk.path})` : ''}`}
              </li>
            ))}
          </ul>

          <p className="text-label font-normal text-ink-faint">
            Datenbank {dependencyLabel(status.dependencies.database)}. Redis {dependencyLabel(status.dependencies.redis)}.
            {(status.version || status.commit) && (
              <>
                {' '}
                Stand {status.version ?? status.commit}
                {status.version && status.commit ? ` (${status.commit})` : ''}.
              </>
            )}
          </p>

          <Button size="sm" variant="ghost" onClick={() => void load()}>
            Aktualisieren
          </Button>
        </Disclosure>
      )}
    </Card>
  );
}

function dependencyLabel(value: 'ok' | 'down' | 'unknown'): string {
  if (value === 'ok') return 'erreichbar';
  if (value === 'down') return 'nicht erreichbar';
  return 'ungeprüft';
}
