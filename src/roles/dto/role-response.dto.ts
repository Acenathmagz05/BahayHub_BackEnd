import { ApiProperty } from '@nestjs/swagger';
import { Role as RoleName } from '../../common';

export class RoleResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ enum: RoleName, example: RoleName.CLIENT })
  name!: RoleName;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Standard client user',
  })
  description!: string | null;
}
