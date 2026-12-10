import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ListingType,
  PropertySort,
  PropertyStatus,
  TurnoverStage,
} from '../enums/property.enum';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const toBoolean = ({ value }: { value: unknown }): unknown =>
  value === 'true' || value === true
    ? true
    : value === 'false' || value === false
      ? false
      : value;

const STATUS_LIST = new RegExp(
  `^(${Object.values(PropertyStatus).join('|')})(,(${Object.values(PropertyStatus).join('|')}))*$`,
);
const STAGE_LIST = new RegExp(
  `^(${Object.values(TurnoverStage).join('|')})(,(${Object.values(TurnoverStage).join('|')}))*$`,
);

/**
 * GET /properties filters. Every Browse, For Rent and Commercial control maps
 * to one parameter (docs/FRONTEND_INTEGRATION.md has the full mapping).
 */
export class QueryPropertiesDto {
  @ApiPropertyOptional({ example: 1, minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 6, minimum: 1, maximum: 50, default: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @ApiPropertyOptional({
    example: 'pool',
    maxLength: 150,
    description: 'Searches title, description, location, street, type and amenities',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  q?: string;

  @ApiPropertyOptional({ enum: ListingType })
  @IsOptional()
  @IsEnum(ListingType)
  listingType?: ListingType;

  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  typeId?: number;

  @ApiPropertyOptional({
    example: 'commercial',
    description:
      'Property type key (house-lot, condominium, townhouse, commercial) or exact name ("Commercial / Office")',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  type?: string;

  @ApiPropertyOptional({
    example: 'Baan Riverside',
    description: 'Display location as shown on cards (front-end "Location")',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  location?: string;

  @ApiPropertyOptional({ example: 'Libertad', maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  barangay?: string;

  @ApiPropertyOptional({ example: 1000000, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ example: 5000000, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({
    example: 2,
    minimum: 0,
    maximum: 50,
    description: 'Minimum bedrooms. Studio = bedrooms=0&maxBedrooms=0',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  bedrooms?: number;

  @ApiPropertyOptional({
    example: 2,
    minimum: 0,
    maximum: 50,
    description: 'Maximum bedrooms (exact count: bedrooms=2&maxBedrooms=2)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  maxBedrooms?: number;

  @ApiPropertyOptional({ example: 1, minimum: 0, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  bathrooms?: number;

  @ApiPropertyOptional({ example: 50, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minFloorArea?: number;

  @ApiPropertyOptional({ example: 200, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  maxFloorArea?: number;

  @ApiPropertyOptional({
    example: 'pre_selling,ready_for_occupancy',
    description: 'One or more turnover stages, comma-separated',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(STAGE_LIST, {
    message: `turnoverStage must be a comma-separated list of: ${Object.values(TurnoverStage).join(', ')}`,
  })
  turnoverStage?: string;

  @ApiPropertyOptional({
    example: 100,
    minimum: 0,
    description: 'Max Monthly HOA Dues per sqm (listings without HOA dues match)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  maxHoaPerSqm?: number;

  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  developmentId?: number;

  @ApiPropertyOptional({
    example: true,
    description: 'Only units of new developments (New Developments page)',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isNewDevelopment?: boolean;

  @ApiPropertyOptional({ example: 2, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  agentId?: number;

  @ApiPropertyOptional({
    example: '1,2,3',
    description: 'Comma-separated amenity IDs (listing must have all)',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  amenityIds?: string;

  @ApiPropertyOptional({
    example: 'available,reserved',
    default: 'available,reserved',
    description: 'One or more statuses, comma-separated',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(STATUS_LIST, {
    message: `status must be a comma-separated list of: ${Object.values(PropertyStatus).join(', ')}`,
  })
  status?: string;

  @ApiPropertyOptional({ enum: PropertySort, default: PropertySort.NEWEST })
  @IsOptional()
  @IsEnum(PropertySort)
  sort?: PropertySort;
}

export class QueryReviewQueueDto {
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
    enum: ['draft', 'awaiting_review', 'published', 'needs_revision', 'rejected'],
    default: 'awaiting_review',
  })
  @IsOptional()
  @IsIn(['draft', 'awaiting_review', 'published', 'needs_revision', 'rejected'])
  moderationStatus?: string;
}
