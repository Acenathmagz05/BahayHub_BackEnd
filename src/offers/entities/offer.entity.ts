import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { bigintTransformer } from '../../common';
import { Property } from '../../properties/entities/property.entity';
import { User } from '../../users/entities/user.entity';

export enum OfferStatus {
  PENDING = 'pending',
  COUNTERED = 'countered',
  ACCEPTED = 'accepted',
  DECLINED = 'declined',
  WITHDRAWN = 'withdrawn',
}

/** A buyer's price offer on a listing. Recorded only; no money moves. */
@Entity({ name: 'offers' })
export class Offer {
  @PrimaryColumn({ type: 'bigint', transformer: bigintTransformer })
  @Generated('increment')
  id!: number;

  @Column({
    name: 'property_id',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  propertyId!: number;

  @ManyToOne(() => Property, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'property_id' })
  property!: Property;

  @Column({ name: 'buyer_id', type: 'bigint', transformer: bigintTransformer })
  buyerId!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'buyer_id' })
  buyer!: User;

  @Column({
    name: 'offered_amount',
    type: 'numeric',
    precision: 14,
    scale: 2,
    transformer: bigintTransformer,
  })
  offeredAmount!: number;

  @Column({
    name: 'counter_amount',
    type: 'numeric',
    precision: 14,
    scale: 2,
    nullable: true,
    transformer: bigintTransformer,
  })
  counterAmount!: number | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  terms!: string | null;

  @Column({ name: 'deposit_note', type: 'varchar', length: 120, nullable: true })
  depositNote!: string | null;

  @Column({ name: 'agent_note', type: 'varchar', length: 255, nullable: true })
  agentNote!: string | null;

  @Column({
    type: 'enum',
    enum: OfferStatus,
    enumName: 'offer_status',
    default: OfferStatus.PENDING,
  })
  status!: OfferStatus;

  @Column({
    name: 'decided_by',
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  decidedBy!: number | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
