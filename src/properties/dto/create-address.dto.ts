import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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

export class CreateAddressDto {
  @ApiProperty({ example: '123 J.C. Aquino Ave', minLength: 3, maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  street!: string;

  @ApiProperty({ example: 'Libertad', maxLength: 100 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsButuanBarangay()
  barangay!: string;

  @ApiPropertyOptional({ example: 'Butuan City', default: 'Butuan City' })
  @Transform(({ value }: { value: unknown }) => {
    if (value === undefined) {
      return 'Butuan City';
    }
    return typeof value === 'string' ? value.trim() : value;
  })
  @IsString()
  @Equals('Butuan City', { message: 'city must be Butuan City' })
  city: string = 'Butuan City';

  @ApiPropertyOptional({
    example: 'Agusan del Norte',
    default: 'Agusan del Norte',
  })
  @Transform(({ value }: { value: unknown }) => {
    if (value === undefined) {
      return 'Agusan del Norte';
    }
    return typeof value === 'string' ? value.trim() : value;
  })
  @IsString()
  @Equals('Agusan del Norte', {
    message: 'province must be Agusan del Norte',
  })
  province: string = 'Agusan del Norte';

  @ApiPropertyOptional({ example: '8600', maxLength: 20, default: '8600' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  postalCode?: string;

  @ApiPropertyOptional({
    example: 'Philippines',
    maxLength: 100,
    default: 'Philippines',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  country?: string;
}
