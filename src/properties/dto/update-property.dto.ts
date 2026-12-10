import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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
import { stripHtmlTags } from './create-property.dto';
import { UpdateAddressDto } from './update-address.dto';

export class UpdatePropertyDto {
  @ApiPropertyOptional({
    example: 'Updated 3BR House and Lot in Libertad',
    minLength: 5,
    maxLength: 150,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(5)
  @MaxLength(150)
  title?: string;

  @ApiPropertyOptional({
    example: 'Updated property description.',
    maxLength: 5000,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => stripHtmlTags(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({
    example: 4800000,
    minimum: 0.01,
    maximum: 999999999999.99,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(999999999999.99)
  price?: number;

  @ApiPropertyOptional({
    example: 5000,
    minimum: 0.01,
    nullable: true,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(999999999999.99)
  reservationFee?: number | null;

  @ApiPropertyOptional({ enum: ListingType, example: ListingType.SALE })
  @IsOptional()
  @IsEnum(ListingType)
  listingType?: ListingType;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  typeId?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isNewDevelopment?: boolean;

  @ApiPropertyOptional({ example: 3, minimum: 0, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  bedrooms?: number;

  @ApiPropertyOptional({ example: 2, minimum: 0, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(50)
  bathrooms?: number;

  @ApiPropertyOptional({ example: 130, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(99999999.99)
  floorAreaSqm?: number | null;

  @ApiPropertyOptional({ example: 200, nullable: true })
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

  @ApiPropertyOptional({ type: UpdateAddressDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => UpdateAddressDto)
  address?: UpdateAddressDto;
}
