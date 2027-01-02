import { useState } from 'react';
import { itemsApi } from '../../api/items';
import type { ListingChannel } from '../../api/types';
import { PriceResearchPanel } from '../../components/PriceResearchPanel';
import type { LogisticsProfile } from '../../logistics/profile';
import { ActionBar, Button, Field, Notice, SectionLabel, inputClass } from '../../ui';

export function PrepareListingStep({
  itemId,
  purchasePriceEur,
  logistics,
  currentTitle,
  busy,
  onUpdateTitle,
  onPrepare,
}: {
  itemId: string;
  purchasePriceEur: number | null;
  logistics: LogisticsProfile;
  currentTitle: string | null;
  busy: boolean;
  onUpdateTitle: (title: string) => Promise<void>;
  onPrepare: (price: number, description?: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(currentTitle ?? '');
  const [price, setPrice] = useState('');
  const [marketMedian, setMarketMedian] = useState<number | null>(null);
  const [description, setDescription] = useState('');
  const [salesGoal, setSalesGoal] = useState('BALANCED');
  const [generating, setGenerating] = useState(false);
  const [autoFilling, setAutoFilling] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [descriptionMissingTokens, setDescriptionMissingTokens] = useState<string[]>([]);
  const [vaguePhrases, setVaguePhrases] = useState<{ phrase: string; suggestion: string }[]>([]);

  const generateDescription = async () => {
    setGenerating(true);
    setGenerateError(null);
    try {
      const result = await itemsApi.generateDescription(itemId, salesGoal);
      setDescription(result.descriptionText);
      setDescriptionMissingTokens(result.gapAnalysis.missingTokens);
      setVaguePhrases(result.vaguePhrases);
    } catch {
      setGenerateError('Vorschlag konnte nicht erzeugt werden.');
    } finally {
      setGenerating(false);
    }
  };

  const autoFill = async () => {
    setAutoFilling(true);
    setGenerateError(null);
    try {
      const [titleResult, descResult, priceResult] = await Promise.all([
        itemsApi.generateTitle(itemId, 'KLEINANZEIGEN'),
        itemsApi.generateDescription(itemId, salesGoal),
        itemsApi.priceResearch(itemId),
      ]);
      setTitle(titleResult.title);
      setDescription(descResult.descriptionText);
      setDescriptionMissingTokens(descResult.gapAnalysis.missingTokens);
      setVaguePhrases(descResult.vaguePhrases);
      if (priceResult.recommendation?.startPriceRecommended) {
        const suggested = priceResult.recommendation.quickSalePrice ?? priceResult.recommendation.listPrice;
        setPrice(String(suggested));
      }
    } catch {
      setGenerateError('Automatisches Ausfüllen fehlgeschlagen — bitte einzeln versuchen.');
    } finally {
      setAutoFilling(false);
    }
  };

  const anyGenerating = generating || autoFilling;

  return (
    <section aria-label="Manuell inserieren" className="space-y-4">
      <SectionLabel
        action={
          <Button variant="ghost" size="sm" icon="sparkle" loading={autoFilling} disabled={anyGenerating || busy} onClick={() => void autoFill()}>
            Alles ausfüllen
          </Button>
        }
      >
        Manuell inserieren
      </SectionLabel>
      <TitleEditor itemId={itemId} title={title} onTitleChange={setTitle} savedTitle={currentTitle} busy={busy} onUpdateTitle={onUpdateTitle} />
      <PriceResearchPanel
        itemId={itemId}
        purchasePriceEur={purchasePriceEur}
        logistics={logistics}
        onSuggestPrice={(p) => setPrice(String(p))}
        onMedianAvailable={setMarketMedian}
      />
      <Field label="Preis (€)">
        <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="Preis in €" value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
      </Field>
      <PriceHint enteredPrice={Number(price)} marketMedian={marketMedian} />
      <Field
        label="Beschreibung"
        count={description.length > 0 ? { value: description.length, max: 1500 } : undefined}
        error={generateError}
        action={
          <div className="flex items-center gap-1">
            <select
              value={salesGoal}
              onChange={(e) => setSalesGoal(e.target.value)}
              className="h-11 sm:h-8 px-2 rounded-control border border-line bg-surface text-label text-ink-muted outline-none focus:border-accent"
              aria-label="Verkaufsziel"
            >
              <option value="BALANCED">Ausgewogen</option>
              <option value="FAST_SALE">Schnell verkaufen</option>
              <option value="MAX_PROFIT">Maximaler Erlös</option>
              <option value="MINIMAL_EFFORT">Minimaler Aufwand</option>
            </select>
            <Button variant="ghost" size="sm" icon="sparkle" loading={generating} disabled={anyGenerating} onClick={() => void generateDescription()}>
              Vorschlag
            </Button>
          </div>
        }
      >
        <textarea
          rows={5}
          placeholder="Optional — leer lassen für eine einfache Standardvorlage"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={`${inputClass} resize-y`}
        />
      </Field>
      {descriptionMissingTokens.length > 0 && (
        <p className="text-label font-normal text-ink-faint">Vergleichsangebote nennen zusätzlich: {descriptionMissingTokens.slice(0, 6).join(', ')}</p>
      )}
      {vaguePhrases.length > 0 && (
        <Notice tone="warning">
          {vaguePhrases.map((v, i) => (
            <p key={i}>
              „{v.phrase}“ ist vage — {v.suggestion}
            </p>
          ))}
        </Notice>
      )}
      <ActionBar>
        <Button size="lg" icon="check" loading={busy} disabled={!price} onClick={() => void onPrepare(Number(price), description || undefined)}>
          Listing anlegen
        </Button>
      </ActionBar>
    </section>
  );
}

function PriceHint({ enteredPrice, marketMedian }: { enteredPrice: number; marketMedian: number | null }) {
  if (!marketMedian || !enteredPrice || isNaN(enteredPrice) || enteredPrice <= 0) return null;
  const ratio = enteredPrice / marketMedian;
  const pct = Math.round((ratio - 1) * 100);
  const median = `${marketMedian.toFixed(0)} €`;
  if (ratio < 0.8) return <p className="text-label font-normal text-accent">{pct} % unter Marktmedian ({median}) — sehr günstig</p>;
  if (ratio <= 1.1)
    return (
      <p className="text-label font-normal text-ink-muted">
        {pct >= 0 ? '+' : ''}
        {pct} % zum Marktmedian ({median}) — fairer Preis
      </p>
    );
  return <p className="text-label font-normal text-warning">+{pct} % über Marktmedian ({median}) — eher hoch</p>;
}

function TitleEditor({
  itemId,
  title,
  onTitleChange,
  savedTitle,
  busy,
  onUpdateTitle,
}: {
  itemId: string;
  title: string;
  onTitleChange: (t: string) => void;
  savedTitle: string | null;
  busy: boolean;
  onUpdateTitle: (title: string) => Promise<void>;
}) {
  const [channel, setChannel] = useState<ListingChannel>('KLEINANZEIGEN');
  const [missingTokens, setMissingTokens] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const saveTitle = async () => {
    await onUpdateTitle(title);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const generateTitle = async () => {
    setGenerating(true);
    setGenerateError(null);
    try {
      const result = await itemsApi.generateTitle(itemId, channel);
      onTitleChange(result.title);
      setMissingTokens(result.gapAnalysis.missingTokens);
    } catch {
      setGenerateError('Vorschlag konnte nicht erzeugt werden.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <Field
        label="Titel"
        error={generateError}
        action={
          <div className="flex items-center gap-1">
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as ListingChannel)}
              className="h-11 sm:h-8 px-2 rounded-control border border-line bg-surface text-label text-ink-muted outline-none focus:border-accent"
              aria-label="Portal für den Titel"
            >
              <option value="KLEINANZEIGEN">Kleinanzeigen</option>
              <option value="EBAY">eBay</option>
              <option value="VINTED">Vinted</option>
            </select>
            <Button variant="ghost" size="sm" icon="sparkle" loading={generating} onClick={() => void generateTitle()}>
              Vorschlag
            </Button>
          </div>
        }
      >
        <input type="text" aria-label="Artikeltitel" placeholder="Titel" value={title} onChange={(e) => onTitleChange(e.target.value)} className={inputClass} />
      </Field>
      <div className="flex items-center justify-between gap-2">
        {missingTokens.length > 0 ? (
          <p className="text-label font-normal text-ink-faint">Vergleichsangebote nennen zusätzlich: {missingTokens.slice(0, 6).join(', ')}</p>
        ) : (
          <span />
        )}
        <Button variant="secondary" size="sm" icon={saved ? 'check' : undefined} loading={busy} disabled={busy || !title || title === savedTitle} onClick={() => void saveTitle()}>
          {saved ? 'Gespeichert' : 'Titel speichern'}
        </Button>
      </div>
    </div>
  );
}
