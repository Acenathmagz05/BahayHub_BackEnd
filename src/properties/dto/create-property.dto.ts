import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ListingType, TurnoverStage } from '../enums/property.enum';
import { CreateAddressDto } from './create-address.dto';

export function stripHtmlTags(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  return value.replace(/<[^>]*>/g, '').trim();
}

export class CreatePropertyDto {
  @ApiProperty({
    example: 'Modern 3BR House and Lot in Libertad',
    minLength: 5,
    maxLength: 150,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(5)
  @MaxLength(150)
  title!: string;

  @ApiProperty({
    example: 'Spacious family home near schools and commercial centers.',
    maxLength: 5000,
  })
  @Transform(({ value }: { value: unknown }) => stripHtmlTags(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  description!: string;

  @ApiProperty({ example: 4500000, minimum: 0.01, maximum: 999999999999.99 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(999999999999.99)
  price!: number;

  @ApiPropertyOptional({
    example: 5000,
    minimum: 0.01,
    nullable: true,
    description: 'Informational reservation fee; must be <= price',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(999999999999.99)
  reservationFee?: number | null;

  @ApiProperty({ enum: ListingType, example: ListingType.SALE })
  @IsEnum(ListingType)
  listingType!: ListingType;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  typeId!: number;

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @IsBoolean()
  isNewDevelopment?: boolean;

  @ApiPropertyOptional({ example: 3, minimum: 0, maximum: 50, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  bedrooms?: number;

  @ApiPropertyOptional({ example: 2, minimum: 0, maximum: 50, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(50)
  bathrooms?: number;

  @ApiPropertyOptional({ example: 120.5, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(99999999.99)
  floorAreaSqm?: number | null;

  @ApiPropertyOptional({ example: 180, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(99999999.99)
  lotAreaSqm?: number | null;

  @ApiPropertyOptional({ example: 1, nullable: true, description: 'New-development project' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  developmentId?: number | null;

  @ApiPropertyOptional({ enum: TurnoverStage, nullable: true })
  @IsOptional()
  @IsEnum(TurnoverStage)
  turnoverStage?: TurnoverStage | null;

  @ApiPropertyOptional({ example: 95, minimum: 0, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999.99)
  hoaDuesPerSqm?: number | null;

  @ApiPropertyOptional({
    example: 'Corner Unit',
    maxLength: 60,
    nullable: true,
    description: 'Card sub-label: lease term, floor, slots, price per sqm...',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(60)
  tagline?: string | null;

  @ApiPropertyOptional({
    example: 'Furnished',
    maxLength: 60,
    nullable: true,
    description: 'Photo badge: furnishing, parking, zone, project stage...',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(60)
  badge?: string | null;

  @ApiProperty({ type: CreateAddressDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => CreateAddressDto)
  address!: CreateAddressDto;

  @ApiPropertyOptional({
    example: 2,
    description: 'Required for admin callers; forbidden for agent callers',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  agentId?: number;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Agents: save without sending to admin review',
  })
  @IsOptional()
  @IsBoolean()
  saveAsDraft?: boolean;
}
