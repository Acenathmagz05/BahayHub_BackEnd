import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateAppointmentDto {
  @ApiProperty({
    example: '2026-12-05T02:00:00.000Z',
    description:
      'ISO 8601 timestamp in the future, within 60 days, 08:00-18:00 Asia/Manila, 30-min intervals',
  })
  @IsISO8601({ strict: true })
  scheduledAt!: string;

  @ApiPropertyOptional({
    example: 'Prefer morning viewing if possible.',
    maxLength: 1000,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
