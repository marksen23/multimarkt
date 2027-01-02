import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useToast } from '../components/Toast';
import { bundlesApi } from '../api/bundles';
import { itemsApi } from '../api/items';
import { ApiRequestError } from '../api/client';
import type { BundleDetail, Item, ItemListEntry } from '../api/types';
import { ListingsManager } from '../components/ListingsManager';
import { DetailPageSkeleton } from '../components/Skeleton';
import { Button, Card, EmptyState, Field, Icon, LoadError, Notice, PageHeader, PhaseBadge, SectionLabel, Sheet, Spinner, inputClass } from '../ui';

function AddItemsSection({
  bundleId,
  makesReady,
  busy,
  run,
}: {
  bundleId: string;
  /** Das Bundle ist noch neu und wird durch die ersten Artikel bereit. */
  makesReady: boolean;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  const [readyItems, setReadyItems] = useState<ItemListEntry[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    itemsApi.list('READY').then(setReadyItems).catch(() => setReadyItems([]));
  }, []);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const add = () => run(() => bundlesApi.addItems(bundleId, Array.from(selected)));

  return (
    <div className="bg-surface border border-accent/30 rounded-card shadow-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-micro uppercase text-ink-muted">Bereite Artikel hinzufügen</p>
        {readyItems && readyItems.length > 1 && (
          <button
            type="button"
            onClick={() =>
              setSelected(
                selected.size === readyItems.length
                  ? new Set()
                  : new Set(readyItems.map(({ item }) => item.id)),
              )
            }
            className="text-label text-accent hover:text-accent-hover"
          >
            {selected.size === readyItems.length ? 'Keine' : 'Alle'}
          </button>
        )}
      </div>
      {readyItems === null && (
        <div className="flex items-center gap-2 text-label font-normal text-ink-faint">
          <Spinner />
          Artikel werden geladen…
        </div>
      )}
      {readyItems?.length === 0 && (
        <p className="text-label font-normal text-ink-faint">
          Noch keine bereiten Artikel vorhanden. Artikel zuerst analysieren und bestätigen.
        </p>
      )}
      <div className="space-y-1">
        {readyItems?.map(({ item }) => (
          <label
            key={item.id}
            className={`flex items-center gap-3 bg-surface border rounded-control px-3 py-2.5 text-body text-ink cursor-pointer tw-press tw-flat tw-wide [--tw-hover-fill:transparent] ${
              selected.has(item.id) ? 'border-accent/60 bg-accent-soft/30' : 'border-line hover:border-accent/40'
            }`}
          >
            <input
              type="checkbox"
              checked={selected.has(item.id)}
              onChange={() => toggle(item.id)}
              className="accent-accent"
            />
            <div className="min-w-0">
              <p className="font-medium truncate">{item.title ?? `Artikel ${item.id.slice(0, 8)}`}</p>
              {item.condition && <p className="text-label font-normal text-ink-faint">{item.condition}</p>}
            </div>
          </label>
        ))}
      </div>
      {(readyItems?.length ?? 0) > 0 && (
        <Button
          block
          size="md"
          loading={busy}
          disabled={busy || selected.size === 0}
          onClick={add}
        >
          {selected.size > 0
            ? `${selected.size} Artikel hinzufügen${makesReady ? ' → Bundle bereit' : ''}`
            : 'Artikel auswählen'}
        </Button>
      )}
    </div>
  );
}

function buildBundleDescription(items: Item[]): string {
  const lines = items.map((item) => {
    const name = item.title ?? `Artikel ${item.id.slice(0, 6)}`;
    return item.condition ? `• ${name} (${item.condition})` : `• ${name}`;
  });
  return [
    `Angebotspaket mit ${items.length} ${items.length === 1 ? 'Artikel' : 'Artikeln'}:`,
    '',
    ...lines,
    '',
    'Alle Artikel aus privater Hand, keine Garantie oder Rücknahme.',
  ].join('\n');
}

export function BundleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [detail, setDetail] = useState<BundleDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [price, setPrice] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [confirmDissolve, setConfirmDissolve] = useState(false);
  const [edit, setEdit] = useState<{ title: string; description: string } | null>(null);
  const priceValue = price ?? searchParams.get('preis') ?? '';
  const descriptionValue = description ?? detail?.bundle.description ?? '';

  const reload = useCallback(async () => {
    if (!id) return;
    try {
      setDetail(await bundlesApi.get(id));
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.body.message : 'Unbekannter Fehler');
    }
  }, [id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      const msg = e instanceof ApiRequestError ? e.body.message : 'Unbekannter Fehler';
      setError(msg);
      toast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!detail || !id) {
    if (error) {
      return (
        <div className="max-w-2xl mx-auto px-4 pt-6 pb-8">
          <LoadError
            message={error}
            onRetry={() => {
              setError(null);
              void reload();
            }}
          />
        </div>
      );
    }
    return <DetailPageSkeleton />;
  }

  const { bundle, items, listings } = detail;

  const editable = bundle.status === 'NEW' || bundle.status === 'READY';
  const saveEdit = () =>
    run(async () => {
      if (!edit) return;
      await bundlesApi.update(id, { title: edit.title, description: edit.description });
      setDescription(null);
      toast('Bundle gespeichert.', 'success');
    }).then(() => setEdit(null));
  const canDissolve = ['NEW', 'READY', 'LISTED'].includes(bundle.status);
  const dissolve = () =>
    run(async () => {
      await bundlesApi.dissolve(id);
      toast(
        items.length > 0
          ? 'Bundle aufgelöst. Die Artikel sind wieder einzeln verkaufbar.'
          : 'Bundle aufgelöst.',
        'success',
      );
    }).then(() => setConfirmDissolve(false));

  const prepareListing = () =>
    run(() => bundlesApi.prepareListing(id, Number(priceValue), descriptionValue));

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 pb-8 space-y-4">
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label="Zurück zu Bundles"
        className="inline-flex items-center gap-1 h-11 pl-1 pr-3 -ml-1 rounded-full text-body text-ink-muted hover:bg-surface-hover hover:text-ink"
      >
        <Icon name="chevronLeft" size={20} />
        Bundles
      </button>

      <PageHeader
        title={bundle.title}
        subtitle={bundle.description}
        action={<PhaseBadge status={bundle.status} className="mt-1" />}
      />

      {error && <Notice tone="danger">{error}</Notice>}

      <section aria-label={`Enthaltene Artikel (${items.length})`}>
        <SectionLabel>Enthaltene Artikel ({items.length})</SectionLabel>
        {items.length === 0 && bundle.status !== 'NEW' ? (
          <EmptyState icon="package" title="Noch keine Artikel in diesem Bundle" />
        ) : (
          <div className="space-y-1.5">
            {items.map((item) => (
              <div key={item.id} className="flex items-center gap-1.5">
                <Link
                  to={`/items/${item.id}`}
                  className="flex-1 min-w-0 flex items-center justify-between gap-3 bg-surface border border-line rounded-control px-3 py-2 hover:border-accent/40"
                >
                  <div className="min-w-0">
                    <p className="text-body text-ink font-medium truncate">
                      {item.title ?? `Artikel ${item.id.slice(0, 8)}`}
                    </p>
                    {item.condition && (
                      <p className="text-label font-normal text-ink-faint">{item.condition}</p>
                    )}
                  </div>
                  <PhaseBadge status={item.status} />
                </Link>
                {editable && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`${item.title ?? 'Artikel'} aus dem Bundle nehmen`}
                    onClick={() =>
                      void run(async () => {
                        await bundlesApi.removeItem(id, item.id);
                        toast('Artikel ist wieder einzeln verkaufbar.', 'success');
                      })
                    }
                    className="shrink-0 inline-flex items-center justify-center h-11 w-11 rounded-full text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-50"
                  >
                    <Icon name="x" size={18} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {bundle.status === 'NEW' && (
        <AddItemsSection key={items.length} bundleId={id} makesReady busy={busy} run={run} />
      )}

      {listings.length > 0 && (
        <section aria-label="Listings">
          <SectionLabel>Listings</SectionLabel>
          <ListingsManager
            listings={listings}
            busy={busy}
            run={run}
            emptyLabel="Noch kein Canonical Listing vorhanden."
          />
        </section>
      )}

      {bundle.status === 'READY' && listings.length === 0 && (
        <Card className="p-4 space-y-3">
          <p className="text-micro uppercase text-ink-muted">Listing anlegen</p>

          <Field
            label="Beschreibung"
            count={descriptionValue.length > 0 ? { value: descriptionValue.length, max: 1500 } : undefined}
            action={items.length > 0 ? (
              <button
                type="button"
                onClick={() => setDescription(buildBundleDescription(items))}
                className="tw-tap inline-flex items-center gap-1 text-label text-accent hover:text-accent-hover"
              >
                <Icon name="sparkle" size={14} />
                Vorschlag generieren
              </button>
            ) : undefined}
          >
            <textarea
              rows={5}
              placeholder="Beschreibung des Bundles…"
              value={descriptionValue}
              onChange={(e) => setDescription(e.target.value)}
              className={`${inputClass} resize-none`}
            />
          </Field>

          <Field label="Preis (€)">
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="z. B. 29.99"
              value={priceValue}
              onChange={(e) => setPrice(e.target.value)}
              className={inputClass}
            />
          </Field>

          <Button
            block
            size="md"
            loading={busy}
            disabled={busy || items.length === 0 || !priceValue || !descriptionValue || descriptionValue.length > 1500}
            onClick={prepareListing}
          >
            Listing anlegen
          </Button>
        </Card>
      )}

      {bundle.status === 'READY' && (
        <AddItemsSection key={items.length} bundleId={id} makesReady={false} busy={busy} run={run} />
      )}

      {canDissolve && (
        <div className="pt-2 space-y-2">
          {editable && (
            <Button
              variant="secondary"
              block
              size="md"
              disabled={busy}
              onClick={() => setEdit({ title: bundle.title, description: bundle.description ?? '' })}
            >
              Titel und Beschreibung ändern
            </Button>
          )}
          <Button variant="secondary" block size="md" disabled={busy} onClick={() => setConfirmDissolve(true)}>
            Bundle auflösen
          </Button>
        </div>
      )}

      <Sheet open={edit !== null} onClose={() => setEdit(null)} title="Bundle ändern">
        {edit && (
          <div className="space-y-3">
            <Field label="Titel">
              <input
                type="text"
                maxLength={200}
                value={edit.title}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Beschreibung" count={{ value: edit.description.length, max: 1500 }}>
              <textarea
                rows={4}
                maxLength={1500}
                value={edit.description}
                onChange={(e) => setEdit({ ...edit, description: e.target.value })}
                className={`${inputClass} resize-none`}
              />
            </Field>
            <Button block loading={busy} disabled={busy || !edit.title.trim()} onClick={() => void saveEdit()}>
              Speichern
            </Button>
          </div>
        )}
      </Sheet>

      <Sheet open={confirmDissolve} onClose={() => setConfirmDissolve(false)} title="Bundle auflösen?">
        <p className="text-body text-ink-muted mb-4">
          {items.length > 0
            ? 'Die Artikel bleiben erhalten. Sie stehen danach wieder auf „Bereit“ und lassen sich einzeln verkaufen. Das Bundle selbst wandert zu den abgeschlossenen.'
            : 'Das Bundle wandert zu den abgeschlossenen.'}
        </p>
        <div className="flex gap-2 [&>*]:flex-1">
          <Button variant="secondary" onClick={() => setConfirmDissolve(false)}>
            Abbrechen
          </Button>
          <Button variant="danger" loading={busy} onClick={() => void dissolve()}>
            Auflösen
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
