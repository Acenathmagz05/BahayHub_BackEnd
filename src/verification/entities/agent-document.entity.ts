import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { bigintTransformer } from '../../common';
import { DocumentStatus } from '../verification.enums';
import type { AgentDocumentKind } from '../verification.enums';
import { AgentCredential } from './agent-credential.entity';

@Entity({ name: 'agent_documents' })
export class AgentDocument {
  @PrimaryColumn({ type: 'bigint', transformer: bigintTransformer })
  @Generated('increment')
  id!: number;

  @Column({
    name: 'credential_id',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  credentialId!: number;

  @ManyToOne(() => AgentCredential, (credential) => credential.documents, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'credential_id' })
  credential!: AgentCredential;

  @Column({ type: 'varchar', length: 20 })
  kind!: AgentDocumentKind;

  /** Cloudinary public id of an authenticated (private) asset. */
  @Column({ name: 'file_public_id', type: 'varchar', length: 255 })
  filePublicId!: string;

  @Column({ name: 'file_name', type: 'varchar', length: 255 })
  fileName!: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 60 })
  mimeType!: string;

  @Column({ name: 'size_bytes', type: 'integer' })
  sizeBytes!: number;

  @Column({
    type: 'enum',
    enum: DocumentStatus,
    enumName: 'document_status',
    default: DocumentStatus.PENDING,
  })
  status!: DocumentStatus;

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

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
