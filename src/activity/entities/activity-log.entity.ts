import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  PrimaryColumn,
} from 'typeorm';
import { bigintTransformer } from '../../common';

export type ActivityCategory =
  | 'listings'
  | 'agents'
  | 'inquiries'
  | 'appointments'
  | 'reservations'
  | 'offers'
  | 'payments'
  | 'verification'
  | 'system';

@Entity({ name: 'activity_logs' })
export class ActivityLog {
  @PrimaryColumn({ type: 'bigint', transformer: bigintTransformer })
  @Generated('increment')
  id!: number;

  @Column({
    name: 'actor_id',
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  actorId!: number | null;

  @Column({ type: 'varchar', length: 20 })
  category!: ActivityCategory;

  @Column({ type: 'varchar', length: 60 })
  action!: string;

  @Column({ type: 'varchar', length: 255 })
  message!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  link!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
