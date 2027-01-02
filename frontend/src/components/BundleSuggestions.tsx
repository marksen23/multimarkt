import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { bundlesApi } from '../api/bundles';
import { ApiRequestError } from '../api/client';
import type { BundleSuggestion, BundleSuggestionList } from '../api/types';
import { formatEur } from '../margin/sale-closeout';
import { Button, Notice, Spinner } from '../ui';

/**
 * Paketvorschläge (Feature-Plan 3.8). Übernehmen legt ein normales Bundle
 * an. Verwerfen blendet genau diesen Treffer aus. Das manuelle Bündeln
 * bleibt daneben.
 */
export function BundleSuggestions() {
  const [list, setList] = useState<BundleSuggestionList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    bundlesApi
      .suggestions()
      .then(setList)
      .catch((e) => setError(e instanceof ApiRequestError ? e.body.message : 'Unbekannter Fehler'));
  }, []);

  const run = async (fingerprint: string, action: 'accept' | 'dismiss') => {
    setBusyId(fingerprint);
    setError(null);
    try {
      if (action === 'dismiss') {
        await bundlesApi.dismissSuggestion(fingerprint);
        setList((current) =>
          current
            ? {
                ...current,
                suggestions: current.suggestions.filter((entry) => entry.fingerprint !== fingerprint),
              }
            : current,
        );
        return;
      }
      const suggestion = list?.suggestions.find((entry) => entry.fingerprint === fingerprint);
      const bundle = await bundlesApi.acceptSuggestion(fingerprint);
      const price = suggestion ? suggestion.suggestedPriceEur.toFixed(2) : '';
      navigate(price ? `/bundles/${bundle.id}?preis=${encodeURIComponent(price)}` : `/bundles/${bundle.id}`);
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.body.message : 'Unbekannter Fehler');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="bg-surface border border-line rounded-card shadow-card p-4 space-y-3">
      <h2 className="text-micro uppercase text-ink-muted">Vorschläge</h2>
      {error && <Notice tone="danger">{error}</Notice>}
      {!list && !error && (
        <div className="flex items-center gap-2 text-label font-normal text-ink-faint">
          <Spinner />
          Vorschläge werden gesucht…
        </div>
      )}
      {list && list.thresholdEur == null && (
        <p className="text-body text-ink-muted">
          Lege unter Erwartete Marge eine Schwelle fest. Darunter schlägt die App Pakete vor, wenn
          mehrere Artikel dieselbe Kategorie, Größe oder Marke haben.
        </p>
      )}
      {list && list.thresholdEur != null && list.suggestions.length === 0 && (
        <p className="text-body text-ink-muted">
          Keine Vorschläge. Mehrere bereite Artikel mit derselben Kategorie, Größe oder Marke, deren
          Einzelmarge unter {formatEur(list.thresholdEur)} liegt, erscheinen hier.
        </p>
      )}
      <div className="space-y-3">
        {list?.suggestions.map((suggestion) => (
          <SuggestionCard
            key={suggestion.fingerprint}
            suggestion={suggestion}
            busy={busyId === suggestion.fingerprint}
            disabled={busyId != null}
            onAccept={() => void run(suggestion.fingerprint, 'accept')}
            onDismiss={() => void run(suggestion.fingerprint, 'dismiss')}
          />
        ))}
      </div>
    </section>
  );
}

function SuggestionCard({
  suggestion,
  busy,
  disabled,
  onAccept,
  onDismiss,
}: {
  suggestion: BundleSuggestion;
  busy: boolean;
  disabled: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  return (
    <article className="border border-accent/30 bg-accent-soft/40 rounded-control p-3 space-y-2">
      <p className="text-body font-bold text-ink">{suggestion.title}</p>
      <p className="text-label font-normal text-ink-muted">{suggestion.description}</p>
      <ul className="space-y-1">
        {suggestion.items.map((item) => (
          <li key={item.id} className="text-label font-normal text-ink flex justify-between gap-3">
            <span>{item.title ?? `Artikel ${item.id.slice(0, 8)}`}</span>
            <span className="text-ink-faint shrink-0 tabular-nums">Einzelmarge {formatEur(item.marginEur)}</span>
          </li>
        ))}
      </ul>
      <p className="text-label font-normal text-ink">
        Abholpreis <span className="font-bold tabular-nums">{formatEur(suggestion.suggestedPriceEur)}</span>
        {' · '}
        Marge <span className="font-bold tabular-nums">{formatEur(suggestion.bundleMarginEur)}</span>
      </p>
      <div className="flex gap-2">
        <Button variant="soft" size="sm" loading={busy} disabled={disabled} onClick={onAccept}>
          Übernehmen
        </Button>
        <Button size="sm" variant="secondary" loading={busy} disabled={disabled} onClick={onDismiss}>
          Verwerfen
        </Button>
      </div>
    </article>
  );
}
