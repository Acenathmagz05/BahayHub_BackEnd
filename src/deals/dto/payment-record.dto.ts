import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { DealType, PaymentRecordStatus } from '../entities/payment-record.entity';

const clean = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.replace(/<[^>]*>/g, '').trim() : value;

/**
 * A deal typed in by an agent or admin. Display-only: no money moves.
 * Sale: amount is the sale price. Rent: amount = monthlyRent x leaseMonths.
 * Commission is computed by the server (COMMISSION_RATE, default 10%).
 */
export class CreatePaymentRecordDto {
  @ApiProperty({ example: '2026-11-10' })
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'recordDate must be YYYY-MM-DD' })
  recordDate!: string;

  @ApiProperty({ enum: DealType })
  @IsEnum(DealType)
  dealType!: DealType;

  @ApiProperty({ example: 'M. Dela Cruz' })
  @Transform(clean)
  @IsString()
  @Length(2, 120)
  clientName!: string;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  propertyId?: number;

  @ApiProperty({ example: 'House and Lot' })
  @Transform(clean)
  @IsString()
  @Length(2, 150)
  propertyTitle!: string;

  @ApiProperty({ example: 'Villa Kananga' })
  @Transform(clean)
  @IsString()
  @Length(2, 120)
  location!: string;

  @ApiPropertyOptional({ example: 3, description: 'Admin only; agents record their own deals' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  agentId?: number;

  @ApiPropertyOptional({ example: 6400000, description: 'Required for sales' })
  @ValidateIf((o: CreatePaymentRecordDto) => o.dealType === DealType.SALE)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(999999999999.99)
  amount?: number;

  @ApiPropertyOptional({ example: 15000, description: 'Required for rentals' })
  @ValidateIf((o: CreatePaymentRecordDto) => o.dealType === DealType.RENT)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  monthlyRent?: number;

  @ApiPropertyOptional({ example: 12, description: 'Required for rentals (1-120)' })
  @ValidateIf((o: CreatePaymentRecordDto) => o.dealType === DealType.RENT)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(120)
  leaseMonths?: number;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(255)
  notes?: string;
}

export class UpdatePaymentRecordDto {
  @ApiPropertyOptional({ enum: PaymentRecordStatus })
  @IsOptional()
  @IsEnum(PaymentRecordStatus)
  status?: PaymentRecordStatus;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(255)
  notes?: string;

  @ApiPropertyOptional({ example: '2026-11-10' })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  recordDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @Length(2, 120)
  clientName?: string;
}

export class QueryPaymentRecordsDto {
  @ApiPropertyOptional({ example: 1, minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20, minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: PaymentRecordStatus })
  @IsOptional()
  @IsEnum(PaymentRecordStatus)
  status?: PaymentRecordStatus;

  @ApiPropertyOptional({ enum: DealType })
  @IsOptional()
  @IsEnum(DealType)
  dealType?: DealType;

  @ApiPropertyOptional({ example: 3, description: 'Admin only' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  agentId?: number;

  @ApiPropertyOptional({ example: '2026-10-01' })
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;
}

export class PaymentRecordResponseDto {
  @ApiProperty({ example: 8 })
  id!: number;

  @ApiProperty({ example: 'PAY-0008' })
  reference!: string;

  @ApiProperty({ example: '2026-11-10' })
  recordDate!: string;

  @ApiProperty({ enum: DealType })
  dealType!: DealType;

  @ApiProperty({ example: 'M. Dela Cruz' })
  clientName!: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  propertyId!: number | null;

  @ApiProperty({ example: 'House and Lot' })
  propertyTitle!: string;

  @ApiProperty({ example: 'Villa Kananga' })
  location!: string;

  @ApiProperty({ example: 3 })
  agentId!: number;

  @ApiProperty({ example: 'Anthony Adlawon' })
  agentName!: string;

  @ApiProperty({ example: 6400000 })
  amount!: number;

  @ApiPropertyOptional({ type: Number, nullable: true })
  monthlyRent!: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  leaseMonths!: number | null;

  @ApiProperty({ example: 640000 })
  commission!: number;

  @ApiProperty({ enum: PaymentRecordStatus })
  status!: PaymentRecordStatus;

  @ApiPropertyOptional({ type: String, nullable: true })
  notes!: string | null;

  @ApiProperty({ example: true, description: 'Demo record; no real money moved' })
  isDemo!: boolean;

  @ApiProperty()
  createdAt!: Date;
}

export class DealTotalsDto {
  @ApiProperty() count!: number;
  @ApiProperty() paidAmount!: number;
  @ApiProperty() earned!: number;
  @ApiProperty() pendingAmount!: number;
  @ApiProperty() pendingCommission!: number;
  @ApiProperty() paidCount!: number;
  @ApiProperty() pendingCount!: number;
}

export class DealSummaryDto {
  @ApiProperty({ type: DealTotalsDto })
  all!: DealTotalsDto;

  @ApiProperty({ type: DealTotalsDto })
  sale!: DealTotalsDto;

  @ApiProperty({ type: DealTotalsDto })
  rent!: DealTotalsDto;

  @ApiProperty({ example: 0.1 })
  commissionRate!: number;

  @ApiProperty({
    description: 'Paid sales per week, last 8 weeks, oldest first',
    example: [{ weekStart: '2026-10-19', amount: 4750000 }],
  })
  weekly!: Array<{ weekStart: string; amount: number; count: number }>;

  @ApiProperty({
    description: 'Commission earned per agent (admin: all agents; agent: self)',
  })
  byAgent!: Array<{
    agentId: number;
    agentName: string;
    paidCount: number;
    paidAmount: number;
    earned: number;
    pendingCommission: number;
  }>;
}
