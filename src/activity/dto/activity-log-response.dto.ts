import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ActivityLogResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiPropertyOptional({ example: 3, nullable: true })
  actorId!: number | null;

  @ApiProperty({ example: 'listings' })
  category!: string;

  @ApiProperty({ example: 'listing.published' })
  action!: string;

  @ApiProperty({ example: 'Admin published "Uptown Butuan 2BR Condominium"' })
  message!: string;

  @ApiPropertyOptional({ example: '/admin?tab=listing-review', nullable: true })
  link!: string | null;

  @ApiProperty({ example: '2026-12-08T03:00:00.000Z' })
  createdAt!: Date;
}
