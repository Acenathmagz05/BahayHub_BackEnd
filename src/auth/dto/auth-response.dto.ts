import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role, UserStatus } from '../../common';

export class AuthUserDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 3 })
  roleId!: number;

  @ApiProperty({ enum: Role, example: Role.CLIENT })
  role!: Role;

  @ApiProperty({ example: 'Maria' })
  firstName!: string;

  @ApiProperty({ example: 'Santos' })
  lastName!: string;

  @ApiProperty({ example: 'Maria Santos', description: 'firstName + lastName' })
  name!: string;

  @ApiProperty({ example: 'client@bahayhub.test' })
  email!: string;

  @ApiPropertyOptional({ example: '09171234567', nullable: true })
  phone!: string | null;

  @ApiProperty({
    enum: UserStatus,
    example: UserStatus.ACTIVE,
    description:
      'pending = agent application under review (limited workspace: view status only)',
  })
  status!: UserStatus;

  @ApiProperty({ example: false, description: 'Agents: PRC license verified by an admin' })
  prcVerified!: boolean;

  @ApiPropertyOptional({ nullable: true })
  photoUrl!: string | null;

  @ApiPropertyOptional({ nullable: true })
  title!: string | null;

  @ApiPropertyOptional({ nullable: true })
  about!: string | null;

  @ApiProperty({ example: '2026-12-01T00:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-12-01T00:00:00.000Z' })
  updatedAt!: Date;
}

export class AuthResponseDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIs...' })
  accessToken!: string;

  @ApiProperty({ example: 900, description: 'Access token lifetime in seconds' })
  expiresIn!: number;

  @ApiPropertyOptional({
    description:
      'Only when REFRESH_TOKEN_TRANSPORT=body. Keep in sessionStorage and send to POST /auth/refresh.',
  })
  refreshToken?: string;

  @ApiProperty({ type: AuthUserDto })
  user!: AuthUserDto;
}

export class RegisterResponseDto {
  @ApiProperty({ type: AuthUserDto })
  user!: AuthUserDto;

  @ApiProperty({
    example: false,
    description: 'true for agents: an admin must approve the application',
  })
  requiresApproval!: boolean;

  @ApiProperty({
    example: 'Account created. Please sign in to continue.',
  })
  message!: string;
}

export class LogoutResponseDto {
  @ApiProperty({ example: true })
  loggedOut!: boolean;
}
