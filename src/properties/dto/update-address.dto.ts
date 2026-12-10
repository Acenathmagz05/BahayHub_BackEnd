import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  Equals,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  IsNumber as IsCoordinate,
  Max as MaxCoordinate,
  Min as MinCoordinate,
} from 'class-validator';
import { IsButuanBarangay } from '../../meta';

export class UpdateAddressDto {
  @ApiPropertyOptional({
    example: '456 Montilla Blvd',
    minLength: 3,
    maxLength: 255,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  street?: string;

  @ApiPropertyOptional({ example: 'Ampayon', maxLength: 100 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsButuanBarangay()
  barangay?: string;

  @ApiPropertyOptional({ example: 'Butuan City' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Equals('Butuan City', { message: 'city must be Butuan City' })
  city?: string;

  @ApiPropertyOptional({ example: 'Agusan del Norte' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Equals('Agusan del Norte', {
    message: 'province must be Agusan del Norte',
  })
  province?: string;

  @ApiPropertyOptional({ example: '8600', maxLength: 20 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  postalCode?: string;

  @ApiPropertyOptional({ example: 'Philippines', maxLength: 100 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  country?: string;

  @ApiPropertyOptional({
    example: 'Baan Riverside',
    maxLength: 100,
    description:
      'Display location for cards and the Location filter (defaults to the barangay without "Pob.")',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  locality?: string;

  @ApiPropertyOptional({ example: 8.9475, description: 'Map pin latitude (send with longitude)' })
  @IsOptional()
  @IsCoordinate({ maxDecimalPlaces: 6 })
  @MinCoordinate(-90)
  @MaxCoordinate(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 125.5406, description: 'Map pin longitude (send with latitude)' })
  @IsOptional()
  @IsCoordinate({ maxDecimalPlaces: 6 })
  @MinCoordinate(-180)
  @MaxCoordinate(180)
  longitude?: number;
}
