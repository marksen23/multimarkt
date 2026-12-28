import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { ExpenseCategory } from '../../../domain/sales/expense';
import { numericTransformer } from '../transformers/numeric.transformer';

/** Eine Ausgabe, die zu keinem einzelnen Artikel gehört. */
@Entity('expenses')
export class ExpenseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** Kalendertag, JJJJ-MM-TT. */
  @Column({ name: 'spent_on', type: 'date' })
  spentOn: string;

  @Column({ name: 'amount_eur', type: 'numeric', precision: 10, scale: 2, transformer: numericTransformer })
  amountEur: number;

  @Column({ type: 'text' })
  category: ExpenseCategory;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
