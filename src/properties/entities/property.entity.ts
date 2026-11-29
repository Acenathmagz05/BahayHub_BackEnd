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
import { ListingType, PropertyStatus } from '../enums/property.enum';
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

  @Column({ type: 'integer', default: 0 })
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
