import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ItemListEntry } from '../api/types';
import { ActionBar, Button, Sheet } from '../ui';
import { BulkLocationForm } from './BulkLocationForm';
import { BulkPriceDrop } from './BulkPriceDrop';

/** Wie das Limit im Server. */
const MAX_ITEMS = 200;

/** Sammel-Aktionen für die im Bestand ausgewählten Artikel. */
export function BulkActions({ entries, onChanged }: { entries: ItemListEntry[]; onChanged: () => void }) {
  const navigate = useNavigate();
  const [sheet, setSheet] = useState<'location' | 'price' | null>(null);
  // Die Liste kann sich unter dem offenen Sheet neu laden. Es arbeitet mit dem Stand vom Öffnen.
  const [chosen, setChosen] = useState<ItemListEntry[]>([]);
  const [locked, setLocked] = useState(false);
  const close = useCallback(() => {
    if (!locked) setSheet(null);
  }, [locked]);
  const open = (next: 'location' | 'price') => {
    setChosen(entries);
    setSheet(next);
  };
  const disabled = entries.length === 0 || entries.length > MAX_ITEMS;

  return (
    <>
      <ActionBar>
        <Button variant="secondary" disabled={disabled} onClick={() => open('location')}>
          Lagerort
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => navigate('/etiketten', { state: { itemIds: entries.map((entry) => entry.item.id) } })}
        >
          Etiketten
        </Button>
        <Button disabled={disabled} onClick={() => open('price')}>
          Preis senken
        </Button>
      </ActionBar>
      {entries.length > MAX_ITEMS && (
        <p className="text-label font-normal text-ink-muted text-center">Höchstens {MAX_ITEMS} Artikel auf einmal.</p>
      )}
      <Sheet open={sheet === 'location'} onClose={close} title="Lagerort setzen">
        {sheet === 'location' && (
          <BulkLocationForm
            entries={chosen}
            onDone={() => {
              setSheet(null);
              onChanged();
            }}
          />
        )}
      </Sheet>
      <Sheet open={sheet === 'price'} onClose={close} title="Preis senken">
        {sheet === 'price' && (
          <BulkPriceDrop
            itemIds={chosen.map((entry) => entry.item.id)}
            onRunning={setLocked}
            onChanged={onChanged}
            onClose={() => setSheet(null)}
          />
        )}
      </Sheet>
    </>
  );
}
