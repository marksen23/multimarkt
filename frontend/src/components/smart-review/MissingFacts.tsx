import type { ItemAttribute } from '../../api/types';
import { RESALE_CATEGORIES, factLabel } from '../../category/taxonomy';
import { Button, inputClass } from '../../ui';

export function MissingFacts({
  gapKeys,
  extraMissing,
  missingDrafts,
  savingKey,
  anyActionInProgress,
  onDraft,
  onConfirm,
}: {
  gapKeys: string[];
  extraMissing: ItemAttribute[];
  missingDrafts: Record<string, string>;
  savingKey: string | null;
  anyActionInProgress: boolean;
  onDraft: (key: string, value: string) => void;
  onConfirm: (key: string, value?: string) => void;
}) {
  return (
    <>
        {gapKeys.map((key) => (
          <div key={key} className="bg-danger/5 p-4 rounded-card border border-danger/20 space-y-2">
            <label className="block text-body font-bold text-ink">
              {key === 'category'
                ? 'Welche Kategorie passt?'
                : key === 'functionChecked'
                  ? 'Funktioniert der Artikel?'
                  : `${factLabel(key)}?`}
            </label>
            <p className="text-label font-normal text-ink-muted">
              Pflichtangabe dieser Kategorie — auf dem Foto nicht erkennbar
            </p>
            {key === 'functionChecked' ? (
              <div className="grid grid-cols-2 gap-2">
                {(['ja', 'nein'] as const).map((answer) => (
                  <Button
                    key={answer}
                    variant="secondary"
                    disabled={anyActionInProgress}
                    loading={savingKey === key}
                    onClick={() => onConfirm(key, answer)}
                  >
                    {answer === 'ja' ? 'Ja' : 'Nein'}
                  </Button>
                ))}
              </div>
            ) : (
              <div className="flex gap-2">
                {key === 'category' ? (
                  <select
                    value={missingDrafts.category ?? ''}
                    aria-label="Kategorie"
                    onChange={(e) => onDraft('category', e.target.value)}
                    className={`${inputClass} flex-1 min-w-0`}
                  >
                    <option value="">Kategorie wählen…</option>
                    {RESALE_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    aria-label={factLabel(key)}
                    placeholder={`${factLabel(key)} eingeben…`}
                    value={missingDrafts[key] ?? ''}
                    onChange={(e) => onDraft(key, e.target.value)}
                    className={`${inputClass} flex-1 min-w-0`}
                  />
                )}
                <Button
                  variant="soft"
                  disabled={anyActionInProgress || !missingDrafts[key]?.trim()}
                  loading={savingKey === key}
                  onClick={() => onConfirm(key, missingDrafts[key])}
                >
                  OK
                </Button>
              </div>
            )}
          </div>
        ))}

        {/* UNKNOWN attributes outside the category taxonomy */}
        {extraMissing.map((a) => (
          <div key={a.id} className="bg-danger/5 p-4 rounded-card border border-danger/20 space-y-2">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 w-4 h-4 rounded-full bg-danger/20 flex items-center justify-center shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-danger" />
              </span>
              <div className="flex-1 min-w-0">
                <label className="block text-body font-bold text-ink">
                  {factLabel(a.attributeKey)}?
                </label>
                <p className="text-label font-normal text-ink-muted mt-0.5">
                  Auf dem Foto nicht erkennbar — bitte ergänzen
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label={factLabel(a.attributeKey)}
                placeholder={`${factLabel(a.attributeKey)} eingeben…`}
                value={missingDrafts[a.attributeKey] ?? ''}
                onChange={(e) =>
                  onDraft(a.attributeKey, e.target.value)
                }
                className={`${inputClass} flex-1 min-w-0`}
              />
              <Button
                variant="soft"
                disabled={
                  anyActionInProgress ||
                  !missingDrafts[a.attributeKey]?.trim()
                }
                loading={savingKey === a.attributeKey}
                onClick={() => onConfirm(a.attributeKey, missingDrafts[a.attributeKey])}
              >
                OK
              </Button>
            </div>
          </div>
        ))}

    </>
  );
}
