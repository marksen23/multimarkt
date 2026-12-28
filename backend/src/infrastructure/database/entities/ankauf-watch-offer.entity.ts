import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { numericTransformer } from '../transformers/numeric.transformer';
import { AnkaufWatchEntity } from './ankauf-watch.entity';

/** Eine Anzeige, die ein Suchauftrag gefunden hat. */
@Entity('ankauf_watch_offers')
export class AnkaufWatchOfferEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'watch_id', type: 'uuid' })
  watchId: string;

  @ManyToOne(() => AnkaufWatchEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'watch_id' })
  watch: AnkaufWatchEntity;

  @Column({ name: 'listing_id', type: 'text' })
  listingId: string;

  @Column({ type: 'text' })
  title: string;

  @Column({ name: 'price_eur', type: 'numeric', precision: 10, scale: 2, transformer: numericTransformer })
  priceEur: number;

  @Column({ name: 'shipping_known', type: 'boolean' })
  shippingKnown: boolean;

  @Column({ type: 'text', nullable: true })
  url: string | null;

  @Column({ type: 'text', nullable: true })
  condition: string | null;

  /** Gleich dem letzten Lauf des Auftrags, solange die Anzeige noch passt. */
  @Column({ name: 'last_seen_at', type: 'timestamptz' })
  lastSeenAt: Date;

  /** Leer, bis eine Mitteilung hinausging. Treffer des ersten Laufs gelten als bekannt. */
  @Column({ name: 'announced_at', type: 'timestamptz', nullable: true })
  announcedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
