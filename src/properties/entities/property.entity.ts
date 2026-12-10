import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Generated,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Amenity } from '../../amenities/entities/amenity.entity';
import { bigintTransformer } from '../../common';
import { PropertyImage } from '../../property-images/entities/property-image.entity';
import { PropertyType } from '../../property-types/entities/property-type.entity';
import { User } from '../../users/entities/user.entity';
import { Development } from '../../developments/entities/development.entity';
import {
  ListingType,
  ModerationStatus,
  PropertyStatus,
  TurnoverStage,
} from '../enums/property.enum';
import { Address } from './address.entity';

@Entity({ name: 'properties' })
export class Property {
  @PrimaryColumn({
    type: 'bigint',
    transformer: bigintTransformer,
  })
  @Generated('increment')
  id!: number;

  @Column({
    name: 'agent_id',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  agentId!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'agent_id' })
  agent!: User;

  @Column({
    name: 'type_id',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  typeId!: number;

  @ManyToOne(() => PropertyType, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'type_id' })
  type!: PropertyType;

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

  @Column({ type: 'varchar', length: 150 })
  title!: string;

  /** URL key used by /property/:slug on the front-end. */
  @Column({ type: 'varchar', length: 160, unique: true, nullable: true })
  slug!: string | null;

  @Column({
    name: 'development_id',
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  developmentId!: number | null;

  @ManyToOne(() => Development, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'development_id' })
  development!: Development | null;

  @Column({
    name: 'turnover_stage',
    type: 'enum',
    enum: TurnoverStage,
    enumName: 'turnover_stage',
    nullable: true,
  })
  turnoverStage!: TurnoverStage | null;

  @Column({
    name: 'hoa_dues_per_sqm',
    type: 'numeric',
    precision: 8,
    scale: 2,
    nullable: true,
    transformer: bigintTransformer,
  })
  hoaDuesPerSqm!: number | null;

  /** Short card sub-label, e.g. "Corner Unit", "Min 2 Years", "Ground Floor". */
  @Column({ type: 'varchar', length: 60, nullable: true })
  tagline!: string | null;

  /** Photo badge, e.g. "Furnished", "Includes 1 Parking", "Commercial". */
  @Column({ type: 'varchar', length: 60, nullable: true })
  badge!: string | null;

  @Column({
    name: 'moderation_status',
    type: 'enum',
    enum: ModerationStatus,
    enumName: 'listing_moderation_status',
    default: ModerationStatus.PUBLISHED,
  })
  moderationStatus!: ModerationStatus;

  @Column({
    name: 'moderation_note',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  moderationNote!: string | null;

  @Column({
    name: 'reviewed_by',
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  reviewedBy!: number | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt!: Date | null;

  @Column({ name: 'view_count', type: 'integer', default: 0 })
  viewCount!: number;

  @Column({ type: 'text' })
  description!: string;

  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    transformer: bigintTransformer,
  })
  price!: number;

  @Column({
    name: 'reservation_fee',
    type: 'numeric',
    precision: 14,
    scale: 2,
    nullable: true,
    transformer: bigintTransformer,
  })
  reservationFee!: number | null;

  @Column({
    name: 'listing_type',
    type: 'enum',
    enum: ListingType,
    enumName: 'listing_type',
  })
  listingType!: ListingType;

  @Column({
    type: 'enum',
    enum: PropertyStatus,
    enumName: 'property_status',
    default: PropertyStatus.AVAILABLE,
  })
  status!: PropertyStatus;

  @Column({ name: 'is_new_development', type: 'boolean', default: false })
  isNewDevelopment!: boolean;

  @Column({ type: 'integer', default: 0 })
  bedrooms!: number;

  /** Allows halves, e.g. 1.5 bathrooms. */
  @Column({
    type: 'numeric',
    precision: 3,
    scale: 1,
    default: 0,
    transformer: bigintTransformer,
  })
  bathrooms!: number;

  @Column({
    name: 'floor_area_sqm',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: bigintTransformer,
  })
  floorAreaSqm!: number | null;

  @Column({
    name: 'lot_area_sqm',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: bigintTransformer,
  })
  lotAreaSqm!: number | null;

  @ManyToMany(() => Amenity)
  @JoinTable({
    name: 'property_amenities',
    joinColumn: { name: 'property_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'amenity_id', referencedColumnName: 'id' },
  })
  amenities!: Amenity[];

  @OneToMany(() => PropertyImage, (image) => image.property)
  images!: PropertyImage[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;
}
