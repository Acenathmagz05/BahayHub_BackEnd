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
}
