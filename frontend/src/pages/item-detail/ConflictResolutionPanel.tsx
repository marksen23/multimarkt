import { useEffect, useState } from 'react';
import { itemsApi } from '../../api/items';
import type { SaleEvent } from '../../api/types';
import { formatEuro } from '../../lib/format';
import { Button, Card, EmptyState, Notice, Spinner } from '../../ui';

export function ConflictResolutionPanel({
  itemId,
  busy,
  run,
  onReload,
}: {
  itemId: string;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  onReload: () => void;
}) {
  const [events, setEvents] = useState<SaleEvent[] | null>(null);

  useEffect(() => {
    itemsApi.saleEvents(itemId).then(setEvents);
  }, [itemId]);

  const openEvents = events?.filter((e) => e.isWinner === null) ?? [];

  return (
    <section className="space-y-3">
      <Notice tone="danger">
        <p className="font-semibold">Mehrere Portale melden einen Verkauf.</p>
        <p>Wähle den tatsächlichen Verkauf, alle anderen Listings werden storniert.</p>
      </Notice>

      {!events && (
        <p className="flex items-center gap-2 text-body text-ink-faint">
          <Spinner /> Verkaufsmeldungen werden geladen…
        </p>
      )}

      {openEvents.map((event) => (
        <Card key={event.id} className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-title tabular-nums text-ink">{formatEuro(event.reportedPrice)}</p>
            <p className="text-label font-normal text-ink-faint">
              Meldung {event.externalEventId} · {new Date(event.reportedAt).toLocaleString('de-DE')}
            </p>
          </div>
          <Button variant="soft" size="sm" loading={busy} disabled={busy} onClick={() => void run(() => itemsApi.resolveConflict(itemId, event.id))}>
            Auswählen
          </Button>
        </Card>
      ))}

      {events && openEvents.length === 0 && (
        <EmptyState
          icon="refresh"
          title="Keine offenen Meldungen"
          text="Der Status sollte sich gleich automatisch auflösen."
          action={
            <Button variant="secondary" size="sm" icon="refresh" onClick={onReload}>
              Neu laden
            </Button>
          }
        />
      )}
    </section>
  );
}
