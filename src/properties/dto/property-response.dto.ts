import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AmenityResponseDto } from '../../amenities/dto/amenity-response.dto';
import { PropertyImageResponseDto } from '../../property-images/dto/property-image-response.dto';
import { PropertyTypeResponseDto } from '../../property-types/dto/property-type-response.dto';
import { ListingType, PropertyStatus } from '../enums/property.enum';

export class PropertyAgentResponseDto {
  @ApiProperty({ example: 2 })
  id!: number;

  @ApiProperty({ example: 'Maria' })
  firstName!: string;

  @ApiProperty({ example: 'Santos' })
  lastName!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '09171234567',
    description: 'Included only for authenticated callers',
  })
  phone?: string | null;
}

export class PropertyAddressResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: '123 J.C. Aquino Ave' })
  street!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Libertad' })
  barangay!: string | null;

  @ApiProperty({ example: 'Butuan City' })
  city!: string;

  @ApiProperty({ example: 'Agusan del Norte' })
  province!: string;

  @ApiProperty({ example: '8600' })
  postalCode!: string;

  @ApiProperty({ example: 'Philippines' })
  country!: string;
}

export class PropertyResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 2 })
  agentId!: number;

  @ApiProperty({ example: 1 })
  typeId!: number;

  @ApiProperty({ example: 1 })
  addressId!: number;

  @ApiProperty({ example: 'Modern 3BR House and Lot in Libertad' })
  title!: string;

  @ApiProperty({
    example: 'Spacious family home near schools and commercial centers.',
  })
  description!: string;

  @ApiProperty({ example: 4500000 })
  price!: number;

  @ApiProperty({ type: Number, nullable: true, example: 5000 })
  reservationFee!: number | null;

  @ApiProperty({ enum: ListingType, example: ListingType.SALE })
  listingType!: ListingType;

  @ApiProperty({ enum: PropertyStatus, example: PropertyStatus.AVAILABLE })
  status!: PropertyStatus;

  @ApiProperty({ example: false })
  isNewDevelopment!: boolean;

  @ApiProperty({ example: 3 })
  bedrooms!: number;

  @ApiProperty({ example: 2 })
  bathrooms!: number;

  @ApiProperty({ type: Number, nullable: true, example: 120.5 })
  floorAreaSqm!: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 180 })
  lotAreaSqm!: number | null;

  @ApiProperty({ example: false })
  isFavorite!: boolean;

  @ApiProperty({ type: PropertyAgentResponseDto })
  agent!: PropertyAgentResponseDto;

  @ApiProperty({ type: PropertyTypeResponseDto })
  type!: PropertyTypeResponseDto;

  @ApiProperty({ type: PropertyAddressResponseDto })
  address!: PropertyAddressResponseDto;

  @ApiProperty({ type: [AmenityResponseDto] })
  amenities!: AmenityResponseDto[];

  @ApiProperty({ type: [PropertyImageResponseDto] })
  images!: PropertyImageResponseDto[];

  @ApiProperty({ example: '2026-11-29T08:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-11-29T08:00:00.000Z' })
  updatedAt!: Date;
}
