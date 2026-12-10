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
import {
  InquiryPriority,
  InquiryRoutingStatus,
  InquiryStatus,
} from '../enums/inquiry-status.enum';

@Entity({ name: 'inquiries' })
export class Inquiry {
  @PrimaryColumn({
    type: 'bigint',
    transformer: bigintTransformer,
  })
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

  @Column({
    name: 'client_id',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  clientId!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'client_id' })
  client!: User;

  @Column({ type: 'text' })
  message!: string;

  @Column({
    type: 'enum',
    enum: InquiryStatus,
    enumName: 'inquiry_status',
    default: InquiryStatus.NEW,
  })
  status!: InquiryStatus;

  /** Agent the admin routed this request to (null = listing agent). */
  @Column({
    name: 'assigned_agent_id',
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  assignedAgentId!: number | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'assigned_agent_id' })
  assignedAgent!: User | null;

  @Column({ type: 'varchar', length: 10, default: InquiryPriority.NORMAL })
  priority!: InquiryPriority;

  @Column({
    name: 'routing_status',
    type: 'varchar',
    length: 20,
    default: InquiryRoutingStatus.NEW,
  })
  routingStatus!: InquiryRoutingStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
