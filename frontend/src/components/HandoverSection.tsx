import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiRequestError } from '../api/client';
import { salesApi } from '../api/sales';
import type { HandoverEntry } from '../api/types';
import { doneLabel, doneStatus, handoverMeta, handoverToast } from '../lib/handover-list';
import { Button, Card, SectionLabel } from '../ui';
import { useToast } from './Toast';

/** „Zu verschicken“ auf Heute: verkaufte Artikel, die noch im Lager liegen. */
export function HandoverSection({ entries, onChanged }: { entries: HandoverEntry[]; onChanged: () => void }) {
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  if (entries.length === 0) return null;

  const finish = async (entry: HandoverEntry) => {
    const id = entry.parts[0].itemId;
    const status = doneStatus(entry.method);
    setBusyId(id);
    try {
      const result = await salesApi.updateHandover(id, { status });
      toast(handoverToast(status, result.itemIds.length), 'success');
      onChanged();
    } catch (caught) {
      toast(caught instanceof ApiRequestError ? caught.body.message : 'Das ließ sich nicht speichern.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-label="Zu verschicken">
      <SectionLabel>Zu verschicken · {entries.length}</SectionLabel>
      <div className="space-y-2">
        {entries.map((entry) => {
          const id = entry.parts[0].itemId;
          return (
            <Card key={id} className="p-3 flex items-center gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                {entry.bundleTitle && <p className="text-body font-semibold text-ink truncate">Bundle: {entry.bundleTitle}</p>}
                {entry.parts.map((part) => (
                  <div key={part.itemId}>
                    <Link
                      to={`/items/${part.itemId}`}
                      className={`tw-tap text-body text-ink block ${entry.bundleTitle ? '' : 'font-semibold'}`}
                    >
                      <span className="block truncate">{part.title ?? 'Unbenannter Artikel'}</span>
                    </Link>
                    <p className="text-label text-ink-muted break-words">{part.storageLocation ?? 'Kein Lagerort'}</p>
                    {part.privateNote && (
                      <p className="text-label font-normal text-ink-muted break-words whitespace-pre-line">Notiz: {part.privateNote}</p>
                    )}
                  </div>
                ))}
                <p className="text-label font-normal text-ink-faint">{handoverMeta(entry)}</p>
              </div>
              <Button variant="soft" size="sm" icon="check" loading={busyId === id} disabled={busyId !== null} onClick={() => void finish(entry)}>
                {doneLabel(entry.method)}
              </Button>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
