import { ApiProperty } from '@nestjs/swagger';

export class PropertyTypeResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'House and Lot' })
  name!: string;
}
