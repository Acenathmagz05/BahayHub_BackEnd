import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';

const clean = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.replace(/<[^>]*>/g, '').trim() : value;

export class WriteReviewDto {
  @ApiProperty({ example: 5, minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiProperty({ example: 'Very honest about the unit and quick to schedule viewings.' })
  @Transform(clean)
  @IsString()
  @Length(5, 1000)
  text!: string;

  @ApiPropertyOptional({ example: 'Rented an apartment', maxLength: 60 })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(60)
  deal?: string;
}

export class ReviewResponseDto {
  @ApiProperty({ example: 4 })
  id!: number;

  @ApiProperty({ example: 2 })
  agentId!: number;

  @ApiProperty({ example: 'Maria S.' })
  author!: string;

  @ApiProperty({ example: 5 })
  rating!: number;

  @ApiProperty()
  text!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  deal!: string | null;

  @ApiProperty({ example: '2026-12-08' })
  date!: string;

  @ApiProperty({ example: true, description: 'Written by the signed-in user' })
  mine!: boolean;
}
