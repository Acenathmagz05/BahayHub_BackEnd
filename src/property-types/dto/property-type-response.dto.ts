import { ApiProperty } from '@nestjs/swagger';

export class PropertyTypeResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'House & Lot' })
  name!: string;

  @ApiProperty({
    example: 'house-lot',
    description: 'Stable key the front-end filters by (type=house-lot)',
  })
  key!: string;
}
