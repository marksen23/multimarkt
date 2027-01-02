import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type {
  ListingCopyFacts,
  MarketplaceRecommendation,
  ProjectionLifecycleState,
} from '../../api/types';
import { ebayOfferSyncLine } from '../../lib/ebay-offer-sync';
import { ListingPreview } from '../ListingPreview';
import { Button, Card, Field, Icon, Notice, PhaseBadge, inputClass } from '../../ui';
import { CopyButton, QualityBadge, SeverityDot, SkeletonLine } from './bits';
import { DESCRIPTION_MAX, parsePrice, type PortalDraft, type PortalTextConfig } from './model';
import { useCopy } from './useCopy';

export interface ChannelCardControls {
  status: ProjectionLifecycleState | null;
  editable: boolean;
  busy: boolean;
  disabled: boolean;
  /** Bereiter Artikel ohne Listing: der erste Schritt legt das Listing an. */
  createsListing: boolean;
  canEndViaApi: boolean;
  externalStatus: string | null;
  lastSyncedAt: string | null;
  priceAdjusted: boolean;
  onMarkCopied: () => void;
  onConfirmOnline: () => void;
  onConfirmPublished: () => void;
  onConfirmCancellation: (manual?: boolean) => void;
}

export function PortalCard({
  open,
  onToggle,
  rec,
  cfg,
  draft,
  price,
  channel,
  facts,
  photoUrl,
  ebaySell,
  listingUrl,
  zipBusy,
  onDownloadPhotos,
  shareBusy,
  shareReady,
  onSharePhotos,
  onPublishEbay,
  onRetry,
  onTitleChange,
  onDescriptionChange,
  onPriceChange,
}: {
  /** Es ist immer höchstens eine Karte offen, sonst wird die Seite sehr lang. */
  open: boolean;
  onToggle: () => void;
  rec: MarketplaceRecommendation;
  cfg: PortalTextConfig;
  draft: PortalDraft;
  price: string;
  channel: ChannelCardControls | null;
  facts: ListingCopyFacts | null;
  photoUrl: string | null;
  ebaySell: { ready: boolean; missing: string[] } | null;
  listingUrl: string | null;
  zipBusy: boolean;
  onDownloadPhotos: () => void;
  shareBusy: boolean;
  /** Fotos sind geladen, der Browser wartet auf einen zweiten Tipp. */
  shareReady: boolean;
  /** `null`: Dieses Gerät hat kein Teilen-Menü für Fotos. */
  onSharePhotos: (() => void) | null;
  onPublishEbay: () => void;
  onRetry: () => void;
  onTitleChange: (v: string) => void;
  onDescriptionChange: (v: string) => void;
  onPriceChange: (v: string) => void;
}) {
  const titleCopy = useCopy();
  const descCopy = useCopy();
  const allCopy = useCopy();
  const categoryCopy = useCopy();
  const [showQuality, setShowQuality] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const loading = draft.loadState === 'loading';
  const locked = channel !== null && !channel.editable;
  const quality = draft.quality;
  const hasQualityIssues = (quality?.issues.length ?? 0) > 0 || (quality?.attributeCoverage.some((a) => !a.mentioned) ?? false);

  const syncLine =
    rec.marketplace === 'EBAY'
      ? ebayOfferSyncLine({
          marketplaceId: 'EBAY',
          externalStatus: channel?.externalStatus,
          lastSyncedAt: channel?.lastSyncedAt,
          priceAdjusted: channel?.priceAdjusted,
        })
      : null;

  const copyAll = () => {
    const parts = [draft.title];
    if (parsePrice(price) !== null) parts.push(`Preis: ${price} €`);
    parts.push('', draft.description);
    void allCopy.copy(parts.join('\n').trim());
  };

  return (
    <Card className="overflow-hidden">
      <div className={`flex items-center justify-between gap-2 pr-4 ${open ? 'border-b border-line' : ''}`}>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex flex-1 items-center gap-2 min-w-0 min-h-12 pl-4 py-2 text-left rounded-card outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        >
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} className="shrink-0 text-ink-faint" />
          <span className="text-body font-semibold text-ink truncate">{rec.label}</span>
          {!loading && quality && <QualityBadge score={quality.score} />}
          {channel?.status && <PhaseBadge status={channel.status} />}
        </button>
        <a
          href={rec.listingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 min-h-11 text-label text-ink-muted hover:text-accent shrink-0"
        >
          Portal öffnen <Icon name="external" size={13} />
        </a>
      </div>

      {!open ? null : draft.loadState === 'error' ? (
        <div className="p-4">
          <Notice tone="danger">
            Text konnte nicht erzeugt werden.{' '}
            <button type="button" onClick={onRetry} className="underline font-semibold">
              Erneut versuchen
            </button>
          </Notice>
        </div>
      ) : (
        <div className="p-4 space-y-4">
          {syncLine && <p className="text-label font-normal text-ink-muted">{syncLine}</p>}
          {channel?.status === 'CANCEL_PENDING' && (
            <Notice tone="warning">
              Auf einem anderen Portal verkauft.{' '}
              {channel.canEndViaApi
                ? 'eBay kann diese Anzeige jetzt beenden.'
                : `Beende die Anzeige auf ${rec.label} selbst und bestätige das danach hier.`}
            </Notice>
          )}

          {!loading && (
            <Button block variant="secondary" icon={allCopy.state === 'copied' ? 'check' : 'copy'} onClick={copyAll}>
              {allCopy.state === 'copied' ? 'Titel, Preis und Text kopiert' : allCopy.state === 'error' ? 'Kopieren fehlgeschlagen' : 'Alles kopieren'}
            </Button>
          )}

          <Field
            label="Titel"
            count={loading ? undefined : { value: draft.title.length, max: cfg.titleMax }}
            action={<CopyButton state={titleCopy.state} onClick={() => void titleCopy.copy(draft.title)} />}
          >
            {loading ? (
              <SkeletonLine className="h-11 rounded-control" />
            ) : (
              <input type="text" value={draft.title} readOnly={locked} onChange={(e) => onTitleChange(e.target.value)} className={inputClass} />
            )}
          </Field>

          <Field
            label="Beschreibung"
            count={loading ? undefined : { value: draft.description.length, max: DESCRIPTION_MAX }}
            action={<CopyButton state={descCopy.state} onClick={() => void descCopy.copy(draft.description)} />}
          >
            {loading ? (
              <SkeletonLine className="h-28 rounded-control" />
            ) : (
              <textarea
                rows={6}
                value={draft.description}
                readOnly={locked}
                onChange={(e) => onDescriptionChange(e.target.value)}
                className={`${inputClass} resize-y`}
              />
            )}
          </Field>

          {channel && !loading && (
            <Field label="Preis auf diesem Portal (€)" hint={locked ? 'Die Anzeige steht schon, Texte und Preis sind gesperrt.' : undefined}>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                value={price}
                readOnly={locked}
                onChange={(e) => onPriceChange(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </Field>
          )}

          {rec.marketplace === 'KLEINANZEIGEN' && facts && !loading && (
            <Field
              label="Kategorie bei Kleinanzeigen"
              hint={facts.kleinanzeigenCategory.note}
              action={
                <CopyButton
                  state={categoryCopy.state}
                  onClick={() => void categoryCopy.copy(facts.kleinanzeigenCategory.path)}
                />
              }
            >
              <input readOnly value={facts.kleinanzeigenCategory.path} className={inputClass} />
            </Field>
          )}

          {/* Über die eBay-Schnittstelle gehen die Fotos von selbst mit. */}
          {onSharePhotos && !loading && !(rec.marketplace === 'EBAY' && ebaySell?.ready) && (
            <Button block variant="secondary" icon="share" loading={shareBusy} onClick={onSharePhotos}>
              {shareReady ? 'Fotos geladen, jetzt teilen' : 'Fotos teilen'}
            </Button>
          )}

          {rec.marketplace === 'KLEINANZEIGEN' && !loading && (
            <Button block variant="secondary" icon="download" loading={zipBusy} onClick={onDownloadPhotos}>
              Fotos als ZIP
            </Button>
          )}

          {rec.marketplace === 'EBAY' && !loading && facts?.ebayCondition && (
            <p className="text-label font-normal text-ink-muted">
              eBay-Zustand: {facts.ebayCondition.label}, Condition-ID {facts.ebayCondition.conditionId} ({facts.ebayCondition.code}). Die Kategorie wählt eBay aus dem Titel.
            </p>
          )}

          {rec.marketplace === 'EBAY' && !loading && ebaySell && !ebaySell.ready && (channel?.status == null || channel.status === 'DRAFT' || channel.status === 'READY') && (
            <Notice tone="warning">
              <p className="font-semibold">Auf eBay.de einstellen geht noch nicht.</p>
              <ul className="mt-2 space-y-1 font-normal">
                {ebaySell.missing.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="mt-2 font-normal">Bis dahin kannst du Titel, Preis und Text kopieren und die Anzeige selbst anlegen.</p>
              <Link to="/einrichtung" className="mt-2 inline-block underline font-semibold">
                In der Einrichtung verbinden
              </Link>
            </Notice>
          )}

          {listingUrl && (
            <a href={listingUrl} target="_blank" rel="noopener noreferrer" className="tw-tap inline-flex items-center gap-1 text-label text-accent">
              Anzeige auf eBay öffnen <Icon name="external" size={13} />
            </a>
          )}

          {!loading && hasQualityIssues && quality && (
            <div>
              <button type="button" onClick={() => setShowQuality((v) => !v)} className="flex items-center min-h-11 text-label text-ink-muted hover:text-accent" aria-expanded={showQuality}>
                {showQuality ? 'Hinweise ausblenden' : 'Hinweise zur Beschreibung anzeigen'}
              </button>
              {showQuality && (
                <div className="mt-2 space-y-2">
                  {quality.issues.map((issue, i) => (
                    <p key={i} className="flex gap-2 text-label font-normal text-ink-muted">
                      <SeverityDot severity={issue.severity} />
                      {issue.message}
                    </p>
                  ))}
                  {quality.attributeCoverage.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {quality.attributeCoverage.map((a) => (
                        <span
                          key={a.key}
                          className={`text-label font-normal rounded-full px-2 py-0.5 ${a.mentioned ? 'bg-accent-soft text-accent' : 'bg-danger-soft text-danger'}`}
                        >
                          {a.key}: {a.value}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!loading && showPreview && (
            <ListingPreview
              portal={rec.label}
              title={draft.title}
              price={price}
              category={
                rec.marketplace === 'KLEINANZEIGEN'
                  ? facts?.kleinanzeigenCategory.path ?? null
                  : rec.marketplace === 'EBAY'
                    ? facts?.ebayCondition
                      ? `Zustand ${facts.ebayCondition.label} (${facts.ebayCondition.conditionId})`
                      : null
                    : facts?.category ?? null
              }
              condition={rec.marketplace === 'EBAY' ? null : facts?.condition ?? null}
              description={draft.description}
              photoUrl={photoUrl}
            />
          )}
          {!loading && (
            <button type="button" onClick={() => setShowPreview((open) => !open)} className="flex items-center min-h-11 text-label text-ink-muted hover:text-accent">
              {showPreview ? 'Vorschau ausblenden' : 'Vorschau anzeigen'}
            </button>
          )}

          {!loading && channel && (
            <ChannelSteps
              channel={channel}
              marketplace={rec.marketplace}
              ebayReady={ebaySell?.ready ?? false}
              onPublishEbay={onPublishEbay}
            />
          )}
        </div>
      )}
    </Card>
  );
}

/** Kopiert → Online bestätigt. eBay kann stattdessen über die Sell-API online gehen. */
function ChannelSteps({
  channel,
  marketplace,
  ebayReady,
  onPublishEbay,
}: {
  channel: ChannelCardControls;
  marketplace: string;
  ebayReady: boolean;
  onPublishEbay: () => void;
}) {
  const { status } = channel;
  const copied = status !== null && status !== 'DRAFT' && status !== 'READY' && status !== 'PUBLISHING';
  const online = status === 'ONLINE' || status === 'SOLD';
  if (status === 'CANCELLED') return null;

  let action: ReactNode = null;
  if ((status === null || status === 'DRAFT' || status === 'READY') && marketplace === 'EBAY' && ebayReady) {
    action = (
      <div className="space-y-2">
        <Button variant="soft" block icon="external" loading={channel.busy} disabled={channel.disabled} onClick={onPublishEbay}>
          Auf eBay.de veröffentlichen
        </Button>
        {(status === null || status === 'DRAFT') && (
          <Button block variant="ghost" loading={channel.busy} disabled={channel.disabled} onClick={channel.onMarkCopied}>
            Stattdessen nur als kopiert markieren
          </Button>
        )}
      </div>
    );
  } else if (status === null || status === 'DRAFT') {
    action = (
      <Button variant="soft" block icon="check" loading={channel.busy} disabled={channel.disabled} onClick={channel.onMarkCopied}>
        Als kopiert markieren
      </Button>
    );
  } else if (status === 'COPIED') {
    action = (
      <Button variant="soft" block icon="check" loading={channel.busy} disabled={channel.disabled} onClick={channel.onConfirmOnline}>
        Online bestätigen
      </Button>
    );
  } else if (status === 'PUBLISHING') {
    action = (
      <Button variant="soft" block icon="check" loading={channel.busy} disabled={channel.disabled} onClick={channel.onConfirmPublished}>
        Ich habe es eingestellt
      </Button>
    );
  } else if (status === 'CANCEL_PENDING') {
    action = (
      <div className="space-y-2">
        {channel.canEndViaApi && (
          <Button block variant="secondary" loading={channel.busy} disabled={channel.disabled} onClick={() => channel.onConfirmCancellation(false)}>
            Auf eBay beenden
          </Button>
        )}
        <Button
          block
          variant={channel.canEndViaApi ? 'ghost' : 'secondary'}
          loading={channel.busy}
          disabled={channel.disabled}
          onClick={() => channel.onConfirmCancellation(true)}
        >
          {channel.canEndViaApi ? 'Ich habe sie selbst beendet' : 'Zurückziehen bestätigen'}
        </Button>
      </div>
    );
  }

  return (
    <div className="pt-4 border-t border-line space-y-3">
      {status !== 'CANCEL_PENDING' && (
        <ol className="flex items-center gap-2" aria-label="Schritte">
          <StepDot index={1} label="Kopiert" done={copied} active={!copied} />
          <span className={`h-px flex-1 ${copied ? 'bg-accent' : 'bg-line'}`} aria-hidden="true" />
          <StepDot index={2} label="Online bestätigt" done={online} active={copied && !online} />
        </ol>
      )}
      {action}
      {action && (status === null || status === 'DRAFT') && channel.createsListing && (
        <p className="text-label font-normal text-ink-faint">Speichert die Texte für Kleinanzeigen, Vinted und eBay und legt das Listing an.</p>
      )}
    </div>
  );
}

function StepDot({ index, label, done, active }: { index: number; label: string; done: boolean; active: boolean }) {
  return (
    <li className="flex items-center gap-1.5 shrink-0" aria-current={active ? 'step' : undefined}>
      <span
        className={`w-6 h-6 rounded-full flex items-center justify-center text-micro tabular-nums ${
          done ? 'bg-accent text-accent-ink' : active ? 'border border-accent text-accent' : 'border border-line text-ink-faint'
        }`}
      >
        {done ? <Icon name="check" size={13} strokeWidth={3} /> : index}
      </span>
      <span className={`text-label ${done ? 'text-accent' : active ? 'text-ink' : 'text-ink-faint'}`}>{label}</span>
    </li>
  );
}
