import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
} from 'typeorm';
import { bigintTransformer } from '../../common';
import { Property } from '../../properties/entities/property.entity';
import { User } from '../../users/entities/user.entity';
import { Message } from './message.entity';

/** A two-person thread. userAId is always the smaller id. */
@Entity({ name: 'conversations' })
export class Conversation {
  @PrimaryColumn({ type: 'bigint', transformer: bigintTransformer })
  @Generated('increment')
  id!: number;

  @Column({ name: 'user_a_id', type: 'bigint', transformer: bigintTransformer })
  userAId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_a_id' })
  userA!: User;

  @Column({ name: 'user_b_id', type: 'bigint', transformer: bigintTransformer })
  userBId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_b_id' })
  userB!: User;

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

  @Column({ type: 'varchar', length: 60, default: 'Conversation' })
  topic!: string;

  @Column({ name: 'last_message_at', type: 'timestamptz', nullable: true })
  lastMessageAt!: Date | null;

  @OneToMany(() => Message, (message) => message.conversation)
  messages!: Message[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
