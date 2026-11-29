import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  APPOINTMENT_STATUS_IDS,
  type AppointmentStatusName,
} from '../../appointment-statuses';

const APPOINTMENT_STATUS_NAMES = Object.keys(
  APPOINTMENT_STATUS_IDS,
) as AppointmentStatusName[];

export class UpdateAppointmentDto {
  @ApiPropertyOptional({
    example: '2026-12-06T06:30:00.000Z',
    description:
      'ISO 8601 timestamp in the future, within 60 days, 08:00-18:00 Asia/Manila, 30-min intervals',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  scheduledAt?: string;

  @ApiPropertyOptional({
    enum: APPOINTMENT_STATUS_NAMES,
    example: 'confirmed',
  })
  @IsOptional()
  @IsIn(APPOINTMENT_STATUS_NAMES, {
    message: `status must be one of: ${APPOINTMENT_STATUS_NAMES.join(', ')}`,
  })
  status?: AppointmentStatusName;

  @ApiPropertyOptional({
    example: 'Updated viewing notes.',
    maxLength: 1000,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}
