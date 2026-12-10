import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class QueryAgentsDto {
  @ApiPropertyOptional({ example: 1, minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 12, minimum: 1, maximum: 50, default: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @ApiPropertyOptional({ example: 'Libertad', description: 'Name or area served' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  verifiedOnly?: boolean;

  @ApiPropertyOptional({ enum: ['recommended', 'rating', 'listings', 'name'] })
  @IsOptional()
  @IsIn(['recommended', 'rating', 'listings', 'name'])
  sort?: 'recommended' | 'rating' | 'listings' | 'name';
}

export class AgentReviewSummaryDto {
  @ApiProperty({ example: 4 })
  id!: number;

  @ApiProperty({ example: 'Ramon T.' })
  author!: string;

  @ApiProperty({ example: 5 })
  rating!: number;

  @ApiProperty({ example: 'Knows Libertad very well.' })
  text!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Bought a condo' })
  deal!: string | null;

  @ApiProperty({ example: '2026-11-05' })
  date!: string;
}

/**
 * Public agent card and profile. Never includes email, phone, PRC license
 * number, TIN or documents.
 */
export class AgentResponseDto {
  @ApiProperty({ example: 2 })
  id!: number;

  @ApiProperty({ example: 'anthony-adlawon' })
  slug!: string;

  @ApiProperty({ example: 'Anthony' })
  firstName!: string;

  @ApiProperty({ example: 'Adlawon' })
  lastName!: string;

  @ApiProperty({ example: 'Anthony Adlawon' })
  name!: string;

  @ApiProperty({ example: 'AA' })
  initials!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  photoUrl!: string | null;

  @ApiProperty({ example: 'Real Estate Broker · Butuan City' })
  title!: string;

  @ApiProperty({ example: 'Real Estate Broker serving Libertad...' })
  about!: string;

  @ApiProperty({ example: true })
  prcVerified!: boolean;

  @ApiProperty({ example: 'Real Estate Broker', description: 'Real Estate Broker, Salesperson or Agent' })
  licenseType!: string;

  @ApiProperty({ example: 8 })
  yearsExperience!: number;

  @ApiProperty({ type: [String], example: ['Libertad', 'Villa Kananga'] })
  areasServed!: string[];

  @ApiProperty({ example: 6 })
  activeListings!: number;

  @ApiProperty({ example: 2, description: 'Paid deal records' })
  closedDeals!: number;

  @ApiProperty({ example: 4.7 })
  rating!: number;

  @ApiProperty({ example: 3 })
  reviewCount!: number;

  @ApiPropertyOptional({
    description: 'Detail route only: count per star, 5 to 1',
    example: [{ stars: 5, count: 2 }],
  })
  ratingBars?: Array<{ stars: number; count: number }>;

  @ApiPropertyOptional({ type: [AgentReviewSummaryDto], description: 'Detail route only' })
  reviews?: AgentReviewSummaryDto[];
}
