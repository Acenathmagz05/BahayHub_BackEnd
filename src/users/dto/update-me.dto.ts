import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  NAME_REGEX,
  PHONE_REGEX,
  trimString,
} from './user-validation.constants';

export class UpdateMeDto {
  @ApiPropertyOptional({ example: 'Maria', minLength: 1, maxLength: 60 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(1, 60)
  @Matches(NAME_REGEX, {
    message:
      'firstName may only contain letters, spaces, hyphens, periods, and ñ',
  })
  firstName?: string;

  @ApiPropertyOptional({ example: 'Santos', minLength: 1, maxLength: 60 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(1, 60)
  @Matches(NAME_REGEX, {
    message:
      'lastName may only contain letters, spaces, hyphens, periods, and ñ',
  })
  lastName?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '09171234567',
    description: 'Philippine mobile number (09XXXXXXXXX or +639XXXXXXXXX) or null to clear',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(PHONE_REGEX, {
    message: 'phone must match 09XXXXXXXXX or +639XXXXXXXXX',
  })
  phone?: string | null;

  @ApiPropertyOptional({
    example: 'Real Estate Broker · Libertad',
    maxLength: 100,
    nullable: true,
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  title?: string | null;

  @ApiPropertyOptional({
    example: 'Helps families find homes in Libertad and Villa Kananga.',
    maxLength: 1000,
    nullable: true,
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  about?: string | null;
}
