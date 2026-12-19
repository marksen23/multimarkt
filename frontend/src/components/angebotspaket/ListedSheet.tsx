import type { Ref } from 'react';
import { Button, Field, SegmentIndicator, Sheet, inputClass } from '../../ui';
import { CATEGORY_OPTIONS, FACT_LABELS, FACT_PLACEHOLDERS, FUNCTION_CHECKED_OPTIONS, parsePrice } from './model';

export function ListedSheet({
  open,
  onClose,
  fix,
  fixValues,
  onFixValue,
  listingBusy,
  onCompleteMissingFacts,
  portalGroup,
  portal,
  onPortal,
  listingPrice,
  onListingPrice,
  onCreateListing,
}: {
  open: boolean;
  onClose: () => void;
  fix: { projectionId: string; missing: string[] } | null;
  fixValues: Record<string, string>;
  onFixValue: (key: string, value: string) => void;
  listingBusy: boolean;
  onCompleteMissingFacts: () => void;
  portalGroup: Ref<HTMLDivElement>;
  portal: 'KLEINANZEIGEN' | 'OTHER';
  onPortal: (value: 'KLEINANZEIGEN' | 'OTHER') => void;
  listingPrice: string;
  onListingPrice: (value: string) => void;
  onCreateListing: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={fix ? 'Noch kurz ergänzen' : 'Als inseriert markieren'}>
      {fix ? (
        <div className="space-y-4">
          <p className="text-body text-ink-muted">
            Kleinanzeigen braucht für diese Kategorie noch folgende Angaben. Danach wird die Anzeige als online markiert.
          </p>
          {fix.missing.map((key) => (
            <Field key={key} label={FACT_LABELS[key] ?? key}>
              {key === 'functionChecked' || key === 'category' ? (
                <select
                  value={fixValues[key] ?? ''}
                  onChange={(e) => onFixValue(key, e.target.value)}
                  className={inputClass}
                >
                  <option value="">Bitte wählen</option>
                  {(key === 'functionChecked' ? FUNCTION_CHECKED_OPTIONS : CATEGORY_OPTIONS).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={fixValues[key] ?? ''}
                  onChange={(e) => onFixValue(key, e.target.value)}
                  placeholder={FACT_PLACEHOLDERS[key]}
                  className={inputClass}
                />
              )}
            </Field>
          ))}
          <Button
            block
            size="lg"
            loading={listingBusy}
            disabled={fix.missing.some((key) => !fixValues[key]?.trim())}
            onClick={onCompleteMissingFacts}
          >
            Speichern und als online markieren
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-body text-ink-muted">Wo ist die Anzeige online, und zu welchem Preis?</p>
          <div ref={portalGroup} className="relative grid grid-cols-2 gap-2" role="radiogroup" aria-label="Portal">
            <SegmentIndicator className="border-accent bg-accent-soft" />
            {(
              [
                ['KLEINANZEIGEN', 'Kleinanzeigen'],
                ['OTHER', 'Anderes Portal'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={portal === value}
                onClick={() => onPortal(value)}
                className={`tw-seg h-11 rounded-control border text-body font-semibold ${
                  portal === value ? 'border-transparent text-accent' : 'border-line text-ink-muted hover:bg-surface-hover'
                }`}
              >
                <span className="tw-seg-label inline-block">{label}</span>
              </button>
            ))}
          </div>
          {portal === 'OTHER' && (
            <p className="text-label font-normal text-ink-faint">
              Andere Portale werden nicht verfolgt. Den Verkauf meldest du später selbst, ohne Verkaufspreis.
            </p>
          )}
          <Field label="Preis in der Anzeige (€)">
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              placeholder="z. B. 29.99"
              value={listingPrice}
              onChange={(e) => onListingPrice(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Button block size="lg" loading={listingBusy} disabled={parsePrice(listingPrice) === null} onClick={onCreateListing}>
            Bestätigen
          </Button>
        </div>
      )}
    </Sheet>
  );
}
