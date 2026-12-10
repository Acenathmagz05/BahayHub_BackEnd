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
import { User } from '../../users/entities/user.entity';

/** One review per client per agent; writing again updates it. */
@Entity({ name: 'agent_reviews' })
export class AgentReview {
  @PrimaryColumn({ type: 'bigint', transformer: bigintTransformer })
  @Generated('increment')
  id!: number;

  @Column({ name: 'agent_id', type: 'bigint', transformer: bigintTransformer })
  agentId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agent_id' })
  agent!: User;

  @Column({
    name: 'author_id',
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  authorId!: number | null;

  /** Shown publicly, e.g. "Marites D." (first name and last initial). */
  @Column({ name: 'author_label', type: 'varchar', length: 40 })
  authorLabel!: string;

  @Column({ type: 'smallint' })
  rating!: number;

  @Column({ type: 'varchar', length: 1000 })
  body!: string;

  @Column({ name: 'deal_label', type: 'varchar', length: 60, nullable: true })
  dealLabel!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
