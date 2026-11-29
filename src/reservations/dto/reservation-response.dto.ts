import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ListingType, PropertyStatus } from '../../properties/enums/property.enum';
import { ReservationStatus } from '../enums/reservation-status.enum';

export class ReservationPropertySummaryDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'Modern House in Libertad' })
  title!: string;

  @ApiProperty({ example: 10 })
  agentId!: number;

  @ApiProperty({ enum: ListingType, example: ListingType.SALE })
  listingType!: ListingType;

  @ApiProperty({ enum: PropertyStatus, example: PropertyStatus.AVAILABLE })
  status!: PropertyStatus;
}

export class ReservationClientSummaryDto {
  @ApiProperty({ example: 25 })
  id!: number;

  @ApiProperty({ example: 'Juan' })
  firstName!: string;

  @ApiProperty({ example: 'Dela Cruz' })
  lastName!: string;

  @ApiPropertyOptional({ example: '09171234567', nullable: true })
  phone!: string | null;
}

export class ReservationResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 1 })
  propertyId!: number;

  @ApiProperty({ example: 25 })
  clientId!: number;

  @ApiProperty({
    enum: ReservationStatus,
    example: ReservationStatus.PENDING,
  })
  status!: ReservationStatus;

  @ApiPropertyOptional({
    example: 'Interested in reserving this property.',
    nullable: true,
  })
  notes!: string | null;

  @ApiPropertyOptional({
    example: '2026-11-29T08:00:00.000Z',
    nullable: true,
  })
  confirmedAt!: Date | null;

  @ApiPropertyOptional({
    example: null,
    nullable: true,
  })
  cancelledAt!: Date | null;

  @ApiPropertyOptional({
    example: null,
    nullable: true,
  })
  completedAt!: Date | null;

  @ApiPropertyOptional({
    example: null,
    nullable: true,
  })
  cancelReason!: string | null;

  @ApiProperty({ example: '2026-11-29T08:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-11-29T08:00:00.000Z' })
  updatedAt!: Date;

  @ApiPropertyOptional({ type: ReservationPropertySummaryDto })
  property?: ReservationPropertySummaryDto;

  @ApiPropertyOptional({ type: ReservationClientSummaryDto })
  client?: ReservationClientSummaryDto;
}
