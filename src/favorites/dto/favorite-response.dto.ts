import { ApiProperty } from '@nestjs/swagger';

export class FavoriteResponseDto {
  @ApiProperty({ example: 3 })
  userId!: number;

  @ApiProperty({ example: 1 })
  propertyId!: number;

  @ApiProperty({ example: '2026-11-29T08:00:00.000Z' })
  createdAt!: Date;
}
