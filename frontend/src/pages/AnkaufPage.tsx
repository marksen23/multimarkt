import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ankaufApi } from '../api/ankauf';
import { ApiRequestError } from '../api/client';
import { itemsApi } from '../api/items';
import type {
  AnkaufListing,
  AnkaufResearchResult,
  AnkaufSearchProfile,
  AnkaufSearchSummary,
} from '../api/types';
import { MarketplaceSearchLinks } from '../components/MarketplaceSearchLinks';
import { Button, Card, EmptyState, Field, Notice, PageHeader, SectionLabel, Spinner, inputClass } from '../ui';
import { ListingCard } from './ankauf/ListingCard';
import { Suchauftraege } from './ankauf/Suchauftraege';
import { formatEuro } from '../lib/format';

type ConditionKey = 'alle' | 'wie_neu' | 'gut' | 'gebraucht' | 'defekt' | 'unsicher';

const RADIUS_OPTIONS_KM = [5, 10, 20, 30, 50, 100, 150, 200];

const CONDITION_LABELS: Record<ConditionKey, string> = {
  alle: 'Alle',
  wie_neu: 'Wie neu',
  gut: 'Gut erhalten',
  gebraucht: 'Gebraucht',
  defekt: 'Defekt',
  unsicher: 'Unsicher',
};

const PLATFORM_LABELS: Record<string, string> = {
  KLEINANZEIGEN: 'Kleinanzeigen',
  EBAY: 'eBay',
  VINTED: 'Vinted',
  FACEBOOK: 'Facebook',
  SONSTIGE: 'Sonstige',
};

function matchesCondition(listing: AnkaufListing, condition: ConditionKey): boolean {
  if (condition === 'alle') return true;
  if (condition === 'unsicher') return listing.conditionUncertain;
  return listing.conditionKey === condition;
}

function todayLocal(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiRequestError ? error.body.message : fallback;
}

function formatSearchedAt(iso: string): string {
  return new Date(iso).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AnkaufPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [radiusKm, setRadiusKm] = useState(20);
  const [savedProfile, setSavedProfile] = useState<AnkaufSearchProfile | null>(null);
  const [searches, setSearches] = useState<AnkaufSearchSummary[]>([]);
  const [activeSearchId, setActiveSearchId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [result, setResult] = useState<AnkaufResearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeCondition, setActiveCondition] = useState<ConditionKey>('alle');
  const [adoptingKey, setAdoptingKey] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    Promise.all([ankaufApi.profile(), ankaufApi.searches()])
      .then(([profile, history]) => {
        if (!active) return;
        setSavedProfile(profile);
        setPostalCode(profile.postalCode ?? '');
        setRadiusKm(profile.radiusKm);
        setSearches(history);
      })
      .catch((e) => {
        if (!active) return;
        setError(errorMessage(e, 'Suchprofil konnte nicht geladen werden.'));
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const postalOk = /^\d{5}$/.test(postalCode.trim());

  const adopt = async (listing: AnkaufListing, key: string) => {
    setAdoptingKey(key);
    setError(null);
    try {
      const item = await itemsApi.createFromPurchase({
        title: listing.title,
        price: listing.price,
        portal: PLATFORM_LABELS[listing.platform] ?? listing.platform,
        date: todayLocal(),
        condition: listing.condition,
        url: listing.url,
      });
      navigate(`/items/${item.id}`);
    } catch {
      setError('Einkauf konnte nicht übernommen werden.');
      setAdoptingKey(null);
    }
  };

  const ensureProfile = async (): Promise<boolean> => {
    const plz = postalCode.trim();
    if (!/^\d{5}$/.test(plz)) {
      setError('Die PLZ braucht fünf Ziffern.');
      return false;
    }
    if (savedProfile?.postalCode === plz && savedProfile.radiusKm === radiusKm) return true;
    const profile = await ankaufApi.updateProfile({ postalCode: plz, radiusKm });
    setSavedProfile(profile);
    setPostalCode(profile.postalCode ?? plz);
    setRadiusKm(profile.radiusKm);
    return true;
  };

  const search = async (kw: string) => {
    if (!kw.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setActiveCondition('alle');
    setActiveSearchId(null);
    try {
      const ready = await ensureProfile();
      if (!ready) return;
      const next = await ankaufApi.search(kw.trim());
      setResult(next);
      setQuery(kw.trim());
      try {
        const history = await ankaufApi.searches();
        setSearches(history);
        setActiveSearchId(history[0]?.id ?? null);
      } catch {
        // Die Treffer bleiben sichtbar, auch wenn die Liste gerade nicht lädt.
      }
    } catch (e) {
      setError(errorMessage(e, 'Suche fehlgeschlagen. Bitte erneut versuchen.'));
    } finally {
      setLoading(false);
    }
  };

  const openSaved = async (item: AnkaufSearchSummary) => {
    setLoading(true);
    setError(null);
    setActiveCondition('alle');
    setQuery(item.keywords);
    try {
      setResult(await ankaufApi.openSearch(item.id));
      setActiveSearchId(item.id);
    } catch (e) {
      setError(errorMessage(e, 'Diese Suche ließ sich nicht öffnen.'));
    } finally {
      setLoading(false);
    }
  };

  const visibleListings =
    result?.listings.filter((l) => matchesCondition(l, activeCondition)) ?? [];

  const conditionImpact = result?.conditionPriceImpact ?? {};
  const placeLabel = savedProfile?.postalCode
    ? `PLZ ${savedProfile.postalCode} · ${savedProfile.radiusKm} km`
    : null;

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 pb-8 space-y-4">
      <PageHeader
        title="Ankauf-Recherche"
        subtitle="Gebrauchtangebote rund um deine PLZ — Kleinanzeigen, eBay, Vinted und mehr"
      />

      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="grid grid-cols-[minmax(0,1fr)_9rem] gap-2">
            <Field label="PLZ">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={5}
                placeholder="z. B. 50667"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                className={inputClass}
              />
            </Field>
            <Field label="Umkreis">
              <select
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className={inputClass}
              >
                {RADIUS_OPTIONS_KM.map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="text-label font-normal text-ink-faint flex items-center gap-1.5">
            {profileLoading && <Spinner />}
            <span>
              {profileLoading
                ? 'Suchprofil wird geladen…'
                : placeLabel
                  ? `Suchprofil: ${placeLabel}`
                  : 'Die Suche startet, sobald die PLZ steht.'}
              {postalCode.length > 0 && !postalOk ? ' · PLZ mit fünf Ziffern.' : ''}
            </span>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void search(query);
          }}
          aria-label="Artikelsuche"
          className="flex gap-2"
        >
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            aria-label="Suchbegriff"
            placeholder="z. B. Nike Air Max 90 Gr. 42"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={`${inputClass} flex-1 min-w-0`}
          />
          <Button
            type="submit"
            disabled={loading || profileLoading || !query.trim() || !postalOk}
            loading={loading}
            className="whitespace-nowrap"
          >
            Suchen
          </Button>
        </form>

        {searches.length > 0 && (
          <div>
            <SectionLabel>Letzte Suchen</SectionLabel>
            <div className="-mx-4 px-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              {searches.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={activeSearchId === item.id}
                  onClick={() => void openSaved(item)}
                  className={`shrink-0 text-left px-3 py-2 rounded-control border text-label font-normal ${
                    activeSearchId === item.id
                      ? 'bg-ink text-bg border-ink'
                      : 'bg-surface text-ink-muted border-line hover:border-accent hover:text-accent'
                  }`}
                >
                  <span className="block font-semibold">{item.keywords}</span>
                  <span
                    className={`block mt-0.5 tabular-nums ${activeSearchId === item.id ? 'opacity-80' : 'text-ink-faint'}`}
                  >
                    {item.postalCode} · {item.radiusKm} km · {item.listingCount} Angebote ·{' '}
                    {formatSearchedAt(item.searchedAt)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {error && <Notice tone="danger">{error}</Notice>}
      </div>

      <Suchauftraege query={query} adoptingKey={adoptingKey} onAdopt={(listing, key) => void adopt(listing, key)} />

      <div aria-live="polite">
      {loading && (
        <div role="status" aria-label="Suche läuft…" className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-4 space-y-2 animate-pulse">
              <div className="h-4 bg-line rounded w-3/4" />
              <div className="h-3 bg-line rounded w-1/2" />
              <div className="h-3 bg-line rounded w-1/3" />
            </Card>
          ))}
        </div>
      )}

      {result && !loading && (
        <div className="space-y-4">
          {result.notice && <Notice tone={result.illustrative ? 'warning' : 'info'}>{result.notice}</Notice>}
          {(result.searchLinks?.length ?? 0) > 0 && (
            <div className="space-y-1.5">
              <p className="text-micro uppercase text-ink-muted">Direkt auf der Plattform suchen</p>
              <MarketplaceSearchLinks links={result.searchLinks} />
            </div>
          )}
          {result.marketMedianEur !== null && (
            <div className="bg-accent-soft border border-accent/20 rounded-control px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-micro uppercase text-ink-muted">Fairer Marktpreis</p>
                  <p className="text-display text-accent tabular-nums mt-0.5">
                    {formatEuro(result.marketMedianEur)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-label font-normal text-ink-faint">{result.listings.length} Angebote</p>
                  <p className="text-label font-normal text-ink-faint">{result.location}</p>
                </div>
              </div>
            </div>
          )}

          <div className="-mx-4 px-4 flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide" role="tablist" aria-label="Zustand filtern"> {/* tw-ok: Filter-Pills unterschiedlicher Breite, scrollbar – Farbe wechselt sofort, kein gleitender Indikator */}
            {(Object.keys(CONDITION_LABELS) as ConditionKey[]).map((key) => {
              const count = result.listings.filter((l) => matchesCondition(l, key)).length;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={activeCondition === key}
                  onClick={() => setActiveCondition(key)}
                  className={`shrink-0 h-11 sm:h-8 px-3.5 sm:px-3 rounded-full text-label border ${
                    activeCondition === key
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink-muted border-line hover:border-accent hover:text-accent'
                  }`}
                >
                  {CONDITION_LABELS[key]}
                  {count > 0 && <span className="ml-1 tabular-nums opacity-70">{count}</span>}
                </button>
              );
            })}
          </div>

          {activeCondition !== 'alle' &&
            activeCondition !== 'unsicher' &&
            conditionImpact[activeCondition] && (
              <div className="px-3 py-2 bg-surface border border-line rounded-control">
                <p className="text-label font-normal text-ink-muted">
                  <span className="font-semibold text-ink">{CONDITION_LABELS[activeCondition]}:</span>{' '}
                  {conditionImpact[activeCondition].label}
                  {result.marketMedianEur !== null && (
                    <span className="ml-1 text-ink-faint tabular-nums">
                      (≈ {formatEuro(result.marketMedianEur * conditionImpact[activeCondition].factor, 0)})
                    </span>
                  )}
                </p>
              </div>
            )}

          {activeCondition === 'unsicher' && (
            <div className="px-3 py-2 bg-surface border border-line rounded-control">
              <p className="text-label font-normal text-ink-muted">
                Die Quelle nennt keinen eindeutigen Zustand. Angezeigt wird die Angabe aus der Anzeige.
              </p>
            </div>
          )}

          <div className="space-y-3">
            {visibleListings.length === 0 && (
              <EmptyState icon="search" title="Keine Angebote für diesen Filter" />
            )}
            {visibleListings.map((listing, i) => {
              const key = `${listing.platform}-${listing.title}-${i}`;
              return (
                <ListingCard
                  key={key}
                  listing={listing}
                  adopting={adoptingKey === key}
                  onAdopt={() => void adopt(listing, key)}
                />
              );
            })}
          </div>
        </div>
      )}
      </div>

      {!result && !loading && !error && (
        <div className="pt-2 text-center">
          <p className="text-body text-ink-faint">
            Gib einen Suchbegriff ein — z. B. „iPhone 14 128GB" oder „Lederjacke Gr. M".
          </p>
          <p className="text-label font-normal text-ink-faint mt-2">
            {placeLabel ? `Standort: ${placeLabel}` : 'Standort: deine PLZ'}
          </p>
        </div>
      )}
    </div>
  );
}

