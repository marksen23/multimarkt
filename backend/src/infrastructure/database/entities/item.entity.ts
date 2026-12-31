import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ITEM_LIFECYCLE_STATES, ItemLifecycleState } from '../../../domain/state-vocabulary';
import type { HandoverStatus } from '../../../domain/sales/handover';
import { numericTransformer } from '../transformers/numeric.transformer';
import { UserEntity } from './user.entity';

// PRODUCT TRUTH: der physische Gegenstand (Doc 01 §2, Doc 02 §4).
// `status` darf NIEMALS per direktem UPDATE gesetzt werden — jede Änderung
// läuft ausschließlich über den StateGuardService (Schritt 3).
@Entity('items')
export class ItemEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity;

  @Column({
    type: 'enum',
    enum: ITEM_LIFECYCLE_STATES,
    enumName: 'item_lifecycle_state',
    default: 'NEW',
  })
  status: ItemLifecycleState;

  @Column({ type: 'text', nullable: true })
  title: string | null;

  // Rechtlich bindender Zustand (Neu/Wie neu/Gut/...). Die Provenienz dieses
  // Werts (INFERRED vs. USER_CONFIRMED) wird als item_attributes-Eintrag mit
  // attribute_key='condition' geführt, nicht auf dieser Spalte selbst.
  @Column({ type: 'text', nullable: true })
  condition: string | null;

  // Einstand (Feature-Plan 3.3): der konkrete Einkauf, nicht die
  // bestätigte Produktwahrheit. `condition` oben bleibt das Mensch-Tor
  // fürs Listing; der Zustand des Einkaufs steht daneben.
  @Column({
    name: 'purchase_price_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  purchasePriceEur: number | null;

  @Column({ name: 'purchase_portal', type: 'text', nullable: true })
  purchasePortal: string | null;

  @Column({ name: 'purchase_date', type: 'date', nullable: true })
  purchaseDate: string | null;

  @Column({ name: 'purchase_condition', type: 'text', nullable: true })
  purchaseCondition: string | null;

  @Column({ name: 'purchase_url', type: 'text', nullable: true })
  purchaseUrl: string | null;

  // Verkaufsabschluss (Feature-Plan 3.4). Die Beträge sind der erfasste
  // Verkauf, nicht die erwartete Marge. `salePurchasePriceEur` ist der
  // Einstand in diesem Moment; `saleNetProfitEur` ist Netto minus diesen
  // Einstand. Beides bleibt stehen, wenn der Einkauf später geändert wird.
  @Column({
    name: 'sale_proceeds_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  saleProceedsEur: number | null;

  @Column({ name: 'sale_portal', type: 'text', nullable: true })
  salePortal: string | null;

  @Column({
    name: 'sale_fee_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  saleFeeEur: number | null;

  // geschätzt: Annahme oder unbearbeiteter Vorschlag. echt: vom Nutzer
  // erfasst oder aus totalMarketplaceFee übernommen.
  @Column({ name: 'sale_fee_source', type: 'text', nullable: true })
  saleFeeSource: 'estimated' | 'actual' | null;

  @Column({
    name: 'sale_shipping_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  saleShippingEur: number | null;

  // Kosten, die der Verkäufer für den Versand gezahlt hat. Geschätzt, bis
  // sie erfasst werden. Getrennt von dem, was der Käufer gezahlt hat.
  @Column({ name: 'sale_shipping_source', type: 'text', nullable: true })
  saleShippingSource: 'estimated' | 'actual' | null;

  @Column({
    name: 'sale_buyer_shipping_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  saleBuyerShippingEur: number | null;

  @Column({ name: 'sale_payment_method', type: 'text', nullable: true })
  salePaymentMethod: string | null;

  // Buchungsdatum (Kalendertag). `soldAt` bleibt der Zeitpunkt.
  // Alte Zeilen haben hier NULL und nutzen in der Auswertung den Berlin-Tag von `soldAt`.
  @Column({ name: 'sale_date', type: 'date', nullable: true })
  saleDate: string | null;

  @Column({ name: 'sale_buyer', type: 'text', nullable: true })
  saleBuyer: string | null;

  @Column({ name: 'sale_notes', type: 'text', nullable: true })
  saleNotes: string | null;

  @Column({
    name: 'sale_purchase_price_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  salePurchasePriceEur: number | null;

  @Column({
    name: 'sale_net_profit_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  saleNetProfitEur: number | null;

  @Column({ name: 'sold_at', type: 'timestamptz', nullable: true })
  soldAt: Date | null;

  // Logistikprofil (Feature-Plan 3.5). Liegt neben der Produktwahrheit:
  // Gewicht und Maße sind Angaben zum Versand, kein bestätigtes Attribut.
  // `logisticsCaptured` trennt „Formular noch nicht gespeichert“ von
  // einem echten Nein bei Sperrig, Abholung und Versand.
  @Column({ name: 'weight_grams', type: 'int', nullable: true })
  weightGrams: number | null;

  @Column({
    name: 'length_cm',
    type: 'numeric',
    precision: 6,
    scale: 1,
    nullable: true,
    transformer: numericTransformer,
  })
  lengthCm: number | null;

  @Column({
    name: 'width_cm',
    type: 'numeric',
    precision: 6,
    scale: 1,
    nullable: true,
    transformer: numericTransformer,
  })
  widthCm: number | null;

  @Column({
    name: 'height_cm',
    type: 'numeric',
    precision: 6,
    scale: 1,
    nullable: true,
    transformer: numericTransformer,
  })
  heightCm: number | null;

  @Column({ name: 'logistics_bulky', type: 'boolean', default: false })
  logisticsBulky: boolean;

  @Column({ name: 'pickup_only', type: 'boolean', default: false })
  pickupOnly: boolean;

  @Column({ name: 'shipping_possible', type: 'boolean', default: false })
  shippingPossible: boolean;

  @Column({ name: 'postal_code', type: 'text', nullable: true })
  postalCode: string | null;

  @Column({ name: 'logistics_captured', type: 'boolean', default: false })
  logisticsCaptured: boolean;

  /** Freier Text wie „Regal 2, Kiste B“. Nur intern, erscheint in keiner Anzeige. */
  @Column({ name: 'storage_location', type: 'text', nullable: true })
  storageLocation: string | null;

  /** Eigene Notiz wie „Ladekabel liegt in der Schublade“. Nur intern, erscheint in keiner Anzeige. */
  @Column({ name: 'private_note', type: 'text', nullable: true })
  privateNote: string | null;

  /** Für wen der Artikel zurückgelegt ist. Nur zusammen mit `reservedUntil`. */
  @Column({ name: 'reserved_for', type: 'text', nullable: true })
  reservedFor: string | null;

  /** Letzter Tag der Reservierung, JJJJ-MM-TT. */
  @Column({ name: 'reserved_until', type: 'date', nullable: true })
  reservedUntil: string | null;

  // Übergabe nach dem Verkauf. Zählt nur bei `status` = SOLD.
  @Column({ name: 'handover_status', type: 'text', default: 'open' })
  handoverStatus: HandoverStatus;

  @Column({ name: 'handed_over_at', type: 'timestamptz', nullable: true })
  handedOverAt: Date | null;

  @Column({ name: 'tracking_number', type: 'text', nullable: true })
  trackingNumber: string | null;

  /** queued | running | ready | failed. Unabhängig vom Lifecycle-Status. */
  @Column({ name: 'analysis_status', type: 'text', nullable: true })
  analysisStatus: string | null;

  @Column({ name: 'analysis_error', type: 'text', nullable: true })
  analysisError: string | null;

  @Column({ name: 'analysis_hint', type: 'text', nullable: true })
  analysisHint: string | null;

  @Column({ name: 'pickup_note', type: 'text', nullable: true })
  pickupNote: string | null;

  @Column({ name: 'return_policy_text', type: 'text', nullable: true })
  returnPolicyText: string | null;

  @Column({ name: 'payment_method_note', type: 'text', nullable: true })
  paymentMethodNote: string | null;

  @Column({
    name: 'shipping_cost_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  shippingCostEur: number | null;

  @Column({ name: 'package_size', type: 'text', nullable: true })
  packageSize: string | null;

  @Column({ name: 'listing_template_id', type: 'uuid', nullable: true })
  listingTemplateId: string | null;

  /** Felder, die der Mensch selbst gesetzt hat. Vorlagen überschreiben sie nicht. */
  @Column({ name: 'listing_fields_manual', type: 'jsonb', default: () => "'[]'" })
  listingFieldsManual: string[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
