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

export enum DealType {
  SALE = 'sale',
  RENT = 'rent',
}

export enum PaymentRecordStatus {
  PENDING = 'pending',
  PAID = 'paid',
  REFUNDED = 'refunded',
}

/**
 * Display-only deal record for the Payment log, My deals and commission
 * screens. BahayHub processes no payments: an admin or agent types these in.
 */
@Entity({ name: 'payment_records' })
export class PaymentRecord {
  @PrimaryColumn({ type: 'bigint', transformer: bigintTransformer })
  @Generated('increment')
  id!: number;

  /** PAY-0001 style reference shown on screen. */
  @Column({ type: 'varchar', length: 12, unique: true })
  reference!: string;

  @Column({ name: 'record_date', type: 'date' })
  recordDate!: string;

  @Column({
    name: 'deal_type',
    type: 'enum',
    enum: DealType,
    enumName: 'deal_type',
  })
  dealType!: DealType;

  @Column({ name: 'client_name', type: 'varchar', length: 120 })
  clientName!: string;

  @Column({
    name: 'property_id',
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  propertyId!: number | null;

  @ManyToOne(() => Property, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'property_id' })
  property!: Property | null;

  @Column({ name: 'property_title', type: 'varchar', length: 150 })
  propertyTitle!: string;

  @Column({ type: 'varchar', length: 120 })
  location!: string;

  @Column({ name: 'agent_id', type: 'bigint', transformer: bigintTransformer })
  agentId!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'agent_id' })
  agent!: User;

  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    transformer: bigintTransformer,
  })
  amount!: number;

  @Column({
    name: 'monthly_rent',
    type: 'numeric',
    precision: 14,
    scale: 2,
    nullable: true,
    transformer: bigintTransformer,
  })
  monthlyRent!: number | null;

  @Column({ name: 'lease_months', type: 'smallint', nullable: true })
  leaseMonths!: number | null;

  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    transformer: bigintTransformer,
  })
  commission!: number;

  @Column({
    type: 'enum',
    enum: PaymentRecordStatus,
    enumName: 'payment_record_status',
    default: PaymentRecordStatus.PENDING,
  })
  status!: PaymentRecordStatus;

  @Column({ type: 'varchar', length: 255, nullable: true })
  notes!: string | null;

  @Column({ name: 'is_demo', type: 'boolean', default: true })
  isDemo!: boolean;

  @Column({
    name: 'recorded_by',
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  recordedBy!: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
