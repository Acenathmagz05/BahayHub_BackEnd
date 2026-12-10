import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class NotificationResponseDto {
  @ApiProperty({ example: 41 })
  id!: number;

  @ApiProperty({ example: 'message' })
  type!: string;

  @ApiProperty({ example: 'New message from Maria Santos' })
  title!: string;

  @ApiProperty({ example: 'Saturday morning is great. What time?' })
  body!: string;

  @ApiPropertyOptional({ example: '/agent?tab=messages&t=3', nullable: true })
  link!: string | null;

  @ApiProperty({ example: false })
  read!: boolean;

  @ApiPropertyOptional({ example: null, nullable: true })
  readAt!: Date | null;

  @ApiProperty({ example: '2026-12-08T03:00:00.000Z' })
  createdAt!: Date;
}
