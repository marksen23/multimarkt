import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { systemApi } from '../api/system';
import type { IntegrationStatus } from '../api/types';
import { noticeLine } from '../lib/notice-line';
import { useOpsAlert } from '../lib/ops-alert-context';
import { Icon } from '../ui';

/** Eine Zeile über allen Seiten, solange etwas im Betrieb hakt oder Schlüssel fehlen. */
export function NoticeLine() {
  const alert = useOpsAlert();
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);

  useEffect(() => {
    let active = true;
    systemApi
      .integrations()
      .then((next) => {
        if (active) setIntegrations(next);
      })
      .catch(() => {
        // Ohne Antwort ist nicht bekannt, ob etwas fehlt. Dann steht auch nichts da.
      });
    return () => {
      active = false;
    };
  }, []);

  const line = noticeLine(alert, integrations);
  if (!line) return null;
  return (
    <Link
      to="/einrichtung"
      className={`tw-press tw-flat tw-wide flex items-center gap-2 h-11 rounded-control px-3 text-label [--tw-hover-fill:transparent] ${
        line.tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning'
      }`}
    >
      <Icon name="alert" size={15} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate">{line.text}</span>
      <Icon name="chevronRight" size={15} className="shrink-0" />
    </Link>
  );
}
