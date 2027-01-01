// Spiegelt das V2.2-Vokabular aus Doc 01/02 (backend/src/domain/state-vocabulary.ts).
// Bewusst hier dupliziert statt importiert — Frontend und Backend sind
// getrennte npm-Projekte ohne Shared-Package (Einzelentwickler-Setup,
// kein Monorepo-Workspace-Tooling in Schritt 1 eingerichtet).

export type ItemLifecycleState =
  | 'NEW'
  | 'ANALYZING'
  | 'REVIEW_REQUIRED'
  | 'READY'
  | 'BUNDLED'
  | 'LISTED'
  | 'SOLD'
  | 'ARCHIVED'
  | 'SALE_CONFLICT'
  | 'CANCELLED';

export type BundleLifecycleState = 'NEW' | 'READY' | 'LISTED' | 'SOLD' | 'CANCELLED';

export type ProjectionLifecycleState =
  | 'DRAFT'
  | 'READY'
  | 'COPIED'
  | 'PUBLISHING'
  | 'ONLINE'
  | 'CANCEL_PENDING'
  | 'CANCELLED'
  | 'SOLD';

export type TruthState = 'UNKNOWN' | 'INFERRED' | 'USER_CONFIRMED';

export interface Item {
  id: string;
  userId: string;
  status: ItemLifecycleState;
  title: string | null;
  condition: string | null;
  purchasePriceEur: number | null;
  purchasePortal: string | null;
  purchaseDate: string | null;
  purchaseCondition: string | null;
  purchaseUrl: string | null;
  saleProceedsEur: number | null;
  salePortal: string | null;
  saleFeeEur: number | null;
  saleFeeSource: 'estimated' | 'actual' | null;
  saleShippingEur: number | null;
  saleShippingSource: 'estimated' | 'actual' | null;
  saleBuyerShippingEur: number | null;
  salePaymentMethod: string | null;
  salePurchasePriceEur: number | null;
  saleNetProfitEur: number | null;
  saleDate: string | null;
  saleBuyer: string | null;
  saleNotes: string | null;
  soldAt: string | null;
  weightGrams: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  logisticsBulky: boolean;
  pickupOnly: boolean;
  shippingPossible: boolean;
  postalCode: string | null;
  logisticsCaptured: boolean;
  storageLocation: string | null;
  /** Eigene Notiz, nur intern. */
  privateNote: string | null;
  /** Beides gesetzt oder beides null. `reservedUntil` ist der letzte Tag, JJJJ-MM-TT. */
  reservedFor: string | null;
  reservedUntil: string | null;
  /** Zählt nur bei verkauften Artikeln. `unknown`: verkauft, bevor es die Versandliste gab. */
  handoverStatus: 'open' | 'shipped' | 'picked_up' | 'unknown';
  handedOverAt: string | null;
  trackingNumber: string | null;
  analysisStatus: 'queued' | 'running' | 'ready' | 'failed' | null;
  analysisError: string | null;
  analysisHint: string | null;
  pickupNote: string | null;
  returnPolicyText: string | null;
  paymentMethodNote: string | null;
  shippingCostEur: number | null;
  packageSize: string | null;
  listingTemplateId: string | null;
  listingFieldsManual: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ItemAttribute {
  id: string;
  itemId: string;
  attributeKey: string;
  attributeValue: string | null;
  truthState: TruthState;
  source: string;
  confidence: number | null;
  createdAt: string;
}

export interface MarketplaceProjectionSummary {
  id: string;
  marketplaceId: string;
  status: ProjectionLifecycleState;
  externalPlatformId: string | null;
  title?: string | null;
  descriptionText?: string | null;
  suggestedPrice?: number | null;
  canEndViaApi?: boolean;
  externalStatus?: string | null;
  lastSyncedAt?: string | null;
  priceAdjusted?: boolean;
}

export interface ListingSummary {
  id: string;
  sellingPrice: number;
  descriptionText: string;
  projections: MarketplaceProjectionSummary[];
}

export type PhotoEnhancementStatus = 'pending' | 'processing' | 'ready' | 'failed' | 'skipped';

export interface PhotoTip {
  code: 'BLURRY' | 'TOO_DARK' | 'CUT_OFF';
  message: string;
  source: 'pixel' | 'gemini';
}

export interface ItemPhoto {
  id: string;
  itemId: string;
  url: string;
  shot: string | null;
  createdAt: string;
  enhancedUrl?: string | null;
  enhancementStatus?: PhotoEnhancementStatus;
  preferEnhanced?: boolean;
  displayUrl?: string;
  tips?: PhotoTip[];
  suggestedCover?: boolean;
  sortOrder?: number;
}

export interface ItemDetail {
  item: Item;
  attributes: ItemAttribute[];
  listings: ListingSummary[];
  photos: ItemPhoto[];
}

export interface ItemListEntry {
  item: Item;
  listings: ListingSummary[];
  thumbnailUrl: string | null;
  /** Tatsächlicher Verkaufspreis (Gewinner-Verkaufsmeldung), sonst null. */
  soldPrice: number | null;
}

export interface Bundle {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  status: BundleLifecycleState;
  createdAt: string;
}

export interface BundleListEntry {
  bundle: Bundle;
  listings: ListingSummary[];
  itemCount: number;
}

export interface BundleDetail {
  bundle: Bundle;
  items: Item[];
  listings: ListingSummary[];
}

export type WorklistGroupId =
  | 'AWAITING_CONFIRMATION'
  | 'PRICE_MISSING'
  | 'STALE_ONLINE'
  | 'SALE_CONFLICT'
  | 'INCOMPLETE_BUNDLE';

export type WorklistReason =
  | 'CONFIRM_CONDITION'
  | 'CONFIRM_ONLINE'
  | 'PUBLISH_LISTING'
  | 'SET_PRICE'
  | 'STALE_ONLINE'
  | 'RESOLVE_CONFLICT'
  | 'ADD_BUNDLE_ITEMS';

export interface WorklistItemEntry {
  kind: 'item';
  reason: WorklistReason;
  onlineSince: string | null;
  staleDays: number | null;
  item: Item;
  listings: ListingSummary[];
  thumbnailUrl: string | null;
}

export interface WorklistBundleEntry {
  kind: 'bundle';
  reason: 'ADD_BUNDLE_ITEMS';
  itemCount: number;
  bundle: Bundle;
}

export type WorklistEntry = WorklistItemEntry | WorklistBundleEntry;

export interface WorklistGroup {
  id: WorklistGroupId;
  entries: WorklistEntry[];
}

export type HandoverMethod = 'shipping' | 'pickup';

/** Eine Sendung: ein Artikel oder ein verkauftes Bundle. */
export interface HandoverEntry {
  bundleTitle: string | null;
  parts: { itemId: string; title: string | null; storageLocation: string | null; privateNote: string | null }[];
  buyer: string | null;
  portal: string | null;
  method: HandoverMethod;
  soldOn: string | null;
}

export interface Worklist {
  staleOnlineDays: number;
  groups: WorklistGroup[];
  handovers: HandoverEntry[];
  otherItems: Omit<ItemListEntry, 'soldPrice'>[];
}

export type ReviewQueueKind = 'failed' | 'running' | 'review' | 'listing';

export interface ReviewQueueEntry {
  kind: ReviewQueueKind;
  analysisStatus: string | null;
  analysisError: string | null;
  statusLabel: string;
  item: Item;
  listings: ListingSummary[];
  thumbnailUrl: string | null;
}

export interface ReviewQueue {
  entries: ReviewQueueEntry[];
  counts: Record<ReviewQueueKind, number>;
}

export type DeliveryMode = 'shipping' | 'pickup' | 'both';

export interface ListingTemplate {
  id: string;
  userId: string;
  name: string;
  categoryFilter: string | null;
  deliveryMode: DeliveryMode;
  weightGrams: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  logisticsBulky: boolean;
  shippingCostEur: number | null;
  packageSize: string | null;
  pickupNote: string | null;
  returnPolicyText: string | null;
  paymentMethodNote: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SuggestedTemplate {
  category: string | null;
  template: ListingTemplate | null;
  templates: ListingTemplate[];
}

export interface ApplyTemplateResult {
  item: Item;
  template: ListingTemplate;
  applied: string[];
  skipped: string[];
}

export type BundleMatchDimension = 'category' | 'size' | 'brand';

export interface BundleSuggestionItem {
  id: string;
  title: string | null;
  salePriceEur: number;
  singleNetEur: number;
  marginEur: number;
  shippingEur: number;
}

export interface BundleSuggestion {
  fingerprint: string;
  title: string;
  description: string;
  dimension: BundleMatchDimension;
  dimensionLabel: string;
  matchValue: string;
  itemIds: string[];
  items: BundleSuggestionItem[];
  suggestedPriceEur: number;
  bundleNetEur: number;
  bundleMarginEur: number;
  thresholdEur: number;
}

export interface BundleSuggestionList {
  thresholdEur: number | null;
  suggestions: BundleSuggestion[];
}

export interface CanonicalListing {
  id: string;
  userId: string;
  itemId: string | null;
  bundleId: string | null;
  sellingPrice: number;
  descriptionText: string;
  createdAt: string;
}

export interface SaleEvent {
  id: string;
  projectionId: string;
  externalEventId: string;
  reportedPrice: number;
  isWinner: boolean | null;
  cancellationConfirmed: boolean;
  reportedAt: string;
  createdAt: string;
}

export interface DeletionAuditLog {
  id: string;
  anonymizedUserHash: string;
  mediaHardDeleted: boolean;
  dbRecordsDeleted: boolean;
  deletionCompletedAt: string;
}

export type PriceResearchSource = 'EBAY_ACTIVE_LISTINGS' | 'ANKAUF_PORTAL' | 'GEMINI_GROUNDING';

export interface ComparableListing {
  title: string;
  price: number;
  url?: string | null;
  condition?: string | null;
  shippingEur?: number | null;
}

export interface PriceResearchSourceResult {
  source: PriceResearchSource;
  providerLabel: string;
  median: number | null;
  p25: number | null;
  p75: number | null;
  sampleSize: number;
  currency: string;
  detail?: {
    comparableListings?: ComparableListing[];
    buybackPrice?: number;
    multiplier?: number;
    illustrative?: boolean;
    excludedCount?: number;
    filterNote?: string;
    query?: string;
    queryLevel?: 'specific' | 'broader' | 'broad';
    priceKind?: 'ASKING';
    marketplace?: string;
  };
}

export type SalesGoal = 'MAX_PROFIT' | 'BALANCED' | 'FAST_SALE' | 'MINIMAL_EFFORT';

export type PriceConfidence = 'LOW' | 'MEDIUM' | 'HIGH';

export interface PriceRecommendation {
  listPrice: number;
  targetPrice: number;
  minPrice: number;
  confidence: PriceConfidence;
  buybackRecommended: boolean;
  reasoning: string[];
  sampleSize: number;
  rangeLow: number;
  rangeHigh: number;
  /** Unter fünf Vergleichen false: dann nur Spanne, keine Startpreis-Empfehlung. */
  startPriceRecommended: boolean;
  priceBasisNote: string;
  /** Schnellverkauf, unabhängig vom Verkaufsziel. */
  quickSalePrice?: number;
  conditionFactor?: number;
  conditionNote?: string;
  confidenceNote?: string;
}

export interface MarketplaceSearchLink {
  platform: 'KLEINANZEIGEN' | 'EBAY' | 'VINTED' | 'FACEBOOK';
  label: string;
  url: string;
  note: string | null;
}

export interface PriceResearchResult {
  itemId: string;
  sources: PriceResearchSourceResult[];
  fetchedAt: string;
  recommendation: PriceRecommendation | null;
  query?: string;
  queryLevel?: 'specific' | 'broader' | 'broad' | null;
  searchLinks?: MarketplaceSearchLink[];
  notice?: string | null;
}

export interface IntegrationStatus {
  geminiLive: boolean;
  ebayLive: boolean;
  ebayPublishReady: boolean;
  ebayPublishMissing: string[];
  photoStorageDurable: boolean;
  buybackLive: false;
}

export type EbayValueSource = 'database' | 'environment' | null;

export interface EbayPolicyOption {
  id: string;
  name: string;
  localPickup: boolean;
  stale?: boolean;
}

export interface EbayLocationOption {
  key: string;
  name: string;
  city: string | null;
  postalCode: string | null;
  country: string | null;
  status: string | null;
  stale?: boolean;
}

export interface EbaySelection {
  fulfillmentPolicyId: string | null;
  paymentPolicyId: string | null;
  returnPolicyId: string | null;
  pickupFulfillmentPolicyId: string | null;
  merchantLocationKey: string | null;
}

export interface EbaySetupView {
  environment: 'production' | 'sandbox';
  environmentInvalid: boolean;
  callbackUrl: string;
  clientIdReady: boolean;
  clientSecretReady: boolean;
  ruNameReady: boolean;
  encryptionReady: boolean;
  oauthReady: boolean;
  connected: boolean;
  connectionSource: EbayValueSource;
  username: string | null;
  refreshExpiresAt: string | null;
  refreshExpired: boolean;
  refreshExpiresSoon: boolean;
  health: 'unknown' | 'ok' | 'error';
  healthMessage: string | null;
  tokenUnreadable: boolean;
  policiesOptedIn: boolean | null;
  policiesHint: string | null;
  catalogError: string | null;
  fulfillmentPolicies: EbayPolicyOption[];
  paymentPolicies: EbayPolicyOption[];
  returnPolicies: EbayPolicyOption[];
  locations: EbayLocationOption[];
  selection: EbaySelection;
  selectionSource: Record<keyof EbaySelection, EbayValueSource>;
  autoSelected: Array<keyof EbaySelection>;
  publishReady: boolean;
  publishMissing: string[];
  fulfillmentScope: 'granted' | 'missing' | 'unknown';
  fulfillmentScopeNotice: string | null;
  newRightsNotice: string | null;
}

export type ListingChannel = 'KLEINANZEIGEN' | 'EBAY' | 'VINTED';

export interface TitleGapAnalysis {
  ownTokens: string[];
  missingTokens: string[];
}

export interface TitleSuggestion {
  title: string;
  gapAnalysis: TitleGapAnalysis;
}

export interface VaguePhraseMatch {
  phrase: string;
  suggestion: string;
}

export type DescriptionQualityIssueType =
  | 'CONDITION_LANGUAGE_MISMATCH'
  | 'MISSING_ATTRIBUTES'
  | 'TOO_SHORT'
  | 'EXTERNAL_CONTACT'
  | 'DEFECT_NOT_MENTIONED';

export type IssueSeverity = 'ERROR' | 'WARNING' | 'INFO';

export interface DescriptionQualityIssue {
  type: DescriptionQualityIssueType;
  severity: IssueSeverity;
  message: string;
}

export interface AttributeCoverage {
  key: string;
  value: string;
  mentioned: boolean;
}

export interface DescriptionQualityResult {
  score: number;
  issues: DescriptionQualityIssue[];
  attributeCoverage: AttributeCoverage[];
}

export type PriceTier = 'BELOW_MARKET' | 'MARKET' | 'ABOVE_MARKET' | 'PREMIUM';

export interface PriceAlignmentIssue {
  type: string;
  severity: 'WARNING' | 'INFO';
  message: string;
}

export interface PriceDescriptionAlignment {
  alignmentScore: number;
  priceTier: PriceTier;
  issues: PriceAlignmentIssue[];
  missingValueSignals: string[];
}

export type DescriptionChannel = 'KLEINANZEIGEN' | 'EBAY' | 'VINTED' | 'GENERIC';

export interface ChannelCard {
  id: string | null;
  marketplaceId: ListingChannel;
  title: string;
  descriptionText: string;
  suggestedPrice: number | null;
  status: ProjectionLifecycleState | null;
  externalPlatformId?: string | null;
  canEndViaApi?: boolean;
  externalStatus?: string | null;
  lastSyncedAt?: string | null;
  priceAdjusted?: boolean;
  gapAnalysis: TitleGapAnalysis;
  vaguePhrases: VaguePhraseMatch[];
}

export interface ListingCopyFacts {
  category: string | null;
  categoryDetail: string | null;
  condition: string | null;
  ebayCondition: { code: string; conditionId: string; label: string } | null;
  kleinanzeigenCategory: { path: string; note: string };
}

export interface ChannelPackage {
  itemId: string;
  listingId: string | null;
  persisted: boolean;
  cards: ChannelCard[];
  facts?: ListingCopyFacts;
}

export interface DescriptionSuggestion {
  descriptionText: string;
  gapAnalysis: TitleGapAnalysis;
  vaguePhrases: VaguePhraseMatch[];
  quality: DescriptionQualityResult;
  priceAlignment: PriceDescriptionAlignment | null;
}

export type PhotoQualityIssueType = 'BLURRY' | 'TOO_DARK' | 'TOO_BRIGHT' | 'LOW_RESOLUTION' | 'DUPLICATE';

export interface PhotoQualityIssue {
  photoIndex: number;
  type: PhotoQualityIssueType;
  message: string;
}

export interface PhotoShotNeed {
  shot: string;
  label: string;
}

export interface MissingPhotoShot extends PhotoShotNeed {
  message: string;
}

export interface PhotoQualityReport {
  photoCount: number;
  issues: PhotoQualityIssue[];
  category: string | null;
  requiredShots: PhotoShotNeed[];
  missingShots: MissingPhotoShot[];
}

// --- Ankauf-Recherche ---

export type DealScore = 'SEHR_GUT' | 'GUT' | 'FAIR' | 'TEUER';
export type AnkaufPlatform = 'KLEINANZEIGEN' | 'EBAY' | 'VINTED' | 'FACEBOOK' | 'SONSTIGE';

export type AnkaufConditionKey = 'wie_neu' | 'gut' | 'gebraucht' | 'defekt';

export interface AnkaufListing {
  title: string;
  price: number;
  platform: AnkaufPlatform;
  url: string | null;
  condition: string | null;
  conditionKey: AnkaufConditionKey | null;
  conditionUncertain: boolean;
  dealScore: DealScore | null;
  priceVsMarketPct: number | null;
}

export interface ConditionPriceImpact {
  factor: number;
  label: string;
}

export interface AnkaufResearchResult {
  keywords: string;
  location: string;
  marketMedianEur: number | null;
  listings: AnkaufListing[];
  conditionPriceImpact: Record<string, ConditionPriceImpact>;
  searchedAt: string;
  searchLinks?: MarketplaceSearchLink[];
  notice?: string | null;
  illustrative?: boolean;
}

export interface AnkaufSearchProfile {
  postalCode: string | null;
  radiusKm: number;
}

export interface AnkaufSearchSummary {
  id: string;
  keywords: string;
  postalCode: string;
  radiusKm: number;
  location: string;
  marketMedianEur: number | null;
  listingCount: number;
  searchedAt: string;
}

export interface AnkaufWatch {
  id: string;
  keywords: string;
  minPriceEur: number | null;
  maxPriceEur: number;
  lastCheckedAt: string | null;
  lastError: string | null;
  offerCount: number;
}

export interface AnkaufWatchOffer {
  id: string;
  title: string;
  priceEur: number;
  shippingKnown: boolean;
  url: string | null;
  condition: string | null;
  foundAt: string;
}

export interface ApiError {
  error_code: string;
  message: string;
  details: Record<string, unknown>;
}

// --- Marktplatz-Empfehlung ---

export type SecondhandMarketplace =
  | 'KLEINANZEIGEN'
  | 'EBAY'
  | 'VINTED'
  | 'MARKT_DE'
  | 'QUOKA'
  | 'FACEBOOK'
  | 'MOMOX'
  | 'REBUY';

export type MarketplaceType = 'CLASSIFIED' | 'AUCTION_PLATFORM' | 'FASHION_COMMUNITY' | 'BUYBACK';
export type EstimatedTimeToSale = 'INSTANT' | 'FAST' | 'MEDIUM' | 'SLOW';

export interface MarketplaceRecommendation {
  marketplace: SecondhandMarketplace;
  label: string;
  type: MarketplaceType;
  score: number;
  rank: number;
  reasons: string[];
  cautions: string[];
  estimatedTimeToSale: EstimatedTimeToSale;
  feePercent: number;
  listingUrl: string;
}

export interface MarketplaceRecommendationResult {
  itemId: string;
  salesGoal: SalesGoal;
  detectedCategory: string;
  recommendations: MarketplaceRecommendation[];
}
