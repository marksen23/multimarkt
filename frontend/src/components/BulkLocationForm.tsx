import { useState } from 'react';
import { ApiRequestError } from '../api/client';
import { itemsApi } from '../api/items';
import type { ItemListEntry } from '../api/types';
import { STORAGE_LOCATION_MAX } from '../lib/storage-location';
import { Button, Field, Notice, inputClass } from '../ui';
import { useToast } from './Toast';

export function BulkLocationForm({ entries, onDone }: { entries: ItemListEntry[]; onDone: () => void }) {
  const toast = useToast();
  const [location, setLocation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = location.trim() || null;
  const replaced = entries.filter((entry) => entry.item.storageLocation && entry.item.storageLocation !== next).length;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await itemsApi.updateStorageLocations(
        entries.map((entry) => entry.item.id),
        next,
      );
      toast(next ? `Lagerort gesetzt: ${next}` : 'Lagerort entfernt', 'success');
      onDone();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.body.message : 'Der Lagerort ließ sich nicht speichern.');
      setBusy(false);
    }
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Field label="Lagerort" hint="Leer lassen entfernt den Lagerort.">
        <input
          type="text"
          enterKeyHint="done"
          placeholder="z.B. Regal 2, Kiste B"
          maxLength={STORAGE_LOCATION_MAX}
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          className={inputClass}
        />
      </Field>
      {replaced > 0 && (
        <p className="text-label font-normal text-ink-muted">
          {replaced === 1 ? 'Ein Artikel hat' : `${replaced} Artikel haben`} schon einen {next ? 'anderen ' : ''}Lagerort.
          Der wird {next ? 'ersetzt' : 'entfernt'}.
        </p>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      <Button type="submit" block variant={next ? 'primary' : 'secondary'} loading={busy} disabled={busy || (!next && replaced === 0)}>
        {next ? `Für ${entries.length} Artikel setzen` : 'Lagerort entfernen'}
      </Button>
    </form>
  );
}
