import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { AppointmentStatusName } from '../../appointment-statuses';

export class AppointmentPropertySummaryDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'Modern House in Libertad' })
  title!: string;

  @ApiProperty({ example: 10 })
  agentId!: number;
}

export class AppointmentClientSummaryDto {
  @ApiProperty({ example: 25 })
  id!: number;

  @ApiProperty({ example: 'Juan' })
  firstName!: string;

  @ApiProperty({ example: 'Dela Cruz' })
  lastName!: string;

  @ApiPropertyOptional({ example: '09171234567', nullable: true })
  phone!: string | null;
}

export class AppointmentResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 1 })
  propertyId!: number;

  @ApiProperty({ example: 25 })
  clientId!: number;

  @ApiProperty({
    enum: ['pending', 'confirmed', 'cancelled', 'completed'],
    example: 'pending',
  })
  status!: AppointmentStatusName;

  @ApiProperty({ example: '2026-12-05T02:00:00.000Z' })
  scheduledAt!: Date;

  @ApiPropertyOptional({
    example: 'Prefer morning viewing if possible.',
    nullable: true,
  })
  notes!: string | null;

  @ApiProperty({ example: '2026-11-29T08:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-11-29T08:00:00.000Z' })
  updatedAt!: Date;

  @ApiPropertyOptional({ type: AppointmentPropertySummaryDto })
  property?: AppointmentPropertySummaryDto;

  @ApiPropertyOptional({ type: AppointmentClientSummaryDto })
  client?: AppointmentClientSummaryDto;
}
