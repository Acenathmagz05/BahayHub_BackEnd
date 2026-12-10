import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  JoinColumn,
  OneToMany,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { bigintTransformer } from '../../common';
import { User } from '../../users/entities/user.entity';
import { ReviewStatus } from '../verification.enums';
import { AgentDocument } from './agent-document.entity';

/** Sensitive: owner and admin only. Never returned by public routes. */
@Entity({ name: 'agent_credentials' })
export class AgentCredential {
  @PrimaryColumn({ type: 'bigint', transformer: bigintTransformer })
  @Generated('increment')
  id!: number;

  @Column({
    name: 'user_id',
    type: 'bigint',
    unique: true,
    transformer: bigintTransformer,
  })
  userId!: number;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'prc_license_no', type: 'varchar', length: 30, unique: true })
  prcLicenseNo!: string;

  @Column({ name: 'license_type', type: 'varchar', length: 30 })
  licenseType!: string;

  @Column({ name: 'expiry_date', type: 'date' })
  expiryDate!: string;

  @Column({ name: 'years_experience', type: 'smallint', default: 0 })
  yearsExperience!: number;

  @Column({ name: 'areas_served', type: 'varchar', length: 255 })
  areasServed!: string;

  @Column({
    name: 'supervising_broker',
    type: 'varchar',
    length: 120,
    nullable: true,
  })
  supervisingBroker!: string | null;

  @Column({ type: 'varchar', length: 12, nullable: true })
  tin!: string | null;

  @Column({
    type: 'enum',
    enum: ReviewStatus,
    enumName: 'review_status',
    default: ReviewStatus.PENDING_REVIEW,
  })
  status!: ReviewStatus;

  @Column({
    name: 'rejection_reason',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  rejectionReason!: string | null;

  @Column({
    name: 'reviewed_by',
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  reviewedBy!: number | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt!: Date | null;

  @Column({ name: 'consent_at', type: 'timestamptz' })
  consentAt!: Date;

  @OneToMany(() => AgentDocument, (document) => document.credential)
  documents!: AgentDocument[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
