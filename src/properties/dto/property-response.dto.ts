import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AmenityResponseDto } from '../../amenities/dto/amenity-response.dto';
import { PropertyImageResponseDto } from '../../property-images/dto/property-image-response.dto';
import {
  ListingType,
  ModerationStatus,
  PropertyStatus,
  TurnoverStage,
} from '../enums/property.enum';

export class PropertyAgentResponseDto {
  @ApiProperty({ example: 2 })
  id!: number;

  @ApiProperty({ example: 'Anthony' })
  firstName!: string;

  @ApiProperty({ example: 'Adlawon' })
  lastName!: string;

  @ApiProperty({ example: 'Anthony Adlawon' })
  name!: string;

  @ApiProperty({ example: 'AA' })
  initials!: string;

  @ApiProperty({ example: 'anthony-adlawon', description: 'For /agents/:slug' })
  slug!: string;

  @ApiProperty({
    example: true,
    description: 'true = "PRC Verified"; false = "Contact unverified"',
  })
  prcVerified!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  photoUrl!: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '09171234567',
    description: 'Included only for signed-in callers',
  })
  phone?: string | null;
}

export class PropertyAddressResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: '123 J.C. Aquino Ave' })
  street!: string;

  @ApiPropertyOptional({ example: 'Libertad', nullable: true })
  barangay!: string | null;

  @ApiPropertyOptional({ example: 'Libertad', nullable: true })
  locality!: string | null;

  @ApiProperty({ example: 'Butuan City' })
  city!: string;

  @ApiProperty({ example: 'Agusan del Norte' })
  province!: string;

  @ApiProperty({ example: '8600' })
  postalCode!: string;

  @ApiProperty({ example: 'Philippines' })
  country!: string;

  @ApiPropertyOptional({ example: 8.9475, nullable: true })
  latitude!: number | null;

  @ApiPropertyOptional({ example: 125.5406, nullable: true })
  longitude!: number | null;
}

export class PropertyTypeSummaryDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'House & Lot' })
  name!: string;

  @ApiProperty({ example: 'house-lot' })
  key!: string;
}

export class PropertyDevelopmentSummaryDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'Baan Riverside Residences' })
  name!: string;

  @ApiProperty({ example: 'baan-riverside-residences' })
  slug!: string;
}

export class PropertyResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'modern-tropical-house-with-pool' })
  slug!: string;

  @ApiProperty({ example: 2 })
  agentId!: number;

  @ApiProperty({ example: 1 })
  typeId!: number;

  @ApiProperty({ example: 1 })
  addressId!: number;

  @ApiProperty({ example: 'Modern Tropical House with Pool' })
  title!: string;

  @ApiProperty({ example: 'A two-storey tropical-modern home...' })
  description!: string;

  @ApiProperty({ example: 15500000 })
  price!: number;

  @ApiPropertyOptional({ type: Number, nullable: true })
  reservationFee!: number | null;

  @ApiProperty({ enum: ListingType, example: ListingType.SALE })
  listingType!: ListingType;

  @ApiProperty({ enum: PropertyStatus, example: PropertyStatus.AVAILABLE })
  status!: PropertyStatus;

  @ApiProperty({ example: false })
  isNewDevelopment!: boolean;

  @ApiPropertyOptional({ type: Number, nullable: true })
  developmentId!: number | null;

  @ApiPropertyOptional({ type: PropertyDevelopmentSummaryDto, nullable: true })
  development!: PropertyDevelopmentSummaryDto | null;

  @ApiPropertyOptional({ enum: TurnoverStage, nullable: true })
  turnoverStage!: TurnoverStage | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 95 })
  hoaDuesPerSqm!: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Corner Unit' })
  tagline!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Furnished' })
  badge!: string | null;

  @ApiProperty({ example: 4 })
  bedrooms!: number;

  @ApiProperty({ example: 5 })
  bathrooms!: number;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 450 })
  floorAreaSqm!: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 600 })
  lotAreaSqm!: number | null;

  @ApiProperty({ example: 'Baan Riverside', description: 'Display location' })
  location!: string;

  @ApiProperty({ example: false })
  isFavorite!: boolean;

  @ApiPropertyOptional({
    example: true,
    description:
      'Detail route only: whether to show "Reserve this property" for this viewer',
  })
  canReserve?: boolean;

  @ApiPropertyOptional({
    enum: ModerationStatus,
    description: 'Owner agent and admin only',
  })
  moderationStatus?: ModerationStatus;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Owner agent and admin only' })
  moderationNote?: string | null;

  @ApiPropertyOptional({ example: 120, description: 'Owner agent and admin only' })
  viewCount?: number;

  @ApiPropertyOptional({ example: 3, description: 'Owner agent and admin only' })
  inquiryCount?: number;

  @ApiPropertyOptional({ type: String, nullable: true })
  primaryImageUrl!: string | null;

  @ApiProperty({ type: PropertyAgentResponseDto })
  agent!: PropertyAgentResponseDto;

  @ApiProperty({ type: PropertyTypeSummaryDto })
  type!: PropertyTypeSummaryDto;

  @ApiProperty({ type: PropertyAddressResponseDto })
  address!: PropertyAddressResponseDto;

  @ApiProperty({ type: [AmenityResponseDto] })
  amenities!: AmenityResponseDto[];

  @ApiProperty({ type: [PropertyImageResponseDto] })
  images!: PropertyImageResponseDto[];

  @ApiProperty({ example: '2026-11-29T07:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-11-29T07:00:00.000Z' })
  updatedAt!: Date;
}

export class PropertyStatsResponseDto {
  @ApiProperty({ example: 18, description: 'Published listings, available or reserved' })
  activeListings!: number;

  @ApiProperty({ example: 12 })
  forSale!: number;

  @ApiProperty({ example: 6 })
  forRent!: number;

  @ApiProperty({ example: 11, description: 'Distinct display locations' })
  neighborhoods!: number;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 1850000 })
  startingPrice!: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 14500 })
  startingRent!: number | null;

  @ApiProperty({ example: 4 })
  propertyTypes!: number;

  @ApiProperty({ example: 5 })
  commercialCount!: number;

  @ApiProperty({ example: 3 })
  developments!: number;

  @ApiProperty({ example: 4 })
  verifiedAgents!: number;
}

export class LocationCountDto {
  @ApiProperty({ example: 'Baan Riverside' })
  name!: string;

  @ApiProperty({ example: 3 })
  count!: number;
}
