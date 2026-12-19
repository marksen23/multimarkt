/**
 * Provider-Abstraktion für Markt-Verteilungs-Quellen (docs/archiv/README-plan-multimarkt.md §9e,
 * §9d) — z.B. eBay Browse API. Liefert eine Preis-VERTEILUNG (Median +
 * Perzentile aus mehreren aktiven Angeboten), im Unterschied zum
 * `BuybackAnchorProvider`, der einen EINZELNEN Ankaufspreis liefert.
 * Austauschbar nach demselben Muster wie `AiVisionProvider`.
 */
export interface MarketDistributionQuery {
  keywords: string;
  condition: string | null;
  brand?: string | null;
  model?: string | null;
  product?: string | null;
  /** Deutsche PLZ, nur für den Standort-Header der Browse API. */
  postalCode?: string | null;
  /** Enge Suche: der Modellbegriff muss im Titel stehen. */
  requireModel?: boolean;
  /** Breite Suche nach der Artikelart verlangt die Marke nicht. */
  requireBrand?: boolean;
}

/**
 * Titel eines Vergleichsangebots — kommt kostenlos aus derselben
 * Suchanfrage wie die Preisverteilung (kein zusätzlicher API-Call). Volle
 * Beschreibungstexte bräuchten pro Angebot einen separaten Detail-Call
 * (eBay Item API) und sind bewusst NICHT Teil des MVP (§9e-Ergänzung,
 * September 2026: eBay dient nur zum Preis- UND Titel-/Beschreibungs-
 * vergleich, aber die MVP-Version vergleicht nur, was ohnehin schon
 * abgerufen wird — kein zusätzlicher Kostenfaktor).
 */
export interface ComparableListing {
  title: string;
  price: number;
  /** Direkte Anzeigen-URL — nur eBay Browse API liefert das zuverlässig. */
  url?: string | null;
  /** Zustandsangabe der Anzeige, falls die Quelle eine nennt. */
  condition?: string | null;
  /** Versand in Euro, wenn die Quelle ihn als Festpreis nennt. Null bei kostenlos. */
  shippingEur?: number | null;
  /** Währung der Quelle. Fehlend heißt Euro, weil die Suche auf eBay.de läuft. */
  currency?: string | null;
}

export interface MarketDistributionResult {
  median: number;
  p25: number;
  p75: number;
  /** Anzahl der Angebote, aus denen die Verteilung berechnet wurde. */
  sampleSize: number;
  currency: string;
  providerLabel: string;
  /** Beispieltitel zum Abgleich ("wie beschreiben andere das?"), keine vollen Beschreibungstexte. */
  comparableListings: ComparableListing[];
  /**
   * true: die Zahlen sind ein Beispiel und dürfen keinen Startpreis
   * und keine Konfidenz begründen. Echte Provider lassen das weg.
   */
  illustrative?: boolean;
  /** Aktive Angebotspreise, keine abgeschlossenen Verkäufe. */
  priceKind?: 'ASKING';
  /** Marktplatz der Suche, z. B. EBAY_DE. */
  marketplace?: string;
  /** Anzeigen, die vor der Spanne als unpassend ausgesondert wurden. */
  excludedCount?: number;
  /** Kurzer deutscher Hinweis, was ausgesondert wurde. */
  filterNote?: string | null;
}

export interface MarketDistributionProvider {
  /**
   * Liefert `null`, wenn keine Treffer gefunden wurden. Ob aus der
   * Stichprobe ein konkreter Startpreis wird (§9d Punkt 4, Feature 2.7:
   * unter fünf Vergleichen nur die Spanne), entscheidet
   * `PriceRecommendationService` — der Provider kennt nur Rohdaten.
   */
  search(query: MarketDistributionQuery): Promise<MarketDistributionResult | null>;
}

export const MARKET_DISTRIBUTION_PROVIDER = Symbol('MARKET_DISTRIBUTION_PROVIDER');

/**
 * Zweiter Verteilungs-Provider (§9e, September 2026): Gemini + Google
 * Search Grounding — dieselbe Interface-Form wie MARKET_DISTRIBUTION_PROVIDER
 * (eBay), aber eine EIGENE, zusätzliche Quelle, kein Ersatz (§9e:
 * "Grounding wird als eine zusätzliche Quelle behandelt"). Eigener Token,
 * weil PriceTriangulationService beide gleichzeitig, getrennt gelabelt
 * abfragt.
 */
export const GEMINI_GROUNDING_PROVIDER = Symbol('GEMINI_GROUNDING_PROVIDER');

/** Unter dieser Stichprobengröße gibt es keinen konkreten Startpreis, nur die Spanne. */
export const MIN_MARKET_SAMPLE_SIZE = 5;
