import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  Equals,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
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
}
