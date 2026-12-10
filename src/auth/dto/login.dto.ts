import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Role } from '../../common';

export class LoginDto {
  @ApiProperty({ example: 'client@bahayhub.test', maxLength: 150 })
  @IsEmail()
  @MaxLength(150)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email!: string;

  @ApiProperty({ example: 'client123', maxLength: 72 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password!: string;

  @ApiPropertyOptional({
    enum: Role,
    description:
      'The sign-in tab the user chose. When it does not match the account, login fails with 403 ROLE_MISMATCH-style details.',
  })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;
}

export class RefreshDto {
  @ApiPropertyOptional({
    description:
      'Only when REFRESH_TOKEN_TRANSPORT=body: the refresh token from the last login or refresh',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  refreshToken?: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'client@bahayhub.test' })
  @IsEmail()
  @MaxLength(150)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email!: string;
}
