import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { Role as RoleName, UserStatus } from '../../common';
import {
  NAME_REGEX,
  PHONE_REGEX,
  trimAndLowercaseString,
  trimString,
} from './user-validation.constants';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Juan', minLength: 1, maxLength: 60 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(1, 60)
  @Matches(NAME_REGEX, {
    message:
      'firstName may only contain letters, spaces, hyphens, periods, and ñ',
  })
  firstName?: string;

  @ApiPropertyOptional({ example: 'Dela Cruz', minLength: 1, maxLength: 60 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(1, 60)
  @Matches(NAME_REGEX, {
    message:
      'lastName may only contain letters, spaces, hyphens, periods, and ñ',
  })
  lastName?: string;

  @ApiPropertyOptional({ example: 'updated@bahayhub.ph', maxLength: 150 })
  @IsOptional()
  @Transform(trimAndLowercaseString)
  @IsEmail()
  @MaxLength(150)
  email?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '+639171234567',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(PHONE_REGEX, {
    message: 'phone must match 09XXXXXXXXX or +639XXXXXXXXX',
  })
  phone?: string | null;

  @ApiPropertyOptional({ enum: UserStatus, example: UserStatus.ACTIVE })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional({ enum: RoleName, example: RoleName.AGENT })
  @IsOptional()
  @IsEnum(RoleName)
  roleName?: RoleName;

  @ApiPropertyOptional({
    example: true,
    description:
      'Agents only: true sets verified_at (PRC Verified label), false clears it',
  })
  @IsOptional()
  @IsBoolean()
  verified?: boolean;
}
