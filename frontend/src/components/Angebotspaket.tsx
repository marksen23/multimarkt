import { useState } from 'react';
import type { MarketplaceProjectionSummary, SalesGoal } from '../api/types';
import { ActionBar, Button, Card, Notice, SectionLabel, inputClass } from '../ui';
import { CopyButton, PriceTierLabel, SkeletonLine } from './angebotspaket/bits';
import { ListedSheet } from './angebotspaket/ListedSheet';
import { MarketplaceRankRow } from './angebotspaket/MarketplaceRankRow';
import { GOALS, TEXT_CONFIGS } from './angebotspaket/model';
import { PortalCard } from './angebotspaket/PortalCard';
import { useAngebotspaket } from './angebotspaket/useAngebotspaket';

/**
 * Schritt „Inserieren“: Preis, fertige Texte je Portal (eine Karte offen), Portal-Empfehlung.
 * Mit `onListed` (Status READY) gibt es die Primäraktion „Inseriert“, die
 * das Listing anlegt; ohne (Status LISTED) dient es nur zum erneuten Kopieren.
 *
 * Kleinanzeigen, Vinted und eBay sind Kanal-Karten: Titel, Text und Preis
 * werden gespeichert und beim nächsten Öffnen wieder geladen statt neu
 * erzeugt. Je Karte gibt es die Schritte „Kopiert“ und „Online bestätigt“.
 * Die erste gespeicherte Karte legt bei einem bereiten Artikel das Listing an.
 * `projections` hält Status-Änderungen aus „Online auf“ synchron, `onChanged`
 * meldet eigene Änderungen an die Seite. `handover` warnt, solange Versand
 * oder Abholung offen ist oder sich nach dem Erzeugen der Texte geändert hat.
 */
export function Angebotspaket({
  itemId,
  onListed,
  onChanged,
  projections,
  handover,
}: {
  itemId: string;
  onListed?: () => void;
  onChanged?: () => void;
  projections?: MarketplaceProjectionSummary[];
  handover?: { captured: boolean; key: string; onEdit: () => void };
}) {
  const {
    salesGoal,
    setSalesGoal,
    loadingRecs,
    generate,
    priceCopy,
    price,
    setPrice,
    worstAlignment,
    error,
    detectedCategory,
    pickupOnlyNote,
    recommendations,
    drafts,
    cards,
    loadPortalText,
    textMarkets,
    hasListing,
    unsavedCards,
    cardBusy,
    cardsLoading,
    saveCards,
    cardEditable,
    cardPrice,
    markCopied,
    confirmOnline,
    confirmPublished,
    confirmCancellation,
    facts,
    photoUrl,
    ebaySell,
    zipBusy,
    downloadPhotos,
    canShare,
    shareBusy,
    shareReady,
    sharePhotosOfItem,
    publishEbay,
    updateDraft,
    sheetOpen,
    closeSheet,
    fix,
    fixValues,
    setFixValues,
    listingBusy,
    completeMissingFacts,
    portalGroup,
    portal,
    setPortal,
    listingPrice,
    setListingPrice,
    createListing,
    setSheetOpen,
    isCardMarket,
    ebayItemUrl,
  } = useAngebotspaket({ itemId, onListed, onChanged, projections });

  // `undefined`: noch nichts gewählt, dann ist die erste Karte offen. `null`: alle zu.
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const openMarket = picked === undefined ? textMarkets[0]?.marketplace : picked;

  const [textsFor, setTextsFor] = useState(handover?.key);
  const regenerate = (goal: SalesGoal, initial: boolean) => {
    setTextsFor(handover?.key);
    return generate(goal, initial);
  };

  return (
    <div className="space-y-5">
      {error && (
        <Notice tone="danger">
          {error}{' '}
          <button type="button" onClick={() => void generate(salesGoal, true)} className="underline font-semibold">
            Erneut versuchen
          </button>
        </Notice>
      )}

      <section>
        <SectionLabel>Startpreis</SectionLabel>
        <Card className="p-4 space-y-2">
          {loadingRecs && !price ? (
            <SkeletonLine className="h-11 rounded-control" />
          ) : (
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className={`${inputClass} pr-8 text-title tabular-nums`}
                  aria-label="Startpreis in Euro"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint">€</span>
              </div>
              <CopyButton state={priceCopy.state} onClick={() => void priceCopy.copy(price)} />
            </div>
          )}
          {worstAlignment && (
            <p className="text-label font-normal text-ink-faint">
              Preis-Einordnung: <PriceTierLabel tier={worstAlignment.priceTier} />
            </p>
          )}
          {worstAlignment && worstAlignment.alignmentScore < 75 && worstAlignment.issues.length > 0 && (
            <Notice tone="warning">
              {worstAlignment.issues.map((issue, i) => (
                <p key={i}>{issue.message}</p>
              ))}
              {worstAlignment.missingValueSignals.length > 0 && (
                <p className="mt-1">Hilfreich wären: {worstAlignment.missingValueSignals.join(', ')}</p>
              )}
            </Notice>
          )}
        </Card>
      </section>

      {textMarkets.length > 0 && (
        <section className="space-y-3">
          <SectionLabel
            action={
              hasListing && unsavedCards ? (
                <Button
                  variant="ghost"
                  size="sm"
                  icon="check"
                  loading={cardBusy === 'SAVE'}
                  disabled={cardBusy !== null || cardsLoading}
                  onClick={() => void saveCards()}
                >
                  Änderungen speichern
                </Button>
              ) : undefined
            }
          >
            Texte zum Kopieren
          </SectionLabel>
          {handover && !handover.captured && (
            <Notice tone="warning">
              Abholung oder Versand ist noch offen und steht auch im Text.
              <button type="button" onClick={handover.onEdit} className="flex min-h-11 items-center font-semibold underline">
                Jetzt festlegen
              </button>
            </Notice>
          )}
          {handover && handover.captured && handover.key !== textsFor && (
            <Notice tone="warning">
              Versand oder Abholung wurde geändert. Die Texte sind noch von vorher.
              <button
                type="button"
                disabled={loadingRecs || cardsLoading}
                onClick={() => void regenerate(salesGoal, false)}
                className="flex min-h-11 items-center font-semibold underline disabled:opacity-50"
              >
                Texte neu erzeugen
              </button>
            </Notice>
          )}
          {textMarkets.map((rec) => {
            const draft = drafts[rec.marketplace]!;
            const cfg = TEXT_CONFIGS[rec.marketplace]!;
            const market = rec.marketplace;
            const channel = isCardMarket(market)
              ? {
                  status: cards[market]?.status ?? null,
                  editable: cardEditable(market),
                  busy: cardBusy === market,
                  disabled: cardBusy !== null || cardsLoading,
                  createsListing: !hasListing,
                  canEndViaApi: cards[market]?.canEndViaApi ?? false,
                  externalStatus: cards[market]?.externalStatus ?? null,
                  lastSyncedAt: cards[market]?.lastSyncedAt ?? null,
                  priceAdjusted: cards[market]?.priceAdjusted === true,
                  onMarkCopied: () => void markCopied(market),
                  onConfirmOnline: () => void confirmOnline(market),
                  onConfirmPublished: () => void confirmPublished(market),
                  onConfirmCancellation: (manual?: boolean) => void confirmCancellation(market, manual),
                }
              : null;
            return (
              <PortalCard
                key={market}
                open={openMarket === market}
                onToggle={() => setPicked(openMarket === market ? null : market)}
                rec={rec}
                cfg={cfg}
                draft={draft}
                price={channel ? cardPrice(draft) : price}
                channel={channel}
                facts={facts}
                photoUrl={photoUrl}
                ebaySell={market === 'EBAY' ? ebaySell : null}
                listingUrl={market === 'EBAY' ? ebayItemUrl(cards[market]?.externalPlatformId) : null}
                zipBusy={zipBusy}
                onDownloadPhotos={() => void downloadPhotos()}
                shareBusy={shareBusy}
                shareReady={shareReady}
                onSharePhotos={canShare ? () => void sharePhotosOfItem() : null}
                onPublishEbay={() => {
                  if (isCardMarket(market)) publishEbay(market);
                }}
                onRetry={() => void loadPortalText(market, salesGoal)}
                onTitleChange={(v) => updateDraft(market, 'title', v)}
                onDescriptionChange={(v) => updateDraft(market, 'description', v)}
                onPriceChange={(v) => updateDraft(market, 'price', v)}
              />
            );
          })}
        </section>
      )}

      <section>
        <SectionLabel action={detectedCategory && !loadingRecs ? <span className="text-label font-normal text-ink-faint">{detectedCategory.split(' > ')[0]}</span> : undefined}>
          Wo verkaufen?
        </SectionLabel>
        {pickupOnlyNote && !loadingRecs && (
          <p className="text-label font-normal text-ink-muted mb-2">
            Versandportale entfallen. Der Artikel ist sperrig oder nur zur Abholung.
          </p>
        )}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <select
              value={salesGoal}
              disabled={loadingRecs}
              onChange={(e) => {
                const goal = e.target.value as SalesGoal;
                setSalesGoal(goal);
                void regenerate(goal, false);
              }}
              className={`${inputClass} flex-1`}
              aria-label="Verkaufsziel"
            >
              {GOALS.map((g) => (
                <option key={g.value} value={g.value}>
                  Ziel: {g.label}
                </option>
              ))}
            </select>
            <Button variant="secondary" icon="refresh" loading={loadingRecs} onClick={() => void regenerate(salesGoal, false)} aria-label="Neu erzeugen" />
          </div>
          {loadingRecs
            ? [1, 2, 3].map((i) => <SkeletonLine key={i} className="h-16 rounded-card" />)
            : recommendations.map((rec) => (
                <MarketplaceRankRow
                  key={rec.marketplace}
                  rec={rec}
                  draftState={drafts[rec.marketplace]?.loadState}
                  cardStatus={isCardMarket(rec.marketplace) ? cards[rec.marketplace]?.status : undefined}
                  onLoadText={() => void loadPortalText(rec.marketplace, salesGoal)}
                />
              ))}
        </div>
      </section>

      {onListed && !loadingRecs && (
        <ActionBar>
          <Button
            size="lg"
            icon="check"
            onClick={() => {
              setListingPrice(price);
              setSheetOpen(true);
            }}
          >
            Inseriert
          </Button>
        </ActionBar>
      )}

      <ListedSheet
        open={sheetOpen}
        onClose={closeSheet}
        fix={fix}
        fixValues={fixValues}
        onFixValue={(key, value) => setFixValues((current) => ({ ...current, [key]: value }))}
        listingBusy={listingBusy}
        onCompleteMissingFacts={() => void completeMissingFacts()}
        portalGroup={portalGroup}
        portal={portal}
        onPortal={setPortal}
        listingPrice={listingPrice}
        onListingPrice={setListingPrice}
        onCreateListing={() => void createListing()}
      />
    </div>
  );
}
