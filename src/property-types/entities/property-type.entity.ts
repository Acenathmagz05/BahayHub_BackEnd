import { Column, Entity, Generated, PrimaryColumn } from 'typeorm';
import { bigintTransformer } from '../../common';

@Entity({ name: 'property_types' })
export class PropertyType {
  @PrimaryColumn({
    type: 'bigint',
    transformer: bigintTransformer,
  })
  @Generated('increment')
  id!: number;

  @Column({ type: 'varchar', length: 50, unique: true })
  name!: string;

  /** Stable key used by the front-end filters: house-lot, condominium, townhouse, commercial */
  @Column({ type: 'varchar', length: 30, unique: true, nullable: true })
  key!: string | null;
}
