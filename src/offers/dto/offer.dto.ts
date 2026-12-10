import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { OfferStatus } from '../entities/offer.entity';

const clean = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.replace(/<[^>]*>/g, '').trim() : value;

export class CreateOfferDto {
  @ApiProperty({ example: 14800000 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(999999999999.99)
  offeredAmount!: number;

  @ApiPropertyOptional({ example: 'Pag-IBIG financing, 20% down payment', maxLength: 500 })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(500)
  terms?: string;

  @ApiPropertyOptional({ example: 'Can place a reservation within the week', maxLength: 120 })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(120)
  depositNote?: string;
}

export const OFFER_TARGETS = [
  OfferStatus.COUNTERED,
  OfferStatus.ACCEPTED,
  OfferStatus.DECLINED,
  OfferStatus.WITHDRAWN,
] as const;

/**
 * Agent (owner) or admin: counter, accept or decline a pending offer.
 * Buyer: withdraw a pending or countered offer, or accept a counter-offer.
 */
export class UpdateOfferDto {
  @ApiProperty({ enum: OFFER_TARGETS })
  @IsIn(OFFER_TARGETS)
  status!: (typeof OFFER_TARGETS)[number];

  @ApiPropertyOptional({ example: 15200000, description: 'Required when countering' })
  @ValidateIf((o: UpdateOfferDto) => o.status === OfferStatus.COUNTERED)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  counterAmount?: number;

  @ApiPropertyOptional({ example: 'Owner accepts if closing is before March.', maxLength: 255 })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(255)
  agentNote?: string;
}

export class QueryOffersDto {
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

  @ApiPropertyOptional({ enum: OfferStatus })
  @IsOptional()
  @IsEnum(OfferStatus)
  status?: OfferStatus;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  propertyId?: number;
}

export class OfferResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 3 })
  propertyId!: number;

  @ApiProperty()
  property!: { id: number; title: string; slug: string; price: number; agentId: number; agentName: string };

  @ApiProperty({ example: 9 })
  buyerId!: number;

  @ApiProperty()
  buyer!: { id: number; name: string; phone?: string | null };

  @ApiProperty({ example: 14800000 })
  offeredAmount!: number;

  @ApiPropertyOptional({ type: Number, nullable: true })
  counterAmount!: number | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  terms!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  depositNote!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  agentNote!: string | null;

  @ApiProperty({ enum: OfferStatus })
  status!: OfferStatus;

  @ApiPropertyOptional({ type: String, nullable: true })
  decidedAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
