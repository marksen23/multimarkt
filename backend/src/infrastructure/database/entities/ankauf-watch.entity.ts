import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { numericTransformer } from '../transformers/numeric.transformer';

/** Ein Suchauftrag: eine eBay-Suche mit Höchstpreis, die von selbst läuft. */
@Entity('ankauf_watches')
export class AnkaufWatchEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'text' })
  keywords: string;

  @Column({ name: 'min_price_eur', type: 'numeric', precision: 10, scale: 2, nullable: true, transformer: numericTransformer })
  minPriceEur: number | null;

  @Column({ name: 'max_price_eur', type: 'numeric', precision: 10, scale: 2, transformer: numericTransformer })
  maxPriceEur: number;

  /** Letzter erfolgreicher Lauf. */
  @Column({ name: 'last_checked_at', type: 'timestamptz', nullable: true })
  lastCheckedAt: Date | null;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
