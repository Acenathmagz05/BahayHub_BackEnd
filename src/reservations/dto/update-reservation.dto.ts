import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { ReservationStatus } from '../enums/reservation-status.enum';

export const RESERVATION_TARGETS = [
  ReservationStatus.CONFIRMED,
  ReservationStatus.DECLINED,
  ReservationStatus.CANCELLED,
] as const;

/**
 * Agent (owner) or admin: confirm or decline a pending request.
 * Client: cancel own pending or confirmed request.
 * Agent or admin: cancel a confirmed reservation.
 */
export class UpdateReservationDto {
  @ApiProperty({ enum: RESERVATION_TARGETS, example: ReservationStatus.CONFIRMED })
  @IsIn(RESERVATION_TARGETS, {
    message: `status must be one of: ${RESERVATION_TARGETS.join(', ')}`,
  })
  status!: (typeof RESERVATION_TARGETS)[number];

  @ApiPropertyOptional({
    example: 'Hold until Friday; bring two valid IDs.',
    maxLength: 255,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/<[^>]*>/g, '').trim() : value,
  )
  @IsString()
  @MaxLength(255)
  decisionNote?: string;
}
