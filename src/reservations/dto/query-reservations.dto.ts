import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ReservationStatus } from '../enums/reservation-status.enum';

const RESERVATION_STATUS_VALUES = Object.values(ReservationStatus);

export class QueryReservationsDto {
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
    enum: RESERVATION_STATUS_VALUES,
    example: ReservationStatus.PENDING,
  })
  @IsOptional()
  @IsIn(RESERVATION_STATUS_VALUES, {
    message: `status must be one of: ${RESERVATION_STATUS_VALUES.join(', ')}`,
  })
  status?: ReservationStatus;

  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  propertyId?: number;
}
