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

  @ApiProperty({ example: '2026-11-29T07:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-11-29T07:00:00.000Z' })
  updatedAt!: Date;
}

export class ChangePasswordResponseDto {
  @ApiProperty({ example: true })
  passwordChanged!: boolean;
}
