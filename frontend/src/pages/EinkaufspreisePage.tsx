import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiRequestError } from '../api/client';
import { itemsApi } from '../api/items';
import type { ItemListEntry } from '../api/types';
import { ListSkeleton } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { useItems } from '../contexts/ItemsContext';
import { missingPurchasePrice, parsePrice } from '../lib/tied-capital';
import { Button, Card, EmptyState, Notice, PageHeader, inputClass } from '../ui';

/** Unverkaufte Artikel ohne Einkaufspreis, zum Eintragen der Reihe nach. */
export function EinkaufspreisePage() {
  const { entries, error, refresh } = useItems();
  const toast = useToast();
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const inputs = useRef(new Map<string, HTMLInputElement>());

  useEffect(() => {
    refresh();
  }, [refresh]);

  const open = missingPurchasePrice(entries ?? []).filter(({ item }) => !saved.has(item.id));

  const save = async (id: string, price: number) => {
    try {
      await itemsApi.updatePurchase(id, { price });
    } catch (caught) {
      toast(caught instanceof ApiRequestError ? caught.body.message : 'Das ließ sich nicht speichern.', 'error');
      return;
    }
    const index = open.findIndex(({ item }) => item.id === id);
    const next = open[index + 1] ?? open[index - 1];
    if (next) inputs.current.get(next.item.id)?.focus();
    setSaved((current) => new Set(current).add(id));
    toast('Einkaufspreis gespeichert.', 'success');
    refresh();
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 pb-8 space-y-4">
      <PageHeader
        title="Einkaufspreise"
        subtitle={open.length > 0 ? `${open.length} ${open.length === 1 ? 'unverkaufter' : 'unverkaufte'} Artikel ohne Einkaufspreis` : undefined}
      />
      {error && <Notice tone="danger" onRetry={refresh}>{error}</Notice>}
      {entries === null && !error && <ListSkeleton />}
      {entries && open.length === 0 && (
        <EmptyState icon="check" title="Alles eingetragen" text="Jeder unverkaufte Artikel hat einen Einkaufspreis." />
      )}
      {open.length > 0 && (
        <p className="text-label font-normal text-ink-muted">Hast du nichts bezahlt, trag 0 ein.</p>
      )}
      {open.map((entry) => (
        <PriceRow
          key={entry.item.id}
          entry={entry}
          onSave={save}
          inputRef={(element) => {
            if (element) inputs.current.set(entry.item.id, element);
            else inputs.current.delete(entry.item.id);
          }}
        />
      ))}
    </div>
  );
}

function PriceRow({
  entry: { item, thumbnailUrl },
  onSave,
  inputRef,
}: {
  entry: ItemListEntry;
  onSave: (id: string, price: number) => Promise<void>;
  inputRef: (element: HTMLInputElement | null) => void;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const price = parsePrice(value);
  const title = item.title ?? 'Unbenannter Artikel';

  return (
    <Card className="p-3 space-y-2">
      <Link to={`/items/${item.id}`} className="flex items-center gap-3">
        {thumbnailUrl && <img src={thumbnailUrl} alt="" className="w-10 h-10 rounded-control object-cover" />}
        <span className="min-w-0 flex-1 truncate text-body font-semibold text-ink">{title}</span>
      </Link>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (price === null || busy) return;
          setBusy(true);
          void onSave(item.id, price).finally(() => setBusy(false));
        }}
      >
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          enterKeyHint="done"
          aria-label={`Einkaufspreis für ${title} in Euro`}
          aria-invalid={value.trim() !== '' && price === null}
          placeholder="Preis in €"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className={inputClass}
        />
        <Button type="submit" size="md" loading={busy} disabled={busy || price === null}>
          Speichern
        </Button>
      </form>
    </Card>
  );
}
