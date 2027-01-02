import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LabelSheets, LabelView } from '../components/LabelSheets';
import { ListSkeleton } from '../components/Skeleton';
import { useItems } from '../contexts/ItemsContext';
import { itemLabel, LABELS_PER_SHEET, labelSheets, locationLabel, onlyThisDevice, sameLocation, usedLocations } from '../lib/labels';
import { STORAGE_LOCATION_MAX } from '../lib/storage-location';
import { ActionBar, Button, ButtonLink, Card, Field, LoadError, Notice, PageHeader, SectionLabel, inputClass } from '../ui';

/** Etiketten mit QR-Code für Lagerorte und Artikel, zum Drucken auf A4. */
export function EtikettenPage() {
  const { entries, error, refresh } = useItems();
  const state = useLocation().state as { itemIds?: string[] } | null;
  const [itemIds, setItemIds] = useState<string[]>(state?.itemIds ?? []);
  const [added, setAdded] = useState<string[]>([]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [draft, setDraft] = useState('');
  const [used, setUsed] = useState('');

  useEffect(() => {
    refresh();
  }, [refresh]);

  const { origin, hostname } = window.location;
  const known = usedLocations(entries ?? []);
  const locations = [...known, ...added.filter((location) => !known.some((other) => sameLocation(other, location)))];
  const labels = [
    ...locations.filter((location) => picked.has(location)).map((location) => locationLabel(location, origin)),
    ...(entries ?? []).filter(({ item }) => itemIds.includes(item.id)).map((entry) => itemLabel(entry, origin)),
  ];
  const usedCount = used.trim() === '' ? 0 : Number(used);
  const usedValid = Number.isInteger(usedCount) && usedCount >= 0 && usedCount < LABELS_PER_SHEET;
  const sheets = usedValid ? labelSheets(labels, usedCount).length : 0;

  const toggle = (location: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(location)) next.add(location);
      return next;
    });

  const add = () => {
    const location = draft.trim();
    const existing = locations.find((other) => sameLocation(other, location));
    if (!existing) setAdded((current) => [...current, location]);
    setPicked((current) => new Set(current).add(existing ?? location));
    setDraft('');
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 pb-8 space-y-5">
      <PageHeader title="Etiketten" subtitle="Ein Scan mit dem Handy öffnet den Artikel oder den Inhalt der Kiste." />
      {error && <LoadError message={error} onRetry={refresh} />}
      {onlyThisDevice(hostname) ? (
        <Notice tone="warning">
          Die Codes würden auf {origin} zeigen. Das öffnet nur dieser PC. Ruf Multimarkt zum Drucken unter der Adresse auf,
          die auch dein Handy benutzt.
        </Notice>
      ) : (
        <p className="text-label font-normal text-ink-muted break-words">
          Die Codes zeigen auf {origin}. Ändert sich diese Adresse, musst du neu drucken.
        </p>
      )}

      {entries === null && !error && <ListSkeleton />}
      {entries && (
        <>
          <section aria-label="Lagerorte">
            <SectionLabel
              action={
                locations.length > 1 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPicked(new Set(locations.every((l) => picked.has(l)) ? [] : locations))}
                  >
                    {locations.every((l) => picked.has(l)) ? 'Keine auswählen' : 'Alle auswählen'}
                  </Button>
                ) : undefined
              }
            >
              Lagerorte
            </SectionLabel>
            <Card className="divide-y divide-line">
              {locations.map((location) => (
                <label key={location} className="flex items-center gap-3 px-4 min-h-11 py-2">
                  <input
                    type="checkbox"
                    checked={picked.has(location)}
                    onChange={() => toggle(location)}
                    className="w-5 h-5 shrink-0 accent-accent"
                  />
                  <span className="min-w-0 break-words text-body text-ink">{location}</span>
                </label>
              ))}
              <form
                className="flex gap-2 p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (draft.trim()) add();
                }}
              >
                <input
                  type="text"
                  aria-label="Neuer Lagerort"
                  placeholder="Neuer Lagerort, z. B. Kiste C"
                  maxLength={STORAGE_LOCATION_MAX}
                  enterKeyHint="done"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  className={inputClass}
                />
                <Button type="submit" variant="secondary" disabled={!draft.trim()}>
                  Dazu
                </Button>
              </form>
            </Card>
          </section>

          <section aria-label="Artikel">
            <SectionLabel>Artikel</SectionLabel>
            <Card className="p-4 space-y-3">
              <p className="text-body text-ink">
                {itemIds.length === 0
                  ? 'Noch keine Artikel. Tippe im Bestand auf „Auswählen“, dann auf „Etiketten“.'
                  : `${itemIds.length} Artikel ausgewählt`}
              </p>
              <div className="flex flex-wrap gap-2">
                <ButtonLink to="/bestand" variant="secondary" size="sm">
                  Zum Bestand
                </ButtonLink>
                {itemIds.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={() => setItemIds([])}>
                    Entfernen
                  </Button>
                )}
              </div>
            </Card>
          </section>

          <section aria-label="Druck" className="space-y-3">
            <SectionLabel>Druck</SectionLabel>
            <Field
              label="Schon verbrauchte Etiketten auf dem ersten Blatt"
              error={usedValid ? null : `Eine Zahl von 0 bis ${LABELS_PER_SHEET - 1}`}
            >
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={used}
                onChange={(event) => setUsed(event.target.value)}
                className={inputClass}
              />
            </Field>
            <p className="text-label font-normal text-ink-muted">
              Für A4-Bögen mit 24 Etiketten zu 70 × 37 mm, oder normales Papier zum Ausschneiden. Stell beim Drucken die
              Skalierung auf 100 %. In der Android-App geht Drucken nicht, nimm dafür den Browser.
            </p>
            {labels.length > 0 && (
              <div aria-label="Vorschau" role="group" className="overflow-x-auto">
                <div className="inline-block border border-line">
                  <LabelView label={labels[0]} />
                </div>
              </div>
            )}
          </section>

          <ActionBar>
            <Button size="lg" disabled={sheets === 0} onClick={() => window.print()}>
              {sheets === 0
                ? 'Etiketten drucken'
                : `${labels.length} ${labels.length === 1 ? 'Etikett' : 'Etiketten'} auf ${sheets} ${sheets === 1 ? 'Blatt' : 'Blättern'} drucken`}
            </Button>
          </ActionBar>
        </>
      )}
      <LabelSheets labels={usedValid ? labels : []} used={usedValid ? usedCount : 0} />
    </div>
  );
}
