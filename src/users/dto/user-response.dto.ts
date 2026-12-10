import { ApiProperty } from '@nestjs/swagger';
import { UserStatus } from '../../common';
import { RoleResponseDto } from '../../roles/dto/role-response.dto';

export class UserResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 3 })
  roleId!: number;

  @ApiProperty({ type: RoleResponseDto })
  role!: RoleResponseDto;

  @ApiProperty({ example: 'Juan' })
  firstName!: string;

  @ApiProperty({ example: 'Dela Cruz' })
  lastName!: string;

  @ApiProperty({ example: 'juan.delacruz@example.com' })
  email!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '09171234567',
  })
  phone!: string | null;

  @ApiProperty({ enum: UserStatus, example: UserStatus.ACTIVE })
  status!: UserStatus;

  @ApiProperty({ example: 'Juan Dela Cruz' })
  name!: string;

  @ApiProperty({ example: false, description: 'Agents: verified by an admin' })
  prcVerified!: boolean;

  @ApiProperty({ type: String, nullable: true })
  verifiedAt!: Date | null;

  @ApiProperty({ type: String, nullable: true })
  photoUrl!: string | null;

  @ApiProperty({ type: String, nullable: true })
  title!: string | null;

  @ApiProperty({ type: String, nullable: true })
  about!: string | null;

  @ApiProperty({ example: '2026-11-29T07:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-11-29T07:00:00.000Z' })
  updatedAt!: Date;
}

export class ResetPasswordResponseDto {
  @ApiProperty({
    example: 'k7Q2m9Xa4p',
    description: 'Shown once. Give it to the user, who should change it after signing in.',
  })
  temporaryPassword!: string;
}

export class ChangePasswordResponseDto {
  @ApiProperty({ example: true })
  passwordChanged!: boolean;
}
