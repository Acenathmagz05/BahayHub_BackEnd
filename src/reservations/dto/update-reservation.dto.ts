import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { ReservationStatus } from '../enums/reservation-status.enum';

const RESERVATION_STATUS_VALUES = Object.values(ReservationStatus);

export class UpdateReservationDto {
  @ApiProperty({
    enum: RESERVATION_STATUS_VALUES,
    example: ReservationStatus.CONFIRMED,
  })
  @IsIn(RESERVATION_STATUS_VALUES, {
    message: `status must be one of: ${RESERVATION_STATUS_VALUES.join(', ')}`,
  })
  status!: ReservationStatus;

  @ApiPropertyOptional({
    example: 'Client paid reservation fee in person.',
    maxLength: 1000,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @ApiPropertyOptional({
    example: 'Client withdrew request.',
    maxLength: 255,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  cancelReason?: string | null;
}
