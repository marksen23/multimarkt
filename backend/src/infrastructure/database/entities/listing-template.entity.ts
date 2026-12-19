import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { numericTransformer } from '../transformers/numeric.transformer';
import { DeliveryMode } from '../../../domain/listing/listing-template';
import { UserEntity } from './user.entity';

/** Wiederverwendbare Listing-Vorlage (Roadmap 2.3). */
@Entity('listing_templates')
export class ListingTemplateEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity;

  @Column({ type: 'text' })
  name: string;

  /** null = alle Kategorien. */
  @Column({ name: 'category_filter', type: 'text', nullable: true })
  categoryFilter: string | null;

  @Column({ name: 'delivery_mode', type: 'text', default: 'both' })
  deliveryMode: DeliveryMode;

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

  @Column({ name: 'pickup_note', type: 'text', nullable: true })
  pickupNote: string | null;

  @Column({ name: 'return_policy_text', type: 'text', nullable: true })
  returnPolicyText: string | null;

  @Column({ name: 'payment_method_note', type: 'text', nullable: true })
  paymentMethodNote: string | null;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
