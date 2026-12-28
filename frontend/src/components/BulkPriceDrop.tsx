import { useState } from 'react';
import { ApiRequestError } from '../api/client';
import { markdownApi, type PriceDropPreview, type PriceDropResult } from '../api/markdown';
import { formatEuro } from '../lib/format';
import { droppable, dropSummary, parsePercent } from '../lib/price-drop';
import { Button, Field, Notice, inputClass } from '../ui';

function errorMessage(error: unknown): string {
  return error instanceof ApiRequestError ? error.body.message : 'Das hat nicht geklappt.';
}

/** Erst Vorschau, dann senken: auf eBay gilt der neue Preis sofort. */
export function BulkPriceDrop({
  itemIds,
  onRunning,
  onChanged,
  onClose,
}: {
  itemIds: string[];
  /** Solange gesenkt wird, bleibt das Sheet offen. */
  onRunning: (running: boolean) => void;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [percentText, setPercentText] = useState('10');
  const [preview, setPreview] = useState<PriceDropPreview[] | null>(null);
  const [results, setResults] = useState<ReadonlyMap<string, PriceDropResult>>(new Map());
  const [phase, setPhase] = useState<'edit' | 'loading' | 'running' | 'done'>('edit');
  const [error, setError] = useState<string | null>(null);
  const percent = parsePercent(percentText);
  const targets = droppable(preview ?? []);

  const loadPreview = async () => {
    if (percent == null) return;
    setPhase('loading');
    setError(null);
    try {
      setPreview(await markdownApi.previewDrop(itemIds, percent));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPhase('edit');
    }
  };

  // Einzeln nacheinander: Ein Fehler bei eBay hält die übrigen Artikel nicht auf.
  const run = async () => {
    if (percent == null) return;
    setPhase('running');
    setError(null);
    onRunning(true);
    const done = new Map<string, PriceDropResult>();
    for (const target of targets) {
      try {
        done.set(target.itemId, await markdownApi.dropNow(target.itemId, percent, target.currentPrice));
      } catch (e) {
        if (e instanceof ApiRequestError && e.status === 0) {
          setError('Die Verbindung ist abgebrochen. Prüfe die Preise im Bestand, bevor du weitermachst.');
          break;
        }
        done.set(target.itemId, { status: 'failed', message: errorMessage(e) });
      }
      setResults(new Map(done));
    }
    setPhase('done');
    onRunning(false);
    onChanged();
  };

  return (
    <div className="space-y-4">
      {phase !== 'running' && phase !== 'done' && (
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void loadPreview();
          }}
        >
          <div className="flex-1">
            <Field label="Senkung in Prozent" error={percentText.trim() && percent == null ? 'Zwischen 1 und 90' : null}>
              <input
                type="text"
                inputMode="decimal"
                value={percentText}
                onChange={(event) => {
                  setPercentText(event.target.value);
                  setPreview(null);
                }}
                className={`${inputClass} tabular-nums`}
              />
            </Field>
          </div>
          {!preview && (
            <Button type="submit" loading={phase === 'loading'} disabled={percent == null || phase === 'loading'}>
              Vorschau
            </Button>
          )}
        </form>
      )}

      {!preview && (
        <p className="text-label font-normal text-ink-muted">
          Unter den Mindestpreis geht die App nie. Verbundene eBay-Angebote ändert sie selbst, für andere Portale legt
          sie eine Aufgabe auf Heute an.
        </p>
      )}

      {preview && (
        <ul className="max-h-[45dvh] overflow-y-auto divide-y divide-line rounded-control border border-line">
          {preview.map((row) => (
            <PreviewRow key={row.itemId} row={row} result={results.get(row.itemId)} />
          ))}
        </ul>
      )}

      {error && <Notice tone="danger">{error}</Notice>}

      {preview && phase === 'edit' && (
        <Button block disabled={targets.length === 0} onClick={() => void run()}>
          {targets.length === 0 ? 'Nichts zu senken' : `${targets.length} Artikel um ${percentText.trim()} % senken`}
        </Button>
      )}
      {phase === 'running' && (
        <p role="status" className="text-body text-ink tabular-nums">
          {results.size} von {targets.length} erledigt …
        </p>
      )}
      {phase === 'done' && (
        <>
          {results.size > 0 && (
            <p role="status" className="text-body font-semibold text-ink">
              {dropSummary([...results.values()])}
            </p>
          )}
          <Button block onClick={onClose}>
            Fertig
          </Button>
        </>
      )}
    </div>
  );
}

function PreviewRow({ row, result }: { row: PriceDropPreview; result: PriceDropResult | undefined }) {
  const planned = row.nextPrice !== null;
  const note =
    result?.message ??
    row.reason ??
    [
      row.reachedFloor ? 'Mindestpreis' : null,
      row.manualPortals.length > 0 ? `${row.manualPortals.join(' und ')} änderst du selbst` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  return (
    <li className="flex items-center justify-between gap-3 px-3 py-2">
      <div className="min-w-0">
        <p className={`text-body truncate ${planned ? 'text-ink' : 'text-ink-muted'}`}>
          {row.title ?? 'Unbenannter Artikel'}
        </p>
        {note && (
          <p className={`text-label font-normal ${result?.status === 'failed' ? 'text-danger' : 'text-ink-muted'}`}>
            {note}
          </p>
        )}
      </div>
      {row.currentPrice !== null && (
        <p className="shrink-0 text-right text-label tabular-nums">
          {planned ? (
            <>
              <s className="block font-normal text-ink-faint">{formatEuro(row.currentPrice)}</s>
              <span className="text-ink">{formatEuro(row.nextPrice!)}</span>
            </>
          ) : (
            <span className="font-normal text-ink-muted">{formatEuro(row.currentPrice)}</span>
          )}
        </p>
      )}
    </li>
  );
}
