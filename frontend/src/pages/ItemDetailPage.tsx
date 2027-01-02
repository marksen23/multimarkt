import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useToast } from '../components/Toast';
import { followUpsApi, type ItemFollowUp } from '../api/follow-ups';
import { itemsApi } from '../api/items';
import { worklistApi } from '../api/worklist';
import { ApiRequestError } from '../api/client';
import type { ItemDetail } from '../api/types';
import { buildPhotoBriefing } from '../category/photo-briefing';
import { handoverSummary } from '../logistics/handover';
import { toLogisticsProfile } from '../logistics/profile';
import { DetectedSalesSection } from '../components/DetectedSalesSection';
import { Angebotspaket } from '../components/Angebotspaket';
import { SmartReviewPanel } from '../components/SmartReviewPanel';
import { DispositionPanel } from '../components/DispositionPanel';
import { FollowUpPanel } from '../components/FollowUpPanel';
import { MarkdownPanel } from '../components/MarkdownPanel';
import { LogisticsProfileForm } from '../components/LogisticsProfileForm';
import { ListingsManager } from '../components/ListingsManager';
import { TemplateApplyCard } from '../components/TemplateApplyCard';
import { nextReviewId } from '../lib/batch-session';
import { PhotoGallery } from '../components/PhotoGallery';
import { PhotoQualityPanel } from '../components/PhotoQualityPanel';
import { ReceiptList } from '../components/ReceiptList';
import { PrivateNoteForm } from '../components/PrivateNoteForm';
import { PurchasePanel } from '../components/PurchasePanel';
import { BuyerMessages } from '../components/BuyerMessages';
import { ReservationForm } from '../components/ReservationForm';
import { StorageLocationForm } from '../components/StorageLocationForm';
import { DetailPageSkeleton } from '../components/Skeleton';
import { useItems } from '../contexts/ItemsContext';
import { formatEuro } from '../lib/format';
import { usePageTitle } from '../lib/page-title';
import { RESERVABLE, reservationLabel, reservationOf } from '../lib/reservation';
import { nextStepHint } from '../lib/next-step';
import { AnalyzeStep } from './item-detail/AnalyzeStep';
import { ConflictResolutionPanel } from './item-detail/ConflictResolutionPanel';
import { CopyDescriptionButton } from './item-detail/CopyDescriptionButton';
import { FinishedScreen } from './item-detail/FinishedScreen';
import { NegotiationEntry } from './item-detail/NegotiationEntry';
import { PrepareListingStep } from './item-detail/PrepareListingStep';
import { SoldSheet } from './item-detail/SoldSheet';
import {
  ActionBar,
  Button,
  ButtonLink,
  EmptyState,
  Icon,
  MoreMenu,
  Notice,
  PhaseBadge,
  PhaseStepper,
  SectionLabel,
  Sheet,
  type MoreMenuItem,
} from '../ui';

const DISCARDABLE = new Set(['NEW', 'ANALYZING', 'REVIEW_REQUIRED', 'READY']);
const SELLABLE = new Set(['READY', 'LISTED']);
const FINISHED = new Set(['SOLD', 'CANCELLED', 'ARCHIVED']);

export function ItemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const reviewMode = searchParams.get('review') === '1';
  const handoverRef = useRef<HTMLDetailsElement>(null);
  const [nextReviewItemId, setNextReviewItemId] = useState<string | null>(null);
  const toast = useToast();
  const { refresh: refreshItems } = useItems();
  const [detail, setDetail] = useState<ItemDetail | null>(null);
  const [followUp, setFollowUp] = useState<ItemFollowUp | null>(null);
  const [error, setError] = useState<string | null>(
    () => (location.state as { analysisError?: string } | null)?.analysisError ?? null,
  );
  // Laden gescheitert: „gibt es nicht“ (404) ist etwas anderes als „der Server hakt“.
  const [loadError, setLoadError] = useState<{ message: string; missing: boolean } | null>(null);
  usePageTitle(detail ? (detail.item.title ?? 'Unbenannter Artikel') : 'Artikel');
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<'discard' | 'sold' | null>(null);
  const [manual, setManual] = useState(false);
  const [showTexts, setShowTexts] = useState(false);

  const reload = useCallback(async () => {
    if (!id) return;
    try {
      const next = await itemsApi.get(id);
      setDetail(next);
      if (next.item.status === 'LISTED') {
        setFollowUp(await followUpsApi.forItem(id));
      } else {
        setFollowUp(null);
      }
      setLoadError(null);
    } catch (e) {
      const message = e instanceof ApiRequestError ? e.body.message : 'Unbekannter Fehler';
      setError(message);
      setLoadError({ message, missing: e instanceof ApiRequestError && e.status === 404 });
    }
  }, [id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!reviewMode || !id) {
      setNextReviewItemId(null);
      return;
    }
    let active = true;
    worklistApi
      .review()
      .then((queue) => {
        if (!active) return;
        const ids = queue.entries
          .filter((entry) => entry.kind === 'review' || entry.kind === 'listing' || entry.kind === 'failed')
          .map((entry) => entry.item.id);
        setNextReviewItemId(nextReviewId(ids, id));
      })
      .catch(() => {
        if (active) setNextReviewItemId(null);
      });
    return () => {
      active = false;
    };
  }, [reviewMode, id, detail?.item.status]);

  const status = detail?.item.status;

  useEffect(() => {
    if (status !== 'ANALYZING') return;
    const interval = setInterval(() => void reload(), 3000);
    return () => clearInterval(interval);
  }, [status, reload]);

  const photoProgress = detail?.photos
    .map((photo) => `${photo.id}:${photo.enhancementStatus ?? ''}`)
    .join('|');
  useEffect(() => {
    if (!photoProgress) return;
    if (!photoProgress.includes('pending') && !photoProgress.includes('processing')) return;
    const interval = setInterval(() => void reload(), 2000);
    return () => clearInterval(interval);
  }, [photoProgress, reload]);

  const prevStatus = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (prevStatus.current === 'ANALYZING' && status && status !== 'ANALYZING') {
      toast('Analyse abgeschlossen', 'success');
    }
    prevStatus.current = status;
  }, [status, toast]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await reload();
      refreshItems();
    } catch (e) {
      const msg = e instanceof ApiRequestError ? e.body.message : 'Unbekannter Fehler';
      setError(msg);
      toast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const goBack = () => {
    if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1);
    else navigate('/');
  };

  if (loadError && !detail) {
    return (
      <div className="max-w-2xl mx-auto px-4 pt-10">
        {loadError.missing ? (
          <EmptyState
            icon="alert"
            title="Artikel nicht gefunden"
            text="Diesen Artikel gibt es nicht oder nicht mehr."
            action={<ButtonLink to="/" variant="secondary">Zu Heute</ButtonLink>}
          />
        ) : (
          <EmptyState
            icon="alert"
            title="Der Artikel lädt gerade nicht"
            text={loadError.message}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  icon="refresh"
                  onClick={() => {
                    setLoadError(null);
                    setError(null);
                    void reload();
                  }}
                >
                  Erneut versuchen
                </Button>
                <ButtonLink to="/" variant="secondary">Zu Heute</ButtonLink>
              </div>
            }
          />
        )}
      </div>
    );
  }
  if (!detail || !id) return <DetailPageSkeleton />;

  const { item } = detail;
  const reservation = reservationOf(item);
  const briefing = buildPhotoBriefing(
    detail.attributes,
    detail.photos.map((photo) => photo.shot),
  );
  const logistics = toLogisticsProfile(item);
  const categoryValue =
    detail.attributes.find((attribute) => attribute.attributeKey === 'category')?.attributeValue ?? null;
  const projections = detail.listings.flatMap((listing) => listing.projections);
  // Gespeicherte Kanal-Karten (eigener Text je Portal) — dann ist das Angebotspaket gleich offen.
  const hasChannelCards = projections.some((p) => p.descriptionText);
  const logisticsKey = [
    item.logisticsCaptured,
    item.weightGrams,
    item.lengthCm,
    item.widthCm,
    item.heightCm,
    item.logisticsBulky,
    item.pickupOnly,
    item.shippingPossible,
    item.postalCode,
  ].join('|');
  const openHandover = () => {
    const section = handoverRef.current;
    if (!section) return;
    section.open = true;
    section.scrollIntoView({ block: 'start' });
    section.querySelector('summary')?.focus({ preventScroll: true });
  };
  const onPackageChanged = () => {
    void reload();
    refreshItems();
  };

  const copyItem = async () => {
    setBusy(true);
    try {
      const created = await itemsApi.copy(id);
      refreshItems();
      toast('Neuer Artikel angelegt. Jetzt Fotos vom neuen Stück aufnehmen.', 'success');
      navigate(`/items/${created.id}`);
    } catch (e) {
      toast(e instanceof ApiRequestError ? e.body.message : 'Das hat nicht geklappt.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const menu: MoreMenuItem[] = [];
  if (item.status === 'READY') {
    menu.push({ label: manual ? 'Angebotspaket anzeigen' : 'Manuell inserieren', icon: manual ? 'sparkle' : 'tag', onSelect: () => setManual((m) => !m) });
  }
  if (SELLABLE.has(item.status) && item.status !== 'LISTED') {
    menu.push({ label: 'Als verkauft markieren', icon: 'euro', onSelect: () => setSheet('sold') });
  }
  if (item.title && item.status !== 'NEW' && item.status !== 'ANALYZING') {
    menu.push({ label: 'Ähnlichen Artikel anlegen', icon: 'copy', onSelect: () => void copyItem() });
  }
  if (!FINISHED.has(item.status)) {
    menu.push({ label: 'Etikett drucken', icon: 'qr', onSelect: () => navigate('/etiketten', { state: { itemIds: [id] } }) });
  }
  if (DISCARDABLE.has(item.status)) {
    menu.push({ label: 'Artikel verwerfen', icon: 'trash', danger: true, onSelect: () => setSheet('discard') });
  }

  const inReview = item.status === 'REVIEW_REQUIRED';
  // Der nächste Schritt. Am Handy steht er beim Prüfen vor den Fotos, sonst danach.
  // Ab 1024 px ist er die rechte Spalte neben Fotos und Angaben.
  const work = (
    <div className="space-y-5 empty:hidden lg:col-start-2 lg:row-start-1 lg:row-span-2 min-w-0">
      {item.status === 'REVIEW_REQUIRED' && (
        <SmartReviewPanel
          detail={detail}
          saving={busy}
          onReload={() => void reload()}
          onConfirmCondition={(condition) => run(() => itemsApi.confirmTruth(id, condition))}
          onConfirmAttribute={(key, value) => run(() => itemsApi.confirmAttribute(id, key, value))}
        />
      )}

      {(item.status === 'NEW' || item.status === 'ANALYZING') && (
        <AnalyzeStep
          itemId={id}
          analyzing={item.status === 'ANALYZING' && item.analysisStatus !== 'failed'}
          failed={item.analysisStatus === 'failed'}
          analysisError={item.analysisError}
          busy={busy}
          onAnalyze={(files, onProgress) => run(() => itemsApi.analyze(id, files, onProgress))}
          onRetry={() => run(() => itemsApi.retryAnalysis(id))}
        />
      )}

      {item.status === 'READY' && (
        <>
          {manual ? (
            <PrepareListingStep
              itemId={id}
              purchasePriceEur={item.purchasePriceEur}
              logistics={logistics}
              currentTitle={item.title}
              busy={busy}
              onUpdateTitle={(title) => run(() => itemsApi.updateTitle(id, title))}
              onPrepare={(price, description) => run(() => itemsApi.prepareListing(id, price, description))}
            />
          ) : (
            <>
              <Angebotspaket
                itemId={id}
                onListed={onPackageChanged}
                onChanged={onPackageChanged}
                projections={projections}
                handover={{ captured: item.logisticsCaptured, key: logisticsKey, onEdit: openHandover }}
              />
              <DispositionPanel itemId={id} logistics={logistics} itemCategory={categoryValue} />
            </>
          )}
          <details ref={handoverRef} className="scroll-mt-4 rounded-card border border-line bg-surface shadow-card">
            <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3 outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-card [&::-webkit-details-marker]:hidden">
              <span className="text-body font-semibold text-ink">Versand und Vorlage</span>
              <span className="text-label font-normal text-ink-faint">{handoverSummary(item)}</span>
            </summary>
            <div className="px-4 pb-4 space-y-4">
              <TemplateApplyCard item={item} busy={busy} onApplied={() => { void reload(); refreshItems(); }} />
              <LogisticsProfileForm
                key={logisticsKey}
                item={item}
                busy={busy}
                onSave={(draft) => run(() => itemsApi.updateLogistics(id, draft))}
              />
            </div>
          </details>
          <PhotoQualityPanel itemId={id} photoCount={detail.photos.length} briefing={briefing} />
          <NegotiationEntry itemId={id} />
        </>
      )}

      {item.status === 'LISTED' && (
        <div className="space-y-5">
          <NegotiationEntry itemId={id} />
          <MarkdownPanel key={item.reservedUntil} itemId={id} onChanged={() => void reload()} />
          {followUp && <FollowUpPanel itemId={id} followUp={followUp} busy={busy} onRecord={run} />}
          <section aria-label="Online auf">
            <SectionLabel>Online auf</SectionLabel>
            <ListingsManager
              listings={detail.listings}
              busy={busy}
              run={run}
              reportSold={false}
              purchasePriceEur={item.purchasePriceEur}
              emptyLabel="Noch kein Listing vorhanden."
            />
          </section>
          {detail.listings[0]?.descriptionText && !hasChannelCards && <CopyDescriptionButton text={detail.listings[0].descriptionText} />}
          {showTexts || hasChannelCards ? (
            <section aria-label={hasChannelCards ? 'Texte je Portal' : 'Texte für weitere Portale'}>
              <SectionLabel>{hasChannelCards ? 'Texte je Portal' : 'Texte für weitere Portale'}</SectionLabel>
              <Angebotspaket itemId={id} onChanged={onPackageChanged} projections={projections} />
            </section>
          ) : (
            <Button variant="ghost" block icon="sparkle" onClick={() => setShowTexts(true)}>
              Texte für weitere Portale erzeugen
            </Button>
          )}
          <DetectedSalesSection itemId={id} onChanged={() => void reload()} />
          <ActionBar>
            <Button size="lg" icon="euro" onClick={() => setSheet('sold')}>
              Verkauft
            </Button>
          </ActionBar>
        </div>
      )}

      {item.status === 'SALE_CONFLICT' && (
        <>
          <NegotiationEntry itemId={id} />
          <ConflictResolutionPanel itemId={id} busy={busy} run={run} onReload={() => void reload()} />
        </>
      )}

      {item.status === 'BUNDLED' && (
        <EmptyState
          icon="package"
          title="Teil eines Bundles"
          text="Der Artikel ist gesperrt, bis das Bundle verkauft oder aufgelöst wird."
          action={<ButtonLink to="/bundles" variant="secondary">Bundles verwalten</ButtonLink>}
        />
      )}

      {reviewMode && (item.status === 'READY' || item.analysisStatus === 'failed') && (
        <ActionBar>
          {nextReviewItemId ? (
            <Button size="lg" onClick={() => navigate(`/items/${nextReviewItemId}?review=1`)}>
              Weiter zum nächsten
            </Button>
          ) : (
            <Button size="lg" variant="secondary" onClick={() => navigate('/')}>
              Zurück zu Heute
            </Button>
          )}
        </ActionBar>
      )}

      {FINISHED.has(item.status) && (
        <FinishedScreen
          detail={detail}
          busy={busy}
          run={run}
          onRecordSale={(draft) => run(() => itemsApi.recordSaleCloseout(id, draft))}
          onChanged={() => void reload()}
        />
      )}
    </div>
  );

  return (
    <div className="max-w-2xl lg:max-w-6xl mx-auto px-4 pt-3 pb-6 space-y-5">
      <div className="flex items-center justify-between -ml-2">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-1 h-11 pl-1 pr-3 rounded-full text-body text-ink-muted hover:bg-surface-hover hover:text-ink"
        >
          <Icon name="chevronLeft" size={20} />
          Zurück
        </button>
        <MoreMenu items={menu} />
      </div>

      <header className="space-y-2">
        <h1 className="text-display text-ink break-words">{item.title ?? 'Unbenannter Artikel'}</h1>
        <div className="flex items-center gap-2 flex-wrap">
          <PhaseBadge status={item.status} />
          {item.condition && <span className="text-label font-normal text-ink-muted">{item.condition}</span>}
          {detail.listings[0] && <span className="text-label tabular-nums text-ink">{formatEuro(detail.listings[0].sellingPrice)}</span>}
        </div>
        {reservation && <p className="text-body font-semibold text-accent">{reservationLabel(reservation)}</p>}
        {nextStepHint(item.status) && (
          <p className="text-body text-ink-muted">{nextStepHint(item.status)}</p>
        )}
      </header>

      <PhaseStepper status={item.status} />

      {error && <Notice tone="danger">{error}</Notice>}

      <div className="space-y-5 lg:space-y-0 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr] lg:gap-x-6 lg:gap-y-5 lg:items-start">
        {inReview && work}
        {(detail.photos.length > 0 || briefing.category) && !FINISHED.has(item.status) && (
          <div className="space-y-3 lg:col-start-1 min-w-0">
            <PhotoGallery
              photos={detail.photos}
              requiredShots={briefing.requiredShots}
              missingShots={briefing.missingShots}
              busy={busy}
              onShotChange={(photoId, shot) => run(() => itemsApi.assignPhotoShot(id, photoId, shot))}
              onAdd={(file, shot) => run(() => itemsApi.addPhoto(id, file, shot))}
              onPrefer={(photoId, preferEnhanced) => run(() => itemsApi.setPhotoVersion(id, photoId, preferEnhanced))}
              onMakeCover={(photoId) => run(() => itemsApi.makeCoverPhoto(id, photoId))}
              onReorder={(photoIds) => run(() => itemsApi.reorderPhotos(id, photoIds))}
              onDelete={(photoId) =>
                run(async () => {
                  await itemsApi.deletePhoto(id, photoId);
                  toast('Foto gelöscht.', 'success');
                })
              }
            />
            {DISCARDABLE.has(item.status) && item.status !== 'READY' && (
              <PhotoQualityPanel itemId={id} photoCount={detail.photos.length} briefing={briefing} />
            )}
          </div>
        )}

        {!inReview && work}
        <div className="space-y-5 lg:col-start-1 min-w-0">
          <BuyerMessages detail={detail} />

          {RESERVABLE.has(item.status) && (
            <details className="rounded-card border border-line bg-surface shadow-card">
              <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3 outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-card [&::-webkit-details-marker]:hidden">
                <span className="text-body font-semibold text-ink">Reservierung</span>
            <span className="min-w-0 truncate text-label font-normal text-ink-faint">{reservation?.reservedFor ?? 'keine'}</span>
              </summary>
              <div className="px-4 pb-4">
                <ReservationForm
                  key={`${item.reservedFor}|${item.reservedUntil}`}
                  item={item}
                  busy={busy}
              onReserve={(reservedFor, reservedUntil) => run(() => itemsApi.reserve(id, reservedFor, reservedUntil))}
                  onRelease={() => run(() => itemsApi.release(id))}
                />
              </div>
            </details>
          )}

          <details className="rounded-card border border-line bg-surface shadow-card">
            <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3 outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-card [&::-webkit-details-marker]:hidden">
              <span className="text-body font-semibold text-ink">Lagerort</span>
          <span className="min-w-0 truncate text-label font-normal text-ink-faint">{item.storageLocation ?? 'optional'}</span>
            </summary>
            <div className="px-4 pb-4">
              <StorageLocationForm
                key={item.storageLocation ?? ''}
                value={item.storageLocation}
                busy={busy}
                onSave={(location) => run(() => itemsApi.updateStorageLocation(id, location))}
              />
            </div>
          </details>

          <details className="rounded-card border border-line bg-surface shadow-card">
            <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3 outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-card [&::-webkit-details-marker]:hidden">
              <span className="text-body font-semibold text-ink">Notiz</span>
          <span className="min-w-0 truncate text-label font-normal text-ink-faint">{item.privateNote ?? 'optional'}</span>
            </summary>
            <div className="px-4 pb-4">
              <PrivateNoteForm
                key={item.privateNote ?? ''}
                value={item.privateNote}
                busy={busy}
                onSave={(note) => run(() => itemsApi.updatePrivateNote(id, note))}
              />
            </div>
          </details>

          <details className="rounded-card border border-line bg-surface shadow-card">
            <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3 outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-card [&::-webkit-details-marker]:hidden">
              <span className="text-body font-semibold text-ink">Einkauf</span>
              <span className="text-label font-normal text-ink-faint">
                {item.purchasePriceEur != null ? formatEuro(item.purchasePriceEur) : 'optional'}
              </span>
            </summary>
            <div className="px-4 pb-4 space-y-4">
              <PurchasePanel
                key={[
                  item.purchasePriceEur,
                  item.purchasePortal,
                  item.purchaseDate,
                  item.purchaseCondition,
                  item.purchaseUrl,
                ].join('|')}
                item={item}
                busy={busy}
                onSave={(draft) =>
                  run(async () => {
                    await itemsApi.updatePurchase(id, draft);
                    toast('Einkauf gespeichert.', 'success');
                  })
                }
              />
              <ReceiptList key={id} owner={{ itemId: id }} />
            </div>
          </details>
        </div>
      </div>

      <Sheet open={sheet === 'discard'} onClose={() => setSheet(null)} title="Artikel verwerfen?">
        <p className="text-body text-ink-muted mb-4">
          Der Artikel verschwindet aus deinen Aufgaben. Du findest ihn im Bestand unter Archiv und kannst ihn dort zurückholen.
        </p>
        <div className="flex gap-2 [&>*]:flex-1">
          <Button variant="secondary" onClick={() => setSheet(null)}>
            Abbrechen
          </Button>
          <Button variant="danger" loading={busy} onClick={() => void run(() => itemsApi.discard(id)).then(() => setSheet(null))}>
            Verwerfen
          </Button>
        </div>
      </Sheet>

      <SoldSheet
        open={sheet === 'sold'}
        onClose={() => setSheet(null)}
        detail={detail}
        busy={busy}
        onConfirm={(fn) => void run(fn).then(() => setSheet(null))}
      />
    </div>
  );
}
