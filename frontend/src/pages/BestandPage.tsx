import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BulkActions } from '../components/BulkActions';
import { ItemRow, ItemTableHead } from '../components/ItemRow';
import { ListSkeleton } from '../components/Skeleton';
import { useItems } from '../contexts/ItemsContext';
import type { ItemListEntry } from '../api/types';
import { CHANNEL_FILTERS, matchesChannelFilter, type ChannelFilter } from '../lib/channel-status';
import { useEntryState } from '../lib/entry-state';
import { sameLocation } from '../lib/labels';
import { matchesSearch } from '../lib/storage-location';
import { Button, ButtonLink, EmptyState, Icon, LoadError, PageHeader, inputClass, statusInfo, type Phase } from '../ui';

type FilterKey = 'active' | Exclude<Phase, 'conflict'>;
type SortKey = 'newest' | 'oldest' | 'price-desc' | 'price-asc';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'active', label: 'Aktiv' },
  { key: 'capture', label: 'Erfassen' },
  { key: 'review', label: 'Prüfen' },
  { key: 'ready', label: 'Inserieren' },
  { key: 'live', label: 'Online' },
  { key: 'done', label: 'Verkauft' },
  { key: 'archive', label: 'Archiv' },
];

const SORT_LABELS: Record<SortKey, string> = {
  newest: 'Neueste zuerst',
  oldest: 'Älteste zuerst',
  'price-desc': 'Preis absteigend',
  'price-asc': 'Preis aufsteigend',
};

function phaseOf(e: ItemListEntry): Phase {
  const p = statusInfo(e.item.status).phase;
  return p === 'conflict' ? 'live' : p;
}

function matches(e: ItemListEntry, f: FilterKey) {
  const p = phaseOf(e);
  return f === 'active' ? p !== 'done' && p !== 'archive' : p === f;
}

function price(e: ItemListEntry) {
  return e.listings[0]?.sellingPrice ?? 0;
}

function sortEntries(list: ItemListEntry[], sort: SortKey) {
  return [...list].sort((a, b) => {
    switch (sort) {
      case 'oldest':
        return new Date(a.item.createdAt).getTime() - new Date(b.item.createdAt).getTime();
      case 'price-desc':
        return price(b) - price(a);
      case 'price-asc':
        return price(a) - price(b);
      default:
        return new Date(b.item.createdAt).getTime() - new Date(a.item.createdAt).getTime();
    }
  });
}

function readSort(): SortKey {
  try {
    const v = localStorage.getItem('dashboard_sort');
    return v && v in SORT_LABELS ? (v as SortKey) : 'newest';
  } catch {
    return 'newest';
  }
}

interface View {
  filter: FilterKey;
  channel: ChannelFilter;
  search: string;
}

const DEFAULT_VIEW: View = { filter: 'active', channel: 'all', search: '' };

function isView(value: unknown): value is View {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<View>;
  return (
    FILTERS.some((f) => f.key === v.filter) &&
    CHANNEL_FILTERS.some((c) => c.key === v.channel) &&
    typeof v.search === 'string'
  );
}

export function BestandPage() {
  const { entries, error, refresh } = useItems();
  // Gehört zum Eintrag im Verlauf: „Zurück“ vom Artikel zeigt wieder dieselbe Liste.
  const [view, setView] = useEntryState('bestand', DEFAULT_VIEW, isView);
  const { filter, channel, search } = view;
  const setFilter = (next: FilterKey) => setView({ ...view, filter: next });
  const setChannel = (next: ChannelFilter) => setView({ ...view, channel: next });
  const setSearch = (next: string) => setView({ ...view, search: next });
  const [sort, setSort] = useState<SortKey>(readSort);
  // Aus dem QR-Code einer Kiste: genau dieser Lagerort, nicht auch „Regal 20“ bei „Regal 2“.
  const [params, setParams] = useSearchParams();
  const location = params.get('ort');
  const clearLocation = () => setParams({}, { replace: true });
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    refresh();
  }, [refresh]);

  const q = search.trim();
  const searched = entries?.filter((e) => (!location || sameLocation(e.item.storageLocation, location)) && matchesSearch(e, search)) ?? [];
  const inChannel = searched.filter((e) => matchesChannelFilter(e.listings, channel));
  const visible = sortEntries(
    inChannel.filter((e) => matches(e, filter)),
    sort,
  );
  // Was ein Filter ausblendet, zählt nicht mit. So ändert niemand Artikel, die er nicht sieht.
  const selected = visible.filter((e) => picked.has(e.item.id));
  const allSelected = visible.length > 0 && selected.length === visible.length;
  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  const soldCount = entries?.filter((e) => e.item.status === 'SOLD').length ?? 0;

  return (
    <div className="max-w-2xl lg:max-w-6xl mx-auto px-4 pt-6 pb-8 space-y-4">
      <PageHeader
        title="Bestand"
        subtitle={
          entries
            ? q || location || filter !== 'active' || channel !== 'all'
              ? `${visible.length} angezeigt · ${entries.length} gesamt`
              : `${entries.length} Artikel insgesamt`
            : undefined
        }
        action={
          entries && entries.length > 0 ? (
            <div className="flex items-center gap-1">
              {soldCount > 0 && !selecting && (
                <Button variant="ghost" size="sm" icon="download" onClick={() => exportSoldCsv(entries)} aria-label="Verkaufte Artikel als CSV herunterladen">
                  <span className="max-[359px]:hidden">Verkaufsliste</span>
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={selecting ? stopSelecting : () => setSelecting(true)}>
                {selecting ? 'Fertig' : 'Auswählen'}
              </Button>
            </div>
          ) : undefined
        }
      />

      {error && <LoadError message={error} onRetry={refresh} />}

      {entries && entries.length > 0 && (
        <div className="sticky top-0 z-10 -mx-4 px-4 py-2 bg-bg/95 backdrop-blur-sm space-y-2 lg:space-y-0 lg:flex lg:flex-wrap lg:items-center lg:gap-2">
          <div role="search" className="flex gap-2 lg:flex-1 lg:min-w-64">
            <div className="relative flex-1 min-w-0">
              <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none" />
              <input
                type="search"
                placeholder="Artikel oder Lagerort suchen"
                enterKeyHint="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputClass} pl-9`}
                aria-label="Artikel suchen"
              />
            </div>
            <label className="relative shrink-0 w-11 h-11 rounded-control border border-line bg-surface text-ink-muted flex items-center justify-center hover:text-ink focus-within:border-accent">
              <Icon name="sort" />
              <select
                value={sort}
                onChange={(e) => {
                  const key = e.target.value as SortKey;
                  setSort(key);
                  try {
                    localStorage.setItem('dashboard_sort', key);
                  } catch {
                    /* Sortierung bleibt dann nur für diese Sitzung */
                  }
                }}
                className="absolute -inset-px opacity-0 cursor-pointer"
                aria-label={`Sortierung: ${SORT_LABELS[sort]}`}
              >
                {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                  <option key={k} value={k}>
                    {SORT_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="-mx-4 px-4 lg:mx-0 lg:px-0 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]" role="tablist" aria-label="Kanal filtern"> {/* tw-ok: Filter-Pills unterschiedlicher Breite, scrollbar – Farbe wechselt sofort, kein gleitender Indikator */}
            {CHANNEL_FILTERS.map(({ key, label }) => {
              const active = channel === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setChannel(key)}
                  className={`shrink-0 h-11 sm:h-8 px-3.5 sm:px-3 rounded-full text-label border outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? 'bg-ink text-bg border-ink'
                      : 'bg-surface text-ink-muted border-line hover:text-ink hover:border-ink-faint'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="-mx-4 px-4 lg:mx-0 lg:px-0 lg:w-full flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]" role="tablist" aria-label="Artikel filtern"> {/* tw-ok: Filter-Pills unterschiedlicher Breite, scrollbar – Farbe wechselt sofort, kein gleitender Indikator */}
            {FILTERS.map(({ key, label }) => {
              const count = inChannel.filter((e) => matches(e, key)).length;
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(key)}
                  className={`shrink-0 h-11 sm:h-8 px-3.5 sm:px-3 rounded-full text-label border outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? 'bg-ink text-bg border-ink'
                      : 'bg-surface text-ink-muted border-line hover:text-ink hover:border-ink-faint'
                  }`}
                >
                  {label}
                  {count > 0 && <span className="ml-1 tabular-nums opacity-70">{count}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {location && (
        <div className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-2">
          <p className="min-w-0 break-words text-body text-ink">
            Lagerort: <span className="font-semibold">{location}</span>
          </p>
          <Button variant="ghost" size="sm" onClick={clearLocation}>
            Alle anzeigen
          </Button>
        </div>
      )}

      {entries === null && !error && <ListSkeleton />}

      {entries && entries.length === 0 && (
        <EmptyState
          icon="layers"
          title="Noch kein Bestand"
          text="Erfasse deinen ersten Artikel mit einem Foto."
          action={<ButtonLink to="/new" icon="camera">Artikel erfassen</ButtonLink>}
        />
      )}

      {entries && entries.length > 0 && visible.length === 0 && (
        <EmptyState
          icon="search"
          title={
            q
              ? `Keine Treffer für „${q}“`
              : location
                ? 'Hier liegt gerade nichts'
                : channel !== 'all'
                  ? 'Keine Artikel für diesen Kanal'
                  : 'Keine Artikel in dieser Phase'
          }
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setView(DEFAULT_VIEW);
                clearLocation();
              }}
            >
              Filter zurücksetzen
            </Button>
          }
        />
      )}

      {selecting && visible.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-label text-ink-muted tabular-nums" aria-live="polite">
            {selected.length} von {visible.length} ausgewählt
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPicked(new Set(allSelected ? [] : visible.map((e) => e.item.id)))}
          >
            {allSelected ? 'Keine auswählen' : 'Alle auswählen'}
          </Button>
        </div>
      )}

      <div
        aria-live="polite"
        className={`space-y-2 lg:space-y-0 ${
          visible.length > 0 ? 'lg:rounded-card lg:border lg:border-line lg:bg-surface lg:shadow-card lg:overflow-hidden lg:[&>:last-child]:border-b-0' : ''
        }`}
      >
        {visible.length > 0 && <ItemTableHead />}
        {visible.map((e) => (
          <ItemRow
            key={e.item.id}
            entry={e}
            table
            selection={selecting ? { selected: picked.has(e.item.id), onToggle: () => toggle(e.item.id) } : undefined}
          />
        ))}
      </div>
      {selecting && <BulkActions entries={selected} onChanged={refresh} />}
    </div>
  );
}

function exportSoldCsv(entries: ItemListEntry[]) {
  const sold = entries.filter((e) => e.item.status === 'SOLD');
  if (sold.length === 0) return;
  const rows: string[][] = [['Titel', 'Zustand', 'Listingpreis (€)', 'Verkaufspreis (€)', 'Erstellt', 'Aktualisiert']];
  for (const { item, listings, soldPrice } of sold) {
    rows.push([
      item.title ?? item.id,
      item.condition ?? '',
      listings[0]?.sellingPrice?.toFixed(2) ?? '',
      soldPrice?.toFixed(2) ?? '',
      new Date(item.createdAt).toLocaleDateString('de-DE'),
      new Date(item.updatedAt).toLocaleDateString('de-DE'),
    ]);
  }
  const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `verkaufshistorie-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
