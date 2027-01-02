import { useState } from 'react';
import { Button, inputClass } from '../ui';

const PRIVATE_NOTE_MAX = 1000;

/** Notiz nur für dich. Steht in keiner Anzeige, die Suche im Bestand findet sie. */
export function PrivateNoteForm({
  value,
  busy,
  onSave,
}: {
  value: string | null;
  busy: boolean;
  onSave: (note: string | null) => Promise<void>;
}) {
  const [note, setNote] = useState(value ?? '');
  const next = note.trim() || null;

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void onSave(next);
      }}
    >
      <textarea
        aria-label="Notiz"
        placeholder="z. B. Ladekabel liegt in der Schublade"
        rows={3}
        maxLength={PRIVATE_NOTE_MAX}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        className={`${inputClass} h-auto py-2`}
      />
      <p className="text-label font-normal text-ink-faint">Nur für dich. Die Notiz steht in keiner Anzeige.</p>
      <Button variant="soft" type="submit" loading={busy} disabled={busy || next === value}>
        Notiz speichern
      </Button>
    </form>
  );
}
