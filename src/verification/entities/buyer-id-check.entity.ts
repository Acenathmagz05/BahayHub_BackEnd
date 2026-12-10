import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { bigintTransformer } from '../../common';
import { User } from '../../users/entities/user.entity';
import { ReviewStatus } from '../verification.enums';

/** Client identity check. Only the last 4 characters of the ID number are kept. */
@Entity({ name: 'buyer_id_checks' })
export class BuyerIdCheck {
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

  @Column({ type: 'varchar', length: 20 })
  phone!: string;

  @Column({ name: 'id_type', type: 'varchar', length: 40 })
  idType!: string;

  @Column({ name: 'id_last4', type: 'varchar', length: 4 })
  idLast4!: string;

  @Column({
    name: 'file_public_id',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  filePublicId!: string | null;

  @Column({ name: 'file_name', type: 'varchar', length: 255, nullable: true })
  fileName!: string | null;

  @Column({ name: 'mime_type', type: 'varchar', length: 60, nullable: true })
  mimeType!: string | null;

  @Column({ name: 'size_bytes', type: 'integer', nullable: true })
  sizeBytes!: number | null;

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

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
