import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  PROJECTION_LIFECYCLE_STATES,
  ProjectionLifecycleState,
} from '../../../domain/state-vocabulary';
import { numericTransformer } from '../transformers/numeric.transformer';
import { CanonicalListingEntity } from './canonical-listing.entity';

// Die plattformspezifische Formatierung und Status-Verwaltung (Doc 01 §3).
// `status` ausschließlich über StateGuardService (Schritt 3). `fallbackData`
// enthält plattformerzwungene Ersatzwerte (Doc 04.4) — diese Werte dürfen
// NIEMALS in ProductTruth (item_attributes) zurückgeschrieben werden.
@Entity('marketplace_projections')
export class MarketplaceProjectionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'canonical_listing_id' })
  canonicalListingId: string;

  @ManyToOne(() => CanonicalListingEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'canonical_listing_id' })
  canonicalListing: CanonicalListingEntity;

  @Column({ name: 'marketplace_id' })
  marketplaceId: string;

  @Column({
    type: 'enum',
    enum: PROJECTION_LIFECYCLE_STATES,
    enumName: 'projection_lifecycle_state',
    default: 'DRAFT',
  })
  status: ProjectionLifecycleState;

  @Column({ name: 'external_platform_id', type: 'text', nullable: true })
  externalPlatformId: string | null;

  /** Portal-Titel dieser Karte. Unabhängig vom Artikel- und vom Kanon-Text. */
  @Column({ type: 'text', nullable: true })
  title: string | null;

  /** Portal-Beschreibung. Nicht der eine Text des Canonical Listings. */
  @Column({ name: 'description_text', type: 'text', nullable: true })
  descriptionText: string | null;

  /** Preisvorschlag dieser Karte, editierbar, kein Einstand und keine Marge. */
  @Column({
    name: 'suggested_price',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  suggestedPrice: number | null;

  @Column({ name: 'fallback_data', type: 'jsonb', default: {} })
  fallbackData: Record<string, unknown>;

  /**
   * Nur nach einem echten API-Publish: sku, offerId, listingId, Kategorie.
   * Leer, solange die Karte ein Kopierweg ist.
   */
  @Column({ name: 'publish_meta', type: 'jsonb', default: {} })
  publishMeta: Record<string, unknown>;

  // Start der Nachfass-Frist (Feature-Plan 3.6). Gesetzt beim Wechsel nach
  // ONLINE, danach nicht mehr verschoben.
  @Column({ name: 'online_since', type: 'timestamptz', nullable: true })
  onlineSince: Date | null;

  /**
   * Letzter Stand bei eBay: ACTIVE, ENDED, OUT_OF_STOCK, UNPUBLISHED, NOT_FOUND.
   * Leer, solange der Angebotsabgleich die Karte noch nicht gesehen hat.
   */
  @Column({ name: 'external_status', type: 'text', nullable: true })
  externalStatus: string | null;

  /** Wann der Angebotsabgleich diese Karte zuletzt mit eBay verglichen hat. */
  @Column({ name: 'last_synced_at', type: 'timestamptz', nullable: true })
  lastSyncedAt: Date | null;

  /** Der letzte Abgleich hat den Preis aus eBay übernommen. */
  @Column({ name: 'price_adjusted', type: 'boolean', default: false })
  priceAdjusted: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
