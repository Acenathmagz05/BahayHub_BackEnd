import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { LicenseType } from '../verification.enums';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export const toBoolean = ({ value }: { value: unknown }): unknown =>
  value === 'true' || value === true
    ? true
    : value === 'false' || value === false
      ? false
      : value;

/**
 * License and practice details (sign-up step 2). Sent as multipart form
 * fields together with the document files (step 3). Same rules as the
 * front-end (composables/useValidators.ts, prcErrors).
 */
export class AgentApplicationDto {
  @ApiProperty({ example: '0019442', description: '7-digit PRC license number' })
  @Transform(trim)
  @IsString()
  @Matches(/^\d{7}$/, { message: 'The PRC license number has 7 digits.' })
  prcLicenseNo!: string;

  @ApiProperty({ enum: LicenseType, example: LicenseType.BROKER })
  @IsIn(Object.values(LicenseType))
  licenseType!: LicenseType;

  @ApiProperty({ example: '2027-08-31' })
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'expiryDate must be YYYY-MM-DD' })
  expiryDate!: string;

  @ApiProperty({ example: 6, minimum: 0, maximum: 99 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(99)
  yearsExperience!: number;

  @ApiProperty({ example: 'Ampayon, Libertad, Doongan' })
  @Transform(trim)
  @IsString()
  @Length(3, 255)
  areasServed!: string;

  @ApiPropertyOptional({
    example: 'Anthony Adlawon',
    description: 'Required for a Salesperson',
  })
  @ValidateIf(
    (o: AgentApplicationDto) =>
      o.licenseType === LicenseType.SALESPERSON ||
      o.supervisingBroker !== undefined,
  )
  @Transform(trim)
  @IsString()
  @Length(3, 120, {
    message: 'A salesperson must name the supervising broker.',
  })
  supervisingBroker?: string;

  @ApiProperty({ example: '123-456-789', description: '9 to 12 digits' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[-\s]/g, '') : value,
  )
  @IsString()
  @Matches(/^\d{9,12}$/, { message: 'A TIN has 9 to 12 digits.' })
  tin!: string;

  @ApiProperty({
    example: true,
    description: 'I confirm this is my own license and agree to its review.',
  })
  @Transform(toBoolean)
  @Equals(true, { message: 'Please confirm the consent box.' })
  licenseConsent!: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(toBoolean)
  dataConsent?: boolean;
}
