import { useState } from 'react';
import type { Item } from '../api/types';
import { localDay, RESERVATION_MAX_DAYS, RESERVED_FOR_MAX } from '../lib/reservation';
import { Button, Field, inputClass } from '../ui';

const DEFAULT_DAYS = 3;

/** Artikel für jemanden zurücklegen, verlängern oder wieder freigeben. */
export function ReservationForm({
  item,
  busy,
  onReserve,
  onRelease,
}: {
  item: Item;
  busy: boolean;
  onReserve: (reservedFor: string, reservedUntil: string) => Promise<void>;
  onRelease: () => Promise<void>;
}) {
  const today = localDay();
  const [name, setName] = useState(item.reservedFor ?? '');
  const [until, setUntil] = useState(item.reservedUntil ?? localDay(DEFAULT_DAYS));
  const unchanged = name.trim() === item.reservedFor && until === item.reservedUntil;
  const latest = localDay(RESERVATION_MAX_DAYS);

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void onReserve(name.trim(), until);
      }}
    >
      <p className="text-label font-normal text-ink-muted">
        Bis zur Frist senkt die App den Preis nicht. Anzeigen bleiben online: Bei eBay kann der Artikel trotzdem gekauft
        werden.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Für">
          <input
            type="text"
            placeholder="z. B. Anna"
            maxLength={RESERVED_FOR_MAX}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Bis einschließlich">
          <input
            type="date"
            min={today}
            max={latest}
            value={until}
            onChange={(event) => setUntil(event.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      <Button
        variant="soft"
        type="submit"
        block
        loading={busy}
        disabled={busy || unchanged || !name.trim() || until < today || until > latest}
      >
        {item.reservedUntil ? 'Reservierung ändern' : 'Reservieren'}
      </Button>
      {item.reservedUntil && (
        <Button variant="secondary" block disabled={busy} onClick={() => void onRelease()}>
          Freigeben
        </Button>
      )}
    </form>
  );
}
