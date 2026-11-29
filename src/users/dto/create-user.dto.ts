import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Role as RoleName } from '../../common';
import {
  NAME_REGEX,
  PASSWORD_REGEX,
  PHONE_REGEX,
  trimAndLowercaseString,
  trimString,
} from './user-validation.constants';

export class CreateUserDto {
  @ApiProperty({ example: 'Juan', minLength: 1, maxLength: 60 })
  @Transform(trimString)
  @IsString()
  @Length(1, 60)
  @Matches(NAME_REGEX, {
    message:
      'firstName may only contain letters, spaces, hyphens, periods, and ñ',
  })
  firstName!: string;

  @ApiProperty({ example: 'Dela Cruz', minLength: 1, maxLength: 60 })
  @Transform(trimString)
  @IsString()
  @Length(1, 60)
  @Matches(NAME_REGEX, {
    message:
      'lastName may only contain letters, spaces, hyphens, periods, and ñ',
  })
  lastName!: string;

  @ApiProperty({ example: 'agent@bahayhub.ph', maxLength: 150 })
  @Transform(trimAndLowercaseString)
  @IsEmail()
  @MaxLength(150)
  email!: string;

  @ApiProperty({ example: 'StrongPass123', minLength: 8, maxLength: 72 })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(PASSWORD_REGEX, {
    message:
      'password must contain at least one uppercase letter, one lowercase letter, and one digit',
  })
  password!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '09171234567',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(PHONE_REGEX, {
    message: 'phone must match 09XXXXXXXXX or +639XXXXXXXXX',
  })
  phone?: string | null;

  @ApiProperty({
    enum: [RoleName.AGENT, RoleName.ADMIN],
    example: RoleName.AGENT,
  })
  @IsIn([RoleName.AGENT, RoleName.ADMIN])
  roleName!: RoleName.AGENT | RoleName.ADMIN;
}
