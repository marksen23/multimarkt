import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiRequestError } from '../api/client';
import { itemsApi } from '../api/items';
import type { ItemListEntry } from '../api/types';
import { reservationLabel, reservationOf } from '../lib/reservation';
import { Button, Card, SectionLabel } from '../ui';
import { useToast } from './Toast';

/** Reservierungen auf Heute, deren Frist heute endet oder vorbei ist. */
export function ReservationSection({ entries, onChanged }: { entries: ItemListEntry[]; onChanged: () => void }) {
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  if (entries.length === 0) return null;

  const release = async (id: string) => {
    setBusyId(id);
    try {
      await itemsApi.release(id);
      toast('Artikel ist wieder frei.', 'success');
      onChanged();
    } catch (caught) {
      toast(caught instanceof ApiRequestError ? caught.body.message : 'Das ließ sich nicht speichern.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-label="Reservierung läuft ab">
      <SectionLabel>Reservierung läuft ab · {entries.length}</SectionLabel>
      <div className="space-y-2">
        {entries.map(({ item }) => (
          <Card key={item.id} className="p-3 flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <Link to={`/items/${item.id}`} className="tw-tap text-body font-semibold text-ink block">
                <span className="block truncate">{item.title ?? 'Unbenannter Artikel'}</span>
              </Link>
              <p className="text-label font-normal text-ink-muted break-words">{reservationLabel(reservationOf(item)!)}</p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              loading={busyId === item.id}
              disabled={busyId !== null}
              onClick={() => void release(item.id)}
            >
              Freigeben
            </Button>
          </Card>
        ))}
      </div>
    </section>
  );
}
