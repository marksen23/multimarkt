import { useState } from 'react';
import { Button, inputClass } from '../ui';
import { STORAGE_LOCATION_MAX } from '../lib/storage-location';

export function StorageLocationForm({
  value,
  busy,
  onSave,
}: {
  value: string | null;
  busy: boolean;
  onSave: (location: string | null) => Promise<void>;
}) {
  const [location, setLocation] = useState(value ?? '');
  const next = location.trim() || null;

  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void onSave(next);
      }}
    >
      <input
        type="text"
        enterKeyHint="done"
        aria-label="Lagerort"
        placeholder="z.B. Regal 2, Kiste B"
        maxLength={STORAGE_LOCATION_MAX}
        value={location}
        onChange={(event) => setLocation(event.target.value)}
        className={inputClass}
      />
      <Button variant="soft" type="submit" loading={busy} disabled={busy || next === value} aria-label="Lagerort speichern">
        Speichern
      </Button>
    </form>
  );
}
