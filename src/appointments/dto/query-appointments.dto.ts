import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  APPOINTMENT_STATUS_IDS,
  type AppointmentStatusName,
} from '../../appointment-statuses';

const APPOINTMENT_STATUS_NAMES = Object.keys(
  APPOINTMENT_STATUS_IDS,
) as AppointmentStatusName[];

export class QueryAppointmentsDto {
  @ApiPropertyOptional({ example: 1, minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 12, minimum: 1, maximum: 50, default: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @ApiPropertyOptional({
    enum: APPOINTMENT_STATUS_NAMES,
    example: 'pending',
  })
  @IsOptional()
  @IsIn(APPOINTMENT_STATUS_NAMES, {
    message: `status must be one of: ${APPOINTMENT_STATUS_NAMES.join(', ')}`,
  })
  status?: AppointmentStatusName;

  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  propertyId?: number;
}
