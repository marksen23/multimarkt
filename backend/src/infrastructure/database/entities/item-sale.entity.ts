import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { MoneySource } from '../../../domain/sales/sale-adjustment';
import { numericTransformer } from '../transformers/numeric.transformer';

/**
 * Ein erfasster Verkauf. Bleibt stehen, wenn der Artikel nach einer vollen
 * Retoure zurück ins Lager geht und dort neu verkauft werden kann.
 * Höchstens eine offene Zeile je Artikel (`restocked = false`).
 */
@Entity('item_sales')
export class ItemSaleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'item_id' })
  itemId: string;

  @Column({
    name: 'proceeds_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  proceedsEur: number;

  @Column({
    name: 'fee_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  feeEur: number;

  @Column({ name: 'fee_source', type: 'text' })
  feeSource: MoneySource;

  @Column({
    name: 'shipping_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  shippingEur: number;

  @Column({ name: 'shipping_source', type: 'text' })
  shippingSource: MoneySource;

  @Column({
    name: 'buyer_shipping_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  buyerShippingEur: number | null;

  @Column({
    name: 'purchase_price_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  purchasePriceEur: number | null;

  @Column({
    name: 'net_profit_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  netProfitEur: number | null;

  @Column({ type: 'text' })
  portal: string;

  @Column({ name: 'payment_method', type: 'text', nullable: true })
  paymentMethod: string | null;

  @Column({ name: 'sale_date', type: 'date', nullable: true })
  saleDate: string | null;

  @Column({ type: 'text', nullable: true })
  buyer: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'sold_at', type: 'timestamptz', nullable: true })
  soldAt: Date | null;

  @Column({ type: 'boolean', default: false })
  restocked: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
