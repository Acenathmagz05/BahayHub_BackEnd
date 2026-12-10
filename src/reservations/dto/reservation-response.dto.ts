import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ListingType, PropertyStatus } from '../../properties/enums/property.enum';
import { ReservationStatus } from '../enums/reservation-status.enum';

export class ReservationPropertySummaryDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'Uptown Butuan 2BR Condominium' })
  title!: string;

  @ApiProperty({ example: 'uptown-butuan-2br-condominium' })
  slug!: string;

  @ApiProperty({ example: 10 })
  agentId!: number;

  @ApiProperty({ enum: ListingType })
  listingType!: ListingType;

  @ApiProperty({ enum: PropertyStatus })
  status!: PropertyStatus;

  @ApiProperty({ example: 3850000 })
  price!: number;
}

export class ReservationPersonSummaryDto {
  @ApiProperty({ example: 25 })
  id!: number;

  @ApiProperty({ example: 'Maria Santos' })
  name!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Client phone: shown to the listing agent and admins only',
  })
  phone?: string | null;
}

export class ReservationResponseDto {
  @ApiProperty({ example: 31 })
  id!: number;

  @ApiProperty({ example: 101 })
  propertyId!: number;

  @ApiProperty({ example: 25 })
  clientId!: number;

  @ApiPropertyOptional({ type: Number, nullable: true })
  appointmentId!: number | null;

  @ApiProperty({ enum: ReservationStatus, example: ReservationStatus.PENDING })
  status!: ReservationStatus;

  @ApiPropertyOptional({ type: String, nullable: true })
  note!: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  decidedBy!: number | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  decidedAt!: Date | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  decisionNote!: string | null;

  @ApiProperty({ example: '2026-12-04T03:10:00.000Z' })
  expiresAt!: Date;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  @ApiPropertyOptional({ type: ReservationPropertySummaryDto })
  property?: ReservationPropertySummaryDto;

  @ApiPropertyOptional({ type: ReservationPersonSummaryDto })
  client?: ReservationPersonSummaryDto;
}
