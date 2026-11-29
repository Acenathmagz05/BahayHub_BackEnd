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
import { Property } from '../../properties/entities/property.entity';
import { User } from '../../users/entities/user.entity';
import { InquiryStatus } from '../enums/inquiry-status.enum';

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

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
