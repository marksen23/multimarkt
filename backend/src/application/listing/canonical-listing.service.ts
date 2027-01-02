import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ActorContext } from '../../domain/actor-context';
import {
  ComparableListingRef,
  DESCRIPTION_GENERATION_PROVIDER,
  DescriptionChannel,
  DescriptionGenerationProvider,
  SalesGoal,
} from '../../domain/ai/description-generation-provider.interface';
import { InvalidStateTransitionException } from '../../domain/errors/state-transition.errors';
import {
  BundleEntity,
  CanonicalListingEntity,
  ItemAttributeEntity,
  ItemEntity,
} from '../../infrastructure/database/entities';
import { PriceTriangulationService } from '../pricing/price-triangulation.service';
import { StateGuardService } from '../state-guard/state-guard.service';
import { TitleGapAnalysis, TitleTokenAnalysisService } from '../title-generation/title-token-analysis.service';
import { applyLogisticsListingText, fulfillmentClause } from '../../domain/logistics/listing-text';
import { appendListingNotes } from '../../domain/listing/listing-template';
import { toLogisticsProfile } from '../../domain/logistics/logistics-profile';
import { finalizeChannelDescription } from '../../domain/listing/channel-description';
import { VaguePhraseDetectorService, VaguePhraseMatch } from './vague-phrase-detector.service';
import {
  DescriptionQualityResult,
  DescriptionQualityService,
} from './description-quality.service';
import {
  PriceDescriptionAlignment,
  PriceDescriptionAlignmentService,
} from './price-description-alignment.service';

export interface DescriptionSuggestion {
  descriptionText: string;
  /**
   * §9e-Erweiterung (September 2026): dieselbe deterministische Token-Lückenanalyse
   * wie beim Titel (TitleTokenAnalysisService), hier auf den Beschreibungstext angewendet.
   */
  gapAnalysis: TitleGapAnalysis;
  /** Bekannte Floskeln im generierten Text, mit Vorschlag zur Konkretisierung. */
  vaguePhrases: VaguePhraseMatch[];
  /** Oktober 2026: Qualitätsbewertung (Vollständigkeit, Konditions-Sprache, Kontaktdaten). */
  quality: DescriptionQualityResult;
  /**
   * Oktober 2026: Preisbindungs-Alignment — passt die Beschreibungssprache zum Preispunkt?
   * Null wenn keine Marktpreisdaten vorhanden.
   */
  priceAlignment: PriceDescriptionAlignment | null;
}

/**
 * `POST /items/:id/prepare-listing` / `POST /bundles/:id/prepare-listing`
 * (Doc 04 §7/§10): leitet das Canonical Listing ab (Doc 01 §3, Doc 04 "Product
 * → Listing"). Doc 04 §20 listet dafür keinen eigenen Item-Zielzustand, aber
 * Doc 02 §4 kennt `READY --(Listing Start)--> LISTED` — dieser Service ist
 * der Moment, an dem der Nutzer sich verbindlich zum Verkauf entscheidet,
 * daher wird hier genau diese Transition ausgelöst (Human-Gate).
 */
@Injectable()
export class CanonicalListingService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly stateGuard: StateGuardService,
    @Inject(DESCRIPTION_GENERATION_PROVIDER)
    private readonly descriptionProvider: DescriptionGenerationProvider,
    private readonly priceTriangulation: PriceTriangulationService,
    private readonly tokenAnalysis: TitleTokenAnalysisService,
    private readonly vaguePhraseDetector: VaguePhraseDetectorService,
    private readonly descriptionQuality: DescriptionQualityService,
    private readonly priceAlignment: PriceDescriptionAlignmentService,
  ) {}

  /**
   * §9b/§9e: Vorschau-Vorschlag, den das Frontend VOR dem Speichern in ein
   * editierbares Feld füllt — kein automatischer Save.
   *
   * `salesGoal` steuert den TON, `channel` steuert Länge/Struktur für die
   * Zielplattform (Kleinanzeigen/eBay/Vinted). Vergleichsangebote kommen aus
   * derselben Gemini-Grounding-Preisrecherche (§9e) — keine zusätzliche Recherche.
   *
   * Oktober 2026: Liefert zusätzlich `quality` (Beschreibungsqualitätsscore)
   * und `priceAlignment` (Preisbindungs-Alignment) als Teil der Antwort.
   */
  async generateDescription(
    itemId: string,
    salesGoal: SalesGoal | null = null,
    channel: DescriptionChannel | null = null,
  ): Promise<DescriptionSuggestion> {
    const item = await this.dataSource.manager.findOneBy(ItemEntity, { id: itemId });
    if (!item) throw new NotFoundException('Den Artikel gibt es nicht mehr.');

    const attributes = await this.dataSource.manager.find(ItemAttributeEntity, {
      where: { itemId },
    });

    const { comparableListings, priceResearchResult } = await this.fetchPriceResearchData(itemId);
    const missingTokens = this.tokenAnalysis.analyze(item.title ?? '', comparableListings).missingTokens;

    const descriptionText = await this.suggestDescription(
      item,
      attributes,
      comparableListings,
      salesGoal,
      channel,
      missingTokens,
    );

    const quality = this.descriptionQuality.evaluate(descriptionText, item.condition, attributes);

    const vaguePhrases = this.vaguePhraseDetector.detect(descriptionText);

    // Vague phrases fließen als zusätzlicher Deduction in den Quality-Score ein
    // (hier nicht noch mal als eigene Issue — vaguePhrases im Response reichen)
    const adjustedQualityScore = Math.max(0, quality.score - vaguePhrases.length * 5);
    const qualityWithVagueDeduction: DescriptionQualityResult = {
      ...quality,
      score: adjustedQualityScore,
    };

    const alignment =
      priceResearchResult?.recommendation
        ? this.priceAlignment.evaluate(
            descriptionText,
            priceResearchResult.recommendation,
            priceResearchResult.sources,
            item.condition,
          )
        : null;

    return {
      descriptionText,
      gapAnalysis: this.tokenAnalysis.analyze(descriptionText, comparableListings),
      vaguePhrases,
      quality: qualityWithVagueDeduction,
      priceAlignment: alignment,
    };
  }

  async prepareForItem(
    userId: string,
    itemId: string,
    sellingPrice: number,
    descriptionText: string | undefined,
    actor: ActorContext,
  ): Promise<CanonicalListingEntity> {
    return this.dataSource.transaction(async (manager) => {
      const item = await manager.findOneBy(ItemEntity, { id: itemId });
      if (!item) throw new NotFoundException('Den Artikel gibt es nicht mehr.');

      if (item.status !== 'READY') {
        throw new InvalidStateTransitionException(
          `Item must be READY to prepare a listing (current: ${item.status})`,
          { itemId, currentState: item.status },
        );
      }

      const finalDescription =
        descriptionText ??
        (await this.suggestDescription(
          item,
          await manager.find(ItemAttributeEntity, { where: { itemId } }),
          (await this.fetchPriceResearchData(itemId)).comparableListings,
          null,
          null,
        ));

      const listing = await manager.save(CanonicalListingEntity, {
        userId,
        itemId,
        bundleId: null,
        sellingPrice,
        descriptionText: finalDescription,
      });

      await this.stateGuard.transitionItemWithManager(manager, itemId, {
        type: 'START_LISTING',
        actor,
      });

      return listing;
    });
  }

  async prepareForBundle(
    userId: string,
    bundleId: string,
    sellingPrice: number,
    descriptionText: string,
    actor: ActorContext,
  ): Promise<CanonicalListingEntity> {
    return this.dataSource.transaction(async (manager) => {
      const bundle = await manager.findOneBy(BundleEntity, { id: bundleId });
      if (!bundle) throw new NotFoundException('Das Bundle gibt es nicht mehr.');

      if (bundle.status !== 'READY') {
        throw new InvalidStateTransitionException(
          `Bundle must be READY to prepare a listing (current: ${bundle.status})`,
          { bundleId, currentState: bundle.status },
        );
      }

      const listing = await manager.save(CanonicalListingEntity, {
        userId,
        itemId: null,
        bundleId,
        sellingPrice,
        descriptionText,
      });

      await this.stateGuard.transitionBundleWithManager(manager, bundleId, {
        type: 'START_LISTING',
        actor,
      });

      return listing;
    });
  }

  private async suggestDescription(
    item: Parameters<typeof toLogisticsProfile>[0] & {
      title: string | null;
      condition: string | null;
      pickupNote?: string | null;
      returnPolicyText?: string | null;
      paymentMethodNote?: string | null;
      shippingCostEur?: number | null;
      packageSize?: string | null;
    },
    attributes: ItemAttributeEntity[],
    comparableListings: ComparableListingRef[],
    salesGoal: SalesGoal | null,
    channel: DescriptionChannel | null,
    missingTokens: string[] = [],
  ): Promise<string> {
    const profile = toLogisticsProfile(item);
    const mappedAttributes = attributes.map((a) => ({ key: a.attributeKey, value: a.attributeValue }));
    const suggestion = await this.descriptionProvider.generate({
      title: item.title,
      condition: item.condition,
      attributes: mappedAttributes,
      comparableListings,
      salesGoal,
      logisticsHint: profile.captured ? fulfillmentClause(profile) : null,
      channel,
      missingTokens,
    });
    // Mit Portal-Kanal hängt finalizeChannelDescription die Pflichtzeilen der
    // Kanal-Karte an; Abholung/Versand setzt danach das Logistikprofil, sobald
    // es erfasst ist. Ohne Kanal: Provider liefert `null`, wenn keine Generierung
    // möglich war (z.B. Gemini-Antwort leer) — nie einen leeren Text durchreichen.
    const base =
      channel && channel !== 'GENERIC'
        ? finalizeChannelDescription(channel, suggestion, {
            title: item.title,
            condition: item.condition,
            attributes: mappedAttributes,
            missingTokens,
            logisticsCaptured: profile.captured,
          })
        : suggestion ?? `${item.title ?? 'Artikel'} — Zustand: ${item.condition ?? 'unbekannt'}`;
    return appendListingNotes(
      applyLogisticsListingText({
        body: base,
        title: item.title,
        condition: item.condition,
        profile,
      }),
      item,
    );
  }

  /**
   * Holt Preisrecherche-Daten inkl. Vergleichsangebote. Schlägt niemals hart
   * fehl — die Beschreibung bleibt auch ohne Preisdaten nutzbar.
   */
  private async fetchPriceResearchData(itemId: string): Promise<{
    comparableListings: ComparableListingRef[];
    priceResearchResult: Awaited<ReturnType<PriceTriangulationService['research']>> | null;
  }> {
    try {
      const research = await this.priceTriangulation.research(itemId);
      const comparableListings = research.sources.flatMap((source) => {
        const listings = source.detail?.comparableListings;
        return Array.isArray(listings) ? (listings as ComparableListingRef[]) : [];
      });
      return { comparableListings, priceResearchResult: research };
    } catch {
      return { comparableListings: [], priceResearchResult: null };
    }
  }
}
