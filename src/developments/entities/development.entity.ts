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
import { Address } from '../../properties/entities/address.entity';
import { TurnoverStage } from '../../properties/enums/property.enum';

@Entity({ name: 'developments' })
export class Development {
  @PrimaryColumn({ type: 'bigint', transformer: bigintTransformer })
  @Generated('increment')
  id!: number;

  @Column({ type: 'varchar', length: 160, unique: true })
  slug!: string;

  @Column({ type: 'varchar', length: 150, unique: true })
  name!: string;

  @Column({ name: 'developer_name', type: 'varchar', length: 150 })
  developerName!: string;

  @Column({ name: 'project_type', type: 'varchar', length: 60 })
  projectType!: string;

  @Column({ type: 'enum', enum: TurnoverStage, enumName: 'turnover_stage' })
  stage!: TurnoverStage;

  @Column({
    name: 'price_from',
    type: 'numeric',
    precision: 14,
    scale: 2,
    nullable: true,
    transformer: bigintTransformer,
  })
  priceFrom!: number | null;

  @Column({ name: 'units_total', type: 'integer' })
  unitsTotal!: number;

  @Column({ name: 'phase_label', type: 'varchar', length: 50, nullable: true })
  phaseLabel!: string | null;

  @Column({
    name: 'completion_label',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  completionLabel!: string | null;

  /** Comma-separated feature text shown on the card; display only. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  highlights!: string | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  description!: string | null;

  @Column({ name: 'image_url', type: 'varchar', length: 500, nullable: true })
  imageUrl!: string | null;

  /** Highlighted card on the New Developments page. */
  @Column({ type: 'boolean', default: false })
  featured!: boolean;

  @Column({
    name: 'address_id',
    type: 'bigint',
    unique: true,
    transformer: bigintTransformer,
  })
  addressId!: number;

  @OneToOne(() => Address, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'address_id' })
  address!: Address;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
