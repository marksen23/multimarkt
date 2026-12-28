import { useCallback, useEffect, useRef, useState } from 'react';
import { itemsApi } from '../../api/items';
import { listingsApi } from '../../api/listings';
import { systemApi } from '../../api/system';
import { ApiRequestError } from '../../api/client';
import type {
  ChannelPackage,
  ListingChannel,
  MarketplaceProjectionSummary,
  MarketplaceRecommendation,
  PriceDescriptionAlignment,
  SalesGoal,
  SecondhandMarketplace,
  ListingCopyFacts,
} from '../../api/types';
import { shippingPortalsAllowed, toLogisticsProfile } from '../../logistics/profile';
import { canSharePhotos, photosFromArchive, sharePhotos } from '../../lib/share-photos';
import { useToast } from '../Toast';
import { useSegmentIndicator } from '../../ui';
import {
  CARD_MARKETS,
  EDITABLE_CARD_STATES,
  SHIPPING_PORTALS,
  TEXT_CONFIGS,
  cardStates,
  draftFromCard,
  ebayItemUrl,
  emptyDraft,
  errorMessage,
  isCardMarket,
  parsePrice,
  syncFields,
  type CardState,
  type PortalDraft,
} from './model';
import { useCopy } from './useCopy';

/**
 * Schritt „Inserieren“: Preis, Portal-Empfehlung und fertige Texte je Portal.
 * Mit `onListed` (Status READY) gibt es die Primäraktion „Inseriert“, die
 * das Listing anlegt; ohne (Status LISTED) dient es nur zum erneuten Kopieren.
 *
 * Kleinanzeigen, Vinted und eBay sind Kanal-Karten: Titel, Text und Preis
 * werden gespeichert und beim nächsten Öffnen wieder geladen statt neu
 * erzeugt. Je Karte gibt es die Schritte „Kopiert“ und „Online bestätigt“.
 * Die erste gespeicherte Karte legt bei einem bereiten Artikel das Listing an.
 * `projections` hält Status-Änderungen aus „Online auf“ synchron, `onChanged`
 * meldet eigene Änderungen an die Seite.
 */
export function useAngebotspaket({
  itemId,
  onListed,
  onChanged,
  projections,
}: {
  itemId: string;
  onListed?: () => void;
  onChanged?: () => void;
  projections?: MarketplaceProjectionSummary[];
}) {
  const toast = useToast();
  const [salesGoal, setSalesGoal] = useState<SalesGoal>('BALANCED');
  const [loadingRecs, setLoadingRecs] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const priceCopy = useCopy();
  const [recommendations, setRecommendations] = useState<MarketplaceRecommendation[]>([]);
  const [detectedCategory, setDetectedCategory] = useState('');
  const [drafts, setDrafts] = useState<Partial<Record<SecondhandMarketplace, PortalDraft>>>({});
  const draftsRef = useRef(drafts);
  const [cards, setCards] = useState<Partial<Record<ListingChannel, CardState>>>({});
  const [hasListing, setHasListing] = useState(false);
  const [cardBusy, setCardBusy] = useState<ListingChannel | 'SAVE' | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [listingPrice, setListingPrice] = useState('');
  const [listingBusy, setListingBusy] = useState(false);
  const [portal, setPortal] = useState<'KLEINANZEIGEN' | 'OTHER'>('KLEINANZEIGEN');
  const portalGroup = useSegmentIndicator<HTMLDivElement>(portal);
  const [pickupOnlyNote, setPickupOnlyNote] = useState(false);
  const [fix, setFix] = useState<{ projectionId: string; missing: string[] } | null>(null);
  const [fixValues, setFixValues] = useState<Record<string, string>>({});
  const [facts, setFacts] = useState<ListingCopyFacts | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [ebaySell, setEbaySell] = useState<{ ready: boolean; missing: string[] } | null>(null);
  const [zipBusy, setZipBusy] = useState(false);
  const [canShare] = useState(() => canSharePhotos());
  const [shareBusy, setShareBusy] = useState(false);
  /** Geladene Fotos, die noch auf den zweiten Tipp warten. */
  const [readyToShare, setReadyToShare] = useState<File[] | null>(null);

  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  useEffect(() => {
    let active = true;
    systemApi
      .integrations()
      .then((status) => {
        if (active) setEbaySell({ ready: status.ebayPublishReady, missing: status.ebayPublishMissing });
      })
      .catch(() => {
        if (active) setEbaySell(null);
      });
    return () => {
      active = false;
    };
  }, []);

  // Status-Änderungen aus „Online auf“ (z. B. Online bestätigt, Storno) übernehmen.
  useEffect(() => {
    if (!projections) return;
    setCards((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const market of CARD_MARKETS) {
        const card = prev[market];
        const projection = card && projections.find((p) => p.id === card.id);
        if (
          card &&
          projection &&
          (projection.status !== card.status ||
            (projection.externalPlatformId ?? null) !== card.externalPlatformId ||
            (projection.canEndViaApi ?? false) !== card.canEndViaApi ||
            (projection.externalStatus ?? null) !== card.externalStatus ||
            (projection.lastSyncedAt ?? null) !== card.lastSyncedAt ||
            (projection.priceAdjusted === true) !== card.priceAdjusted)
        ) {
          next[market] = {
            ...card,
            status: projection.status,
            externalPlatformId: projection.externalPlatformId,
            canEndViaApi: projection.canEndViaApi ?? false,
            ...syncFields(projection),
          };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [projections]);

  const fetchPortalText = useCallback(
    async (marketplace: SecondhandMarketplace, goal: SalesGoal): Promise<PortalDraft> => {
      const cfg = TEXT_CONFIGS[marketplace]!;
      const [titleResult, descResult] = await Promise.all([
        itemsApi.generateTitle(itemId, cfg.titleChannel),
        itemsApi.generateDescription(itemId, goal, cfg.descChannel),
      ]);
      return {
        loadState: 'loaded',
        title: titleResult.title,
        description: descResult.descriptionText,
        quality: descResult.quality,
        priceAlignment: descResult.priceAlignment,
        price: null,
        dirty: true,
      };
    },
    [itemId],
  );

  /** Erzeugt nur Titel und Text neu. Ein eigener Preis der Karte bleibt stehen, auch nach einem Fehler. */
  const loadPortalText = useCallback(
    async (marketplace: SecondhandMarketplace, goal: SalesGoal, ownPrice?: string | null) => {
      if (!TEXT_CONFIGS[marketplace]) return;
      const price = ownPrice ?? draftsRef.current[marketplace]?.price ?? null;
      setDrafts((prev) => ({ ...prev, [marketplace]: { ...emptyDraft('loading'), price } }));
      try {
        const draft = await fetchPortalText(marketplace, goal);
        setDrafts((prev) => ({ ...prev, [marketplace]: { ...draft, price } }));
      } catch {
        setDrafts((prev) => ({ ...prev, [marketplace]: { ...emptyDraft('error'), price } }));
      }
    },
    [fetchPortalText],
  );

  /**
   * `initial`: gespeicherte Kanal-Karten übernehmen. Sonst (Ziel geändert,
   * „Neu erzeugen“) werden alle Texte neu erzeugt, außer bei Karten, die
   * schon kopiert oder online sind — deren Text steht bereits im Portal.
   * Der eigene Preis einer Karte bleibt in jedem Fall erhalten.
   */
  const generate = useCallback(
    async (goal: SalesGoal, initial: boolean) => {
      setLoadingRecs(true);
      setError(null);
      try {
        const [detail, recResult, priceResult, copyFacts] = await Promise.all([
          itemsApi.get(itemId),
          itemsApi.marketplaceRecommendations(itemId, goal),
          itemsApi.priceResearch(itemId, false, goal),
          itemsApi.listingCopy(itemId),
        ]);
        setFacts(copyFacts);
        setPhotoUrl(detail.photos[0]?.url ?? null);
        // Nur nachladen, wenn es Kanal-Projektionen gibt — sonst würde der
        // Endpoint eine frische Vorschau mit drei Texten erzeugen.
        const hasCardProjections = detail.listings.some((l) =>
          l.projections.some((p) => (CARD_MARKETS as string[]).includes(p.marketplaceId)),
        );
        const pack = hasCardProjections ? await itemsApi.channelPackage(itemId) : null;

        const profile = toLogisticsProfile(detail.item);
        const hideShipping = profile.captured && !shippingPortalsAllowed(profile);
        setPickupOnlyNote(hideShipping);
        const visible = hideShipping
          ? recResult.recommendations.filter((rec) => !SHIPPING_PORTALS.has(rec.marketplace))
          : recResult.recommendations;
        setRecommendations(visible);
        setDetectedCategory(recResult.detectedCategory);
        setHasListing(detail.listings.length > 0);
        setCards(pack ? cardStates(pack) : {});

        const rec = priceResult.recommendation;
        if (rec?.startPriceRecommended) setPrice(rec.listPrice.toFixed(2));
        else if (!rec) {
          const medians = priceResult.sources.map((s) => s.median).filter((m): m is number => m !== null);
          if (medians.length) setPrice(Math.round(medians.reduce((a, b) => a + b, 0) / medians.length).toFixed(2));
        }

        const previous = draftsRef.current;
        const kept: Partial<Record<SecondhandMarketplace, PortalDraft>> = {};
        const savedPrices: Partial<Record<SecondhandMarketplace, string | null>> = {};
        for (const card of pack?.cards ?? []) {
          if (!card.id || !card.status) continue;
          savedPrices[card.marketplaceId] = draftFromCard(card).price;
          // Ältere Kleinanzeigen-Projektionen haben keinen eigenen Text.
          if (!card.title && !card.descriptionText) continue;
          if (initial) kept[card.marketplaceId] = draftFromCard(card);
          else if (card.status !== 'DRAFT') {
            const prev = previous[card.marketplaceId];
            kept[card.marketplaceId] = prev?.loadState === 'loaded' ? prev : draftFromCard(card);
          }
        }
        setDrafts(kept);
        setLoadingRecs(false);

        const toLoad = new Set<SecondhandMarketplace>(
          visible
            .filter((r) => r.marketplace in TEXT_CONFIGS)
            .slice(0, 2)
            .map((r) => r.marketplace),
        );
        if (!initial) for (const m of Object.keys(previous) as SecondhandMarketplace[]) toLoad.add(m);
        for (const m of Object.keys(kept)) toLoad.delete(m as SecondhandMarketplace);
        await Promise.all([...toLoad].map((m) => loadPortalText(m, goal, previous[m]?.price ?? savedPrices[m])));
      } catch {
        setError('Generierung fehlgeschlagen. Bitte erneut versuchen.');
        setLoadingRecs(false);
      }
    },
    [itemId, loadPortalText],
  );

  useEffect(() => {
    void generate('BALANCED', true);
  }, [generate]);

  const updateDraft = (marketplace: SecondhandMarketplace, field: 'title' | 'description' | 'price', value: string) => {
    setDrafts((prev) => {
      const existing = prev[marketplace];
      return existing ? { ...prev, [marketplace]: { ...existing, [field]: value, dirty: true } } : prev;
    });
  };

  const cardEditable = (market: ListingChannel) => {
    const status = cards[market]?.status;
    return !status || EDITABLE_CARD_STATES.has(status);
  };
  const cardPrice = (draft: PortalDraft | undefined) => draft?.price ?? price;
  const unsavedCards = CARD_MARKETS.some((m) => drafts[m]?.dirty && drafts[m]?.loadState === 'loaded' && cardEditable(m));
  const cardsLoading = CARD_MARKETS.some((m) => drafts[m]?.loadState === 'loading');

  /**
   * Speichert alle drei Kanal-Karten. Fehlt einer Karte noch der Text (nicht
   * geöffnet oder bei Abholware ausgeblendet), wird er vorher erzeugt — das
   * Backend nimmt das Paket nur vollständig an.
   */
  const savePackage = async (): Promise<ChannelPackage> => {
    const complete = { ...drafts };
    await Promise.all(
      CARD_MARKETS.filter((m) => complete[m]?.loadState !== 'loaded').map(async (m) => {
        complete[m] = { ...(await fetchPortalText(m, salesGoal)), price: drafts[m]?.price ?? null };
      }),
    );
    const payload = CARD_MARKETS.map((m) => {
      const draft = complete[m]!;
      return {
        marketplaceId: m,
        title: draft.title.trim(),
        descriptionText: draft.description.trim(),
        suggestedPrice: parsePrice(cardPrice(draft)),
      };
    });
    if (payload.some((card) => !card.title || !card.descriptionText || card.suggestedPrice === null)) {
      throw new Error('Jede Karte braucht Titel, Text und einen Preis.');
    }
    const pack = await itemsApi.saveChannelPackage(
      itemId,
      payload.map((card) => ({ ...card, suggestedPrice: card.suggestedPrice! })),
    );
    setCards(cardStates(pack));
    setHasListing(true);
    setDrafts((prev) => {
      const next = { ...prev };
      for (const card of pack.cards) {
        const base = prev[card.marketplaceId] ?? complete[card.marketplaceId]!;
        // Gesperrte Karten (online, verkauft …) ändert das Backend nicht — dort gilt der gespeicherte Text.
        const editable = !card.status || EDITABLE_CARD_STATES.has(card.status);
        next[card.marketplaceId] =
          editable || !card.title ? { ...base, price: cardPrice(complete[card.marketplaceId]), dirty: false } : { ...base, ...draftFromCard(card) };
      }
      return next;
    });
    return pack;
  };

  const runCardAction = async (key: ListingChannel | 'SAVE', fn: () => Promise<string>) => {
    setCardBusy(key);
    try {
      const message = await fn();
      toast(message, 'success');
      onChanged?.();
    } catch (e) {
      toast(errorMessage(e, 'Das hat nicht geklappt.'), 'error');
    } finally {
      setCardBusy(null);
    }
  };

  const ensureSavedCard = async (market: ListingChannel): Promise<string> => {
    let id = cards[market]?.id;
    if (!id || unsavedCards) {
      const pack = await savePackage();
      id = pack.cards.find((card) => card.marketplaceId === market)?.id ?? undefined;
    }
    if (!id) throw new Error('Kanal-Karte konnte nicht gespeichert werden.');
    return id;
  };

  const setCardStatus = (market: ListingChannel, projection: MarketplaceProjectionSummary) =>
    setCards((prev) => ({
      ...prev,
      [market]: {
        id: projection.id,
        status: projection.status,
        externalPlatformId: projection.externalPlatformId,
        canEndViaApi: projection.canEndViaApi ?? prev[market]?.canEndViaApi ?? false,
        ...syncFields(projection),
      },
    }));

  const publishEbay = (market: ListingChannel) =>
    runCardAction(market, async () => {
      const id = await ensureSavedCard(market);
      const projection = await listingsApi.publish(id);
      setCardStatus(market, projection);
      const url = ebayItemUrl(projection.externalPlatformId);
      return url ? 'Auf eBay.de veröffentlicht.' : 'Auf eBay.de veröffentlicht.';
    });

  const downloadPhotos = async () => {
    setZipBusy(true);
    try {
      const file = await itemsApi.photoArchive(itemId);
      const filename = file.filename ?? 'anzeigen-fotos.zip';
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast('Fotos geladen. In Kleinanzeigen als Bilder hochladen.', 'success');
    } catch (e) {
      toast(errorMessage(e, 'Die Fotos konnten nicht geladen werden.'), 'error');
    } finally {
      setZipBusy(false);
    }
  };

  /**
   * Lädt die Fotos und öffnet das Teilen-Menü. Dauert das Laden zu lange,
   * verlangt der Browser einen zweiten Tipp; dann liegen die Fotos schon bereit.
   */
  const sharePhotosOfItem = async () => {
    try {
      let files = readyToShare;
      if (!files) {
        setShareBusy(true);
        files = photosFromArchive(await (await itemsApi.photoArchive(itemId)).blob.arrayBuffer());
        setShareBusy(false);
      }
      if (!canSharePhotos(files)) {
        toast('Dieses Gerät kann die Fotos nicht teilen. Nimm „Fotos als ZIP“ auf der Kleinanzeigen-Karte.', 'error');
        return;
      }
      const result = await sharePhotos(files);
      setReadyToShare(result === 'needs-tap' && !readyToShare ? files : null);
      if (result === 'needs-tap' && readyToShare) toast('Der Browser erlaubt das Teilen gerade nicht.', 'error');
    } catch (e) {
      setShareBusy(false);
      setReadyToShare(null);
      toast(errorMessage(e, 'Die Fotos konnten nicht geteilt werden.'), 'error');
    }
  };

  const markCopied = (market: ListingChannel) =>
    runCardAction(market, async () => {
      const id = await ensureSavedCard(market);
      setCardStatus(market, await listingsApi.markCopied(id));
      return 'Als kopiert markiert. Nach dem Einstellen „Online bestätigen“.';
    });

  const confirmOnline = (market: ListingChannel) =>
    runCardAction(market, async () => {
      const id = await ensureSavedCard(market);
      setCardStatus(market, await listingsApi.confirmOnline(id));
      return 'Als online bestätigt';
    });

  const confirmPublished = (market: ListingChannel) =>
    runCardAction(market, async () => {
      setCardStatus(market, await listingsApi.confirmPublished(cards[market]!.id));
      return 'Als online bestätigt';
    });

  const confirmCancellation = (market: ListingChannel, manual = false) =>
    runCardAction(market, async () => {
      setCardStatus(market, await listingsApi.confirmCancellation(cards[market]!.id, manual));
      return manual ? 'Als beendet bestätigt' : 'Zurückziehen bestätigt';
    });

  const saveCards = () =>
    runCardAction('SAVE', async () => {
      await savePackage();
      return 'Texte gespeichert';
    });

  const worstAlignment =
    Object.values(drafts)
      .map((d) => d?.priceAlignment)
      .filter((a): a is PriceDescriptionAlignment => a != null)
      .sort((a, b) => a.alignmentScore - b.alignmentScore)[0] ?? null;

  const textMarkets = recommendations.filter((r) => drafts[r.marketplace]);
  const firstDescription = textMarkets.map((r) => drafts[r.marketplace]).find((d) => d?.loadState === 'loaded')?.description;

  // Kleinanzeigen hat keine API: der Nutzer bestätigt hier selbst, dass die
  // Anzeige online ist — das ist genau der Human-Gate-Schritt confirm-published.
  // Fehlen Pflichtangaben der Kategorie (Capability-Check), werden sie im Sheet
  // nachgefragt und derselbe Eintrag danach erneut veröffentlicht.
  const publishKleinanzeigen = async (projectionId: string): Promise<boolean> => {
    try {
      await listingsApi.publish(projectionId);
      await listingsApi.confirmPublished(projectionId);
      return true;
    } catch (e) {
      const missing = e instanceof ApiRequestError && e.body.error_code === 'ERR_CAPABILITY_CHECK_FAILED' ? e.body.details.missing : null;
      if (Array.isArray(missing) && missing.length > 0) {
        setFix({ projectionId, missing: missing as string[] });
        setFixValues({});
      } else {
        setFix(null);
        setSheetOpen(false);
        toast('Listing angelegt — Kleinanzeigen-Status bitte unter „Online auf“ bestätigen.', 'error');
        onListed?.();
      }
      return false;
    }
  };

  const finishListed = () => {
    setFix(null);
    setSheetOpen(false);
    toast('Als inseriert markiert', 'success');
    onListed?.();
  };

  const createListing = async () => {
    const parsed = parsePrice(listingPrice);
    if (parsed === null) return;
    setListingBusy(true);
    let listingId: string;
    try {
      listingId = (await itemsApi.prepareListing(itemId, parsed, firstDescription || undefined)).id;
    } catch {
      toast('Listing konnte nicht angelegt werden.', 'error');
      setListingBusy(false);
      return;
    }
    if (portal === 'KLEINANZEIGEN') {
      let projectionId: string;
      try {
        projectionId = (await listingsApi.create(listingId, 'KLEINANZEIGEN')).id;
      } catch {
        setListingBusy(false);
        setSheetOpen(false);
        toast('Listing angelegt — Kleinanzeigen-Status bitte unter „Online auf“ bestätigen.', 'error');
        onListed?.();
        return;
      }
      const ok = await publishKleinanzeigen(projectionId);
      setListingBusy(false);
      if (ok) finishListed();
      return;
    }
    setListingBusy(false);
    finishListed();
  };

  const completeMissingFacts = async () => {
    if (!fix) return;
    setListingBusy(true);
    try {
      for (const key of fix.missing) {
        await itemsApi.confirmAttribute(itemId, key, fixValues[key]?.trim());
      }
    } catch (e) {
      toast(e instanceof ApiRequestError ? e.body.message : 'Angaben konnten nicht gespeichert werden.', 'error');
      setListingBusy(false);
      return;
    }
    const ok = await publishKleinanzeigen(fix.projectionId);
    setListingBusy(false);
    if (ok) finishListed();
  };

  const closeSheet = () => {
    // Listing existiert bereits (Artikel ist LISTED) — Seite neu laden, damit sie nicht READY zeigt.
    if (fix) {
      setFix(null);
      onListed?.();
    }
    setSheetOpen(false);
  };

  return {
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
    shareReady: readyToShare !== null,
    sharePhotosOfItem,
    publishEbay,
    updateDraft,
    onListed,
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
  };
}
