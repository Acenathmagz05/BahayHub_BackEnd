import { Column, Entity, Generated, PrimaryColumn } from 'typeorm';
import { bigintTransformer } from '../../common';

@Entity({ name: 'addresses' })
export class Address {
  @PrimaryColumn({
    type: 'bigint',
    transformer: bigintTransformer,
  })
  @Generated('increment')
  id!: number;

  @Column({ type: 'varchar', length: 255 })
  street!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  barangay!: string | null;

  /** Display location shown on cards and used by the Location filter. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  locality!: string | null;

  @Column({ type: 'varchar', length: 100, default: 'Butuan City' })
  city!: string;

  @Column({ type: 'varchar', length: 100, default: 'Agusan del Norte' })
  province!: string;

  @Column({ name: 'postal_code', type: 'varchar', length: 20, default: '8600' })
  postalCode!: string;

  @Column({ type: 'varchar', length: 100, default: 'Philippines' })
  country!: string;

  /** Optional map pin (both set or both null). */
  @Column({
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
    transformer: bigintTransformer,
  })
  latitude!: number | null;

  @Column({
    type: 'numeric',
    precision: 9,
    scale: 6,
    nullable: true,
    transformer: bigintTransformer,
  })
  longitude!: number | null;
}
