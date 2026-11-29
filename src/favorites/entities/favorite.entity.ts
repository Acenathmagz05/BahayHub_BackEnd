import {
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { bigintTransformer } from '../../common';
import { Property } from '../../properties/entities/property.entity';
import { User } from '../../users/entities/user.entity';

@Entity({ name: 'favorites' })
export class Favorite {
  @PrimaryColumn({
    name: 'user_id',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  userId!: number;

  @PrimaryColumn({
    name: 'property_id',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  propertyId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @ManyToOne(() => Property, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'property_id' })
  property!: Property;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
