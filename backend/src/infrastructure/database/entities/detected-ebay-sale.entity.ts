import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numericTransformer } from '../transformers/numeric.transformer';

export type DetectedEbaySaleStatus = 'pending' | 'confirmed' | 'dismissed' | 'unmatched';

/** Ein eBay-Bestellposten, den der Abgleich gesehen hat. Bestätigen legt den Verkauf an. */
@Entity('detected_ebay_sales')
export class DetectedEbaySaleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'ebay_order_id', type: 'text' })
  ebayOrderId: string;

  @Column({ name: 'ebay_line_item_id', type: 'text' })
  ebayLineItemId: string;

  @Column({ name: 'projection_id', type: 'uuid', nullable: true })
  projectionId: string | null;

  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId: string | null;

  @Column({ type: 'text' })
  status: DetectedEbaySaleStatus;

  @Column({
    name: 'sale_price_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  salePriceEur: number;

  @Column({
    name: 'shipping_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  shippingEur: number | null;

  /** totalMarketplaceFee der Position in EUR. Leer, wenn eBay keine Gebühr schickt. */
  @Column({
    name: 'marketplace_fee_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  marketplaceFeeEur: number | null;

  @Column({
    name: 'paid_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  paidEur: number | null;

  @Column({ type: 'text', default: 'EUR' })
  currency: string;

  @Column({ name: 'sold_at', type: 'timestamptz' })
  soldAt: Date;

  @Column({ type: 'text', nullable: true })
  buyer: string | null;

  @Column({ type: 'text', nullable: true })
  title: string | null;

  @Column({ type: 'text', nullable: true })
  sku: string | null;

  @Column({ name: 'listing_id', type: 'text', nullable: true })
  listingId: string | null;

  /** Versand an eBay gemeldet. Leer, solange die App nichts gemeldet hat. */
  @Column({ name: 'shipment_reported_at', type: 'timestamptz', nullable: true })
  shipmentReportedAt: Date | null;

  @Column({ name: 'shipment_tracking_number', type: 'text', nullable: true })
  shipmentTrackingNumber: string | null;

  @Column({ name: 'shipment_carrier', type: 'text', nullable: true })
  shipmentCarrier: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
