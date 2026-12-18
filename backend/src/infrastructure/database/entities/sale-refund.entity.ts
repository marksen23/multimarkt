import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { RefundKind } from '../../../domain/sales/sale-adjustment';
import { numericTransformer } from '../transformers/numeric.transformer';

/** Volle Retoure oder Teilerstattung zu einem erfassten Verkauf. */
@Entity('sale_refunds')
export class SaleRefundEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sale_id' })
  saleId: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'item_id' })
  itemId: string;

  @Column({ type: 'text' })
  kind: RefundKind;

  @Column({ name: 'refunded_on', type: 'date' })
  refundedOn: string;

  @Column({
    name: 'amount_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    transformer: numericTransformer,
  })
  amountEur: number;

  @Column({
    name: 'fee_refund_eur',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: numericTransformer,
  })
  feeRefundEur: number | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Diese Erstattung hat den Artikel zurück ins Lager gelegt. */
  @Column({ type: 'boolean', default: false })
  restock: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
