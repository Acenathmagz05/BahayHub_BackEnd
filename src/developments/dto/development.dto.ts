import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  IsUrl,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CreateAddressDto } from '../../properties/dto/create-address.dto';
import { UpdateAddressDto } from '../../properties/dto/update-address.dto';
import { TurnoverStage } from '../../properties/enums/property.enum';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const PROJECT_STAGES = [
  TurnoverStage.PRE_SELLING,
  TurnoverStage.READY_FOR_OCCUPANCY,
] as const;

export class CreateDevelopmentDto {
  @ApiProperty({ example: 'Baan Riverside Residences' })
  @Transform(trim)
  @IsString()
  @Length(3, 150)
  name!: string;

  @ApiProperty({ example: 'Mindanao Homes Corp.' })
  @Transform(trim)
  @IsString()
  @Length(2, 150)
  developerName!: string;

  @ApiProperty({ example: 'Master-planned subdivision' })
  @Transform(trim)
  @IsString()
  @Length(2, 60)
  projectType!: string;

  @ApiProperty({ enum: PROJECT_STAGES })
  @IsIn(PROJECT_STAGES)
  stage!: TurnoverStage;

  @ApiPropertyOptional({ example: 3200000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  priceFrom?: number | null;

  @ApiProperty({ example: 240 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  unitsTotal!: number;

  @ApiPropertyOptional({ example: 'Phase 2' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  phaseLabel?: string | null;

  @ApiPropertyOptional({ example: 'Q4 2026' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(30)
  completionLabel?: string | null;

  @ApiPropertyOptional({ example: 'Guarded entrance, Clubhouse and pool' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  highlights?: string | null;

  @ApiPropertyOptional({ example: 'A master-planned riverside community...' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional({ example: 'https://res.cloudinary.com/.../project.jpg' })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  imageUrl?: string | null;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiProperty({ type: CreateAddressDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => CreateAddressDto)
  address!: CreateAddressDto;
}

export class UpdateDevelopmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(3, 150)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 150)
  developerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 60)
  projectType?: string;

  @ApiPropertyOptional({ enum: PROJECT_STAGES })
  @IsOptional()
  @IsIn(PROJECT_STAGES)
  stage?: TurnoverStage;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  priceFrom?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  unitsTotal?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  phaseLabel?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(30)
  completionLabel?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  highlights?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  imageUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({ type: UpdateAddressDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => UpdateAddressDto)
  address?: UpdateAddressDto;
}

export class QueryDevelopmentsDto {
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

  @ApiPropertyOptional({ enum: PROJECT_STAGES })
  @IsOptional()
  @IsIn(PROJECT_STAGES)
  stage?: TurnoverStage;
}

export class DevelopmentResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'baan-riverside-residences' })
  slug!: string;

  @ApiProperty({ example: 'Baan Riverside Residences' })
  name!: string;

  @ApiProperty({ example: 'Mindanao Homes Corp.' })
  developerName!: string;

  @ApiProperty({ example: 'Master-planned subdivision' })
  projectType!: string;

  @ApiProperty({ enum: TurnoverStage })
  stage!: TurnoverStage;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 3200000 })
  priceFrom!: number | null;

  @ApiProperty({ example: 240 })
  unitsTotal!: number;

  @ApiPropertyOptional({ type: String, nullable: true })
  phaseLabel!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  completionLabel!: string | null;

  @ApiProperty({ type: [String], example: ['Guarded entrance', 'Clubhouse and pool'] })
  highlights!: string[];

  @ApiPropertyOptional({ type: String, nullable: true })
  description!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  imageUrl!: string | null;

  @ApiProperty({ example: true })
  featured!: boolean;

  @ApiProperty({ example: 'Baan Riverside' })
  location!: string;

  @ApiProperty()
  address!: {
    street: string;
    barangay: string | null;
    locality: string | null;
    city: string;
  };

  @ApiProperty({ example: 2, description: 'Published listings linked to this project' })
  listedUnits!: number;
}

export class DevelopmentsSummaryDto {
  @ApiProperty({ example: 3 })
  projects!: number;

  @ApiProperty({ example: 740 })
  totalUnits!: number;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 1100000 })
  startingPrice!: number | null;

  @ApiProperty({ example: 1 })
  readyForOccupancy!: number;
}
