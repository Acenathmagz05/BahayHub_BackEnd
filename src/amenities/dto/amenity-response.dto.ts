import { ApiProperty } from '@nestjs/swagger';

export class AmenityResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'Swimming Pool' })
  name!: string;

  @ApiProperty({ type: String, nullable: true, example: 'waves' })
  icon!: string | null;
}
