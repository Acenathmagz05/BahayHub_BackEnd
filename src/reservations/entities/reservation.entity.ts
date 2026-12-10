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
import { Appointment } from '../../appointments/entities/appointment.entity';
import { bigintTransformer } from '../../common';
import { Property } from '../../properties/entities/property.entity';
import { User } from '../../users/entities/user.entity';
import { ReservationStatus } from '../enums/reservation-status.enum';

/**
 * One row per reservation request (audit log; rows are never deleted).
 * After creation only status, decided_by, decided_at, decision_note and
 * updated_at change. No payment data is stored.
 */
@Entity({ name: 'reservations_logs' })
export class Reservation {
  @PrimaryColumn({ type: 'bigint', transformer: bigintTransformer })
  @Generated('increment')
  id!: number;

  @Column({ name: 'client_id', type: 'bigint', transformer: bigintTransformer })
  clientId!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'client_id' })
  client!: User;

  @Column({
    name: 'property_id',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  propertyId!: number;

  @ManyToOne(() => Property, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'property_id' })
  property!: Property;

  @Column({
    name: 'appointment_id',
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  appointmentId!: number | null;

  @ManyToOne(() => Appointment, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'appointment_id' })
  appointment!: Appointment | null;

  @Column({
    type: 'enum',
    enum: ReservationStatus,
    enumName: 'reservation_status',
    default: ReservationStatus.PENDING,
  })
  status!: ReservationStatus;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note!: string | null;

  @Column({
    name: 'decided_by',
    type: 'bigint',
    nullable: true,
    transformer: bigintTransformer,
  })
  decidedBy!: number | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'decided_by' })
  decider!: User | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt!: Date | null;

  @Column({
    name: 'decision_note',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  decisionNote!: string | null;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
