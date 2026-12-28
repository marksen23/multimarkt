import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ankaufApi } from '../../api/ankauf';
import { ApiRequestError } from '../../api/client';
import type { AnkaufListing, AnkaufWatch, AnkaufWatchOffer } from '../../api/types';
import { parsePrice } from '../../components/angebotspaket/model';
import { formatEuro } from '../../lib/format';
import { Button, Card, Field, Icon, Notice, SectionLabel, Sheet, Spinner, inputClass } from '../../ui';
import { ListingCard } from './ListingCard';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.body.message : fallback;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function priceRange(watch: AnkaufWatch): string {
  const max = formatEuro(watch.maxPriceEur);
  return watch.minPriceEur ? `${formatEuro(watch.minPriceEur)} bis ${max}` : `bis ${max}`;
}

function toListing(offer: AnkaufWatchOffer): AnkaufListing {
  return {
    title: offer.title,
    price: offer.priceEur,
    platform: 'EBAY',
    url: offer.url,
    condition: offer.condition,
    conditionKey: null,
    conditionUncertain: false,
    dealScore: null,
    priceVsMarketPct: null,
  };
}

/** Suchaufträge: eBay-Suchen mit Höchstpreis, die der Server alle 30 Minuten wiederholt. */
export function Suchauftraege({
  query,
  adoptingKey,
  onAdopt,
}: {
  /** Aktueller Suchbegriff der Seite, Vorschlag für einen neuen Auftrag. */
  query: string;
  adoptingKey: string | null;
  onAdopt: (listing: AnkaufListing, key: string) => void;
}) {
  // Eine Mitteilung öffnet die Seite mit ?auftrag=<id>.
  const [params, setParams] = useSearchParams();
  const openId = params.get('auftrag');
  const [watches, setWatches] = useState<AnkaufWatch[] | null>(null);
  const [offers, setOffers] = useState<{ watchId: string; list: AnkaufWatchOffer[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState(false);
  const closeSheet = useCallback(() => setCreating(false), []);

  useEffect(() => {
    let active = true;
    ankaufApi
      .watches()
      .then((rows) => active && setWatches(rows))
      .catch((e) => active && setError(errorMessage(e, 'Suchaufträge konnten nicht geladen werden.')));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!openId) return;
    let active = true;
    ankaufApi
      .watchOffers(openId)
      .then((list) => active && setOffers({ watchId: openId, list }))
      .catch((e) => active && setError(errorMessage(e, 'Die Angebote konnten nicht geladen werden.')));
    return () => {
      active = false;
    };
  }, [openId]);

  const open = (id: string | null) => {
    setError(null);
    setParams(id ? { auftrag: id } : {}, { replace: true });
  };

  const remove = async (watch: AnkaufWatch) => {
    setRemoving(true);
    try {
      await ankaufApi.removeWatch(watch.id);
      setWatches((rows) => rows?.filter((row) => row.id !== watch.id) ?? null);
      open(null);
    } catch (e) {
      setError(errorMessage(e, 'Der Suchauftrag ließ sich nicht löschen.'));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <section aria-label="Suchaufträge" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <SectionLabel>Suchaufträge auf eBay</SectionLabel>
        <Button size="sm" variant="secondary" icon="plus" disabled={watches === null} onClick={() => setCreating(true)}>
          Neu
        </Button>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {watches?.length === 0 && (
        <p className="text-label font-normal text-ink-faint">
          Die App sucht alle 30 Minuten und meldet neue Angebote unter deinem Höchstpreis.
        </p>
      )}
      {watches?.map((watch) => {
        const expanded = watch.id === openId;
        const list = expanded && offers?.watchId === watch.id ? offers.list : null;
        return (
          <Card key={watch.id} className="overflow-hidden">
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => open(expanded ? null : watch.id)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left"
            >
              <span className="min-w-0">
                <span className="block text-body font-semibold text-ink truncate">{watch.keywords}</span>
                <span className="block text-label font-normal text-ink-muted tabular-nums">
                  {priceRange(watch)} · {watch.offerCount} {watch.offerCount === 1 ? 'Angebot' : 'Angebote'}
                </span>
              </span>
              <Icon name="chevronRight" className={`text-ink-faint ${expanded ? 'rotate-90' : ''}`} />
            </button>
            {watch.lastError && (
              <div className="px-4 pb-3">
                <Notice tone="warning">{watch.lastError}</Notice>
              </div>
            )}
            {expanded && (
              <div className="px-4 pb-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-label font-normal text-ink-faint tabular-nums">
                    {watch.lastCheckedAt ? `Zuletzt gesucht ${formatTime(watch.lastCheckedAt)}` : 'Noch nicht gesucht'}
                  </p>
                  <Button size="sm" variant="ghost" icon="trash" loading={removing} onClick={() => void remove(watch)}>
                    Löschen
                  </Button>
                </div>
                {!list && !error && <Spinner />}
                {list?.length === 0 && <p className="text-body text-ink-muted">Gerade gibt es kein passendes Angebot.</p>}
                {list?.map((offer) => (
                  <ListingCard
                    key={offer.id}
                    listing={toListing(offer)}
                    note={`Gefunden ${formatTime(offer.foundAt)} · ${offer.shippingKnown ? 'Preis mit Versand' : 'Versandkosten unbekannt'}`}
                    adopting={adoptingKey === offer.id}
                    onAdopt={() => onAdopt(toListing(offer), offer.id)}
                  />
                ))}
              </div>
            )}
          </Card>
        );
      })}
      <Sheet open={creating} onClose={closeSheet} title="Neuer Suchauftrag">
        {creating && (
          <WatchForm
            initialKeywords={query}
            onCreated={(watch) => {
              setWatches((rows) => [watch, ...(rows ?? [])]);
              setCreating(false);
              open(watch.id);
            }}
          />
        )}
      </Sheet>
    </section>
  );
}

function WatchForm({ initialKeywords, onCreated }: { initialKeywords: string; onCreated: (watch: AnkaufWatch) => void }) {
  const [keywords, setKeywords] = useState(initialKeywords);
  const [maxPrice, setMaxPrice] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const max = parsePrice(maxPrice);

  const submit = async () => {
    if (!max) return;
    setBusy(true);
    setError(null);
    try {
      onCreated(await ankaufApi.createWatch({ keywords: keywords.trim(), maxPriceEur: max, minPriceEur: parsePrice(minPrice) }));
    } catch (e) {
      setError(errorMessage(e, 'Der Suchauftrag ließ sich nicht anlegen.'));
      setBusy(false);
    }
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Field label="Suchbegriff" hint="Je genauer, desto weniger unpassende Treffer.">
        <input
          type="text"
          maxLength={100}
          placeholder="z. B. Nike Air Max 90 42"
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
          className={inputClass}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Höchstpreis (€)">
          <input
            type="text"
            inputMode="decimal"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className={`${inputClass} tabular-nums`}
          />
        </Field>
        <Field label="Mindestpreis (€)">
          <input
            type="text"
            inputMode="decimal"
            placeholder="freiwillig"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            className={`${inputClass} tabular-nums`}
          />
        </Field>
      </div>
      <p className="text-label font-normal text-ink-muted">
        Gesucht wird nach Sofort-Kaufen-Angeboten in ganz Deutschland, ohne Auktionen und Defektes. Ein Mindestpreis
        hält Zubehör heraus. Damit das Handy klingelt, schalte die{' '}
        <Link to="/mitteilungen" className="underline font-semibold">
          Mitteilungen
        </Link>{' '}
        ein.
      </p>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button type="submit" block loading={busy} disabled={busy || !keywords.trim() || !max}>
        Suchauftrag anlegen
      </Button>
    </form>
  );
}
