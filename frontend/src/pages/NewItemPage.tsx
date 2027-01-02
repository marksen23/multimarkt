import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { itemsApi } from '../api/items';
import { ApiRequestError } from '../api/client';
import type { Item } from '../api/types';
import { CaptureProgress } from '../components/CaptureProgress';
import { PhotoCapture } from '../components/PhotoCapture';
import { batchSessionLabel, readBatchSession, rememberBatchItem, type BatchSessionItem } from '../lib/batch-session';
import { STORAGE_LOCATION_MAX, readBatchLocation, rememberBatchLocation } from '../lib/storage-location';
import { Button, Card, Field, Icon, Notice, PageHeader, SegmentIndicator, inputClass, useSegmentIndicator } from '../ui';

/**
 * README §3 Schritt 1: "Fotografieren statt Formulare ausfüllen." Der
 * Nutzer wählt/fotografiert den Artikel — Item-Erstellung, Foto-Upload und
 * KI-Analyse laufen dahinter als EIN zusammenhängender Vorgang, nicht als
 * drei separate Klicks. Die Serienerfassung legt den Artikel ab und startet
 * Gemini im Hintergrund, damit der nächste Gegenstand sofort drankommt.
 */
export function NewItemPage() {
  const location = useLocation();
  const prefillTitle = (location.state as { title?: string } | null)?.title ?? '';
  const [series, setSeries] = useState(() => new URLSearchParams(location.search).get('serie') === '1');
  const modeGroup = useSegmentIndicator<HTMLDivElement>(series);
  const [photos, setPhotos] = useState<File[]>([]);
  const [hint, setHint] = useState('');
  const [title, setTitle] = useState(prefillTitle);
  const [purchasePrice, setPurchasePrice] = useState('');
  const [storageLocation, setStorageLocation] = useState(() => (series ? readBatchLocation() : ''));
  const [titleExpanded, setTitleExpanded] = useState(!!prefillTitle);
  const [stage, setStage] = useState<'idle' | 'creating' | 'uploading' | 'analyzing'>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<BatchSessionItem[]>(() => readBatchSession());
  const [sessionItems, setSessionItems] = useState<Record<string, Item>>({});
  const navigate = useNavigate();
  const creating = stage !== 'idle';

  useEffect(() => {
    if (!series || session.length === 0) return;
    let active = true;
    const load = () => {
      Promise.all(session.map((row) => itemsApi.get(row.id).catch(() => null))).then((details) => {
        if (!active) return;
        const next: Record<string, Item> = {};
        for (const detail of details) {
          if (detail) next[detail.item.id] = detail.item;
        }
        setSessionItems(next);
      });
    };
    load();
    const interval = setInterval(load, 3000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [series, session]);

  const resetForm = () => {
    setPhotos([]);
    setHint('');
    setTitle('');
    setPurchasePrice('');
    setTitleExpanded(false);
    setUploadProgress(0);
    setStage('idle');
  };

  const start = async () => {
    setError(null);
    setUploadProgress(0);
    let createdItemId: string | null = null;
    try {
      setStage('creating');
      const item = await itemsApi.create(title || undefined, storageLocation.trim() || undefined);
      createdItemId = item.id;
      setStage('uploading');
      await itemsApi.analyze(item.id, photos, (fraction) => {
        setUploadProgress(fraction);
        if (fraction >= 0.999) setStage('analyzing');
      }, hint);
      navigate(`/items/${item.id}`);
    } catch (e) {
      if (createdItemId) {
        const message = e instanceof ApiRequestError ? e.body.message : 'Die Analyse ist fehlgeschlagen.';
        navigate(`/items/${createdItemId}`, { state: { analysisError: message } });
        return;
      }
      setError(e instanceof ApiRequestError ? e.body.message : 'Unbekannter Fehler');
    } finally {
      setStage('idle');
    }
  };

  const saveAndNext = async () => {
    setError(null);
    setUploadProgress(0);
    try {
      setStage('uploading');
      const price = purchasePrice.trim() === '' ? null : Number(purchasePrice.replace(',', '.'));
      const item = await itemsApi.batchCapture(
        photos,
        {
          hint,
          title,
          purchasePriceEur: price != null && Number.isFinite(price) ? price : null,
          storageLocation,
        },
        (fraction) => setUploadProgress(fraction),
      );
      // Der Lagerort bleibt stehen: Eine Serie landet meist in derselben Kiste.
      rememberBatchLocation(storageLocation);
      setSession(rememberBatchItem({ id: item.id, title: item.title }));
      resetForm();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.body.message : 'Der Artikel konnte nicht gespeichert werden.');
      setStage('idle');
    }
  };

  const retry = async (id: string) => {
    try {
      const item = await itemsApi.retryAnalysis(id);
      setSessionItems((prev) => ({ ...prev, [id]: item }));
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.body.message : 'Die Analyse ließ sich nicht erneut starten.');
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 pb-8 space-y-4">
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label="Zurück"
        className="tw-press tw-flat inline-flex items-center gap-1 h-10 pl-1 pr-3 -ml-1 rounded-full text-body text-ink-muted hover:text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Icon name="chevronLeft" size={20} />
        Zurück
      </button>
      <PageHeader
        title={series ? 'Serienerfassung' : 'Neuer Artikel'}
        subtitle={
          series
            ? 'Fotografiere einen Artikel, speichere ihn und nimm sofort den nächsten. Die KI arbeitet im Hintergrund.'
            : 'Fotografiere den Gegenstand. Ein zweites Foto vom Etikett oder Typenschild hilft bei Marke und Modell. Die KI trägt nur ein, was sie sieht, und markiert Unsicheres.'
        }
      />

      <div ref={modeGroup} className="relative grid grid-cols-2 gap-2" role="group" aria-label="Erfassungsart">
        <SegmentIndicator className="border-hairline bg-accent" />
        <button
          type="button"
          aria-pressed={!series}
          onClick={() => setSeries(false)}
          className={`tw-seg h-11 rounded-control border text-body font-semibold ${
            !series ? 'text-accent-ink border-transparent' : 'bg-surface text-ink border-line'
          }`}
        >
          <span className="tw-seg-label inline-block">Einzeln</span>
        </button>
        <button
          type="button"
          aria-pressed={series}
          onClick={() => {
            setSeries(true);
            setStorageLocation((current) => current || readBatchLocation());
          }}
          className={`tw-seg h-11 rounded-control border text-body font-semibold ${
            series ? 'text-accent-ink border-transparent' : 'bg-surface text-ink border-line'
          }`}
        >
          <span className="tw-seg-label inline-block">Serienerfassung</span>
        </button>
      </div>

      {series && session.length > 0 && (
        <p className="text-label text-ink-muted" aria-live="polite">
          {batchSessionLabel(session.length)}
        </p>
      )}

      <Card className="p-4 space-y-4">
        <PhotoCapture files={photos} onChange={setPhotos} />

        <Field
          label="Hinweis für die KI (optional)"
          hint="Hilft bei Marke und Modell. Was nur im Hinweis steht und nicht auf dem Foto zu sehen ist, wird als unsicher markiert."
        >
          <input
            type="text"
            enterKeyHint="done"
            aria-label="Hinweis für die KI"
            placeholder="z.B. Bosch Bohrmaschine"
            maxLength={200}
            value={hint}
            onChange={(event) => setHint(event.target.value)}
            className={inputClass}
          />
        </Field>

        {series && (
          <Field label="Einkaufspreis (optional)" hint="Nur wenn du den Einstand schon kennst.">
            <input
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              aria-label="Einkaufspreis"
              placeholder="z.B. 4,50"
              value={purchasePrice}
              onChange={(event) => setPurchasePrice(event.target.value)}
              className={inputClass}
            />
          </Field>
        )}

        <Field
          label="Lagerort (optional)"
          hint={series ? 'Bleibt für den nächsten Artikel stehen.' : 'Damit du den Artikel nach dem Verkauf wiederfindest.'}
        >
          <input
            type="text"
            enterKeyHint="done"
            aria-label="Lagerort"
            placeholder="z.B. Regal 2, Kiste B"
            maxLength={STORAGE_LOCATION_MAX}
            value={storageLocation}
            onChange={(event) => setStorageLocation(event.target.value)}
            className={inputClass}
          />
        </Field>

        <details
          className="text-body"
          open={titleExpanded}
          onToggle={(e) => setTitleExpanded((e.target as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer text-ink-muted font-medium">
            Titel schon jetzt vergeben (optional)
          </summary>
          <input
            type="text"
            enterKeyHint="done"
            aria-label="Artikeltitel (optional)"
            placeholder="z.B. Herrenjacke schwarz"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={`${inputClass} mt-2`}
          />
        </details>

        {error && <Notice tone="danger">{error}</Notice>}
      </Card>

      {series && session.length > 0 && (
        <section aria-label="Artikel dieser Serie" className="space-y-2">
          {session
            .slice()
            .reverse()
            .map((row) => {
              const item = sessionItems[row.id];
              const failed = item?.analysisStatus === 'failed';
              const ready = item?.status === 'REVIEW_REQUIRED' || item?.status === 'READY' || item?.analysisStatus === 'ready';
              const label = failed ? 'Fehler' : ready ? 'bereit' : 'läuft';
              return (
                <Card key={row.id} className="p-3 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <Link to={`/items/${row.id}?review=1`} className="text-body font-semibold text-ink truncate block">
                      {item?.title ?? row.title ?? 'Unbenannter Artikel'}
                    </Link>
                    <p className={`text-label ${failed ? 'text-danger' : 'text-ink-muted'}`}>
                      {label}
                      {failed && item?.analysisError ? ` · ${item.analysisError}` : ''}
                    </p>
                  </div>
                  {failed && (
                    <Button size="sm" variant="secondary" onClick={() => void retry(row.id)}>
                      Erneut analysieren
                    </Button>
                  )}
                </Card>
              );
            })}
        </section>
      )}

      <div className="sticky bottom-above-nav z-10 -mx-4 px-4 pt-3 pb-6 sm:pb-3 bg-gradient-to-t from-bg via-bg/95 to-transparent space-y-2">
        {stage !== 'idle' && <CaptureProgress stage={stage} uploadPercent={uploadProgress * 100} />}
        {series ? (
          <Button size="lg" block loading={creating} disabled={creating || photos.length === 0} onClick={() => void saveAndNext()}>
            {stage === 'uploading' ? `Fotos werden hochgeladen… ${Math.round(uploadProgress * 100)}%` : 'Speichern & nächster Artikel'}
          </Button>
        ) : (
          <Button size="lg" block loading={creating} disabled={creating || photos.length === 0} onClick={start}>
            {stage === 'creating' && 'Artikel wird angelegt…'}
            {stage === 'uploading' && `Fotos werden hochgeladen… ${Math.round(uploadProgress * 100)}%`}
            {stage === 'analyzing' && 'KI analysiert die Fotos…'}
            {stage === 'idle' && 'Analysieren'}
          </Button>
        )}
        {series && (
          <Button variant="ghost" block onClick={() => navigate('/')}>
            Zur Prüfung auf Heute
          </Button>
        )}
      </div>
    </div>
  );
}
