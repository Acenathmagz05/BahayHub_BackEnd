import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Equals,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Role } from '../../common';
import {
  NAME_REGEX,
  PASSWORD_MESSAGE,
  PASSWORD_REGEX,
  PHONE_REGEX,
} from '../../users/dto/user-validation.constants';
import { toBoolean } from '../../verification/dto/agent-application.dto';
import { ID_TYPES, LicenseType } from '../../verification/verification.enums';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const isAgent = (o: RegisterDto): boolean => o.role === Role.AGENT;
const hasBuyerId = (o: RegisterDto): boolean =>
  o.role !== Role.AGENT &&
  (o.idNumber !== undefined || o.idType !== undefined);

/**
 * One sign-up request for both account types, sent as JSON or as
 * multipart/form-data (needed when files are attached).
 *
 * Client: account fields, plus optionally the ID check (idType, idNumber,
 *   idConsent, phone + file "idPhoto").
 * Agent: account fields + license fields + files "license", "gov_id",
 *   "resume", "nbi", "photo", "ptr" (required) and "cpd", "org" (optional).
 *   The account starts as "pending" until an admin approves it.
 *
 * Name: send "fullName" (front-end has one field) or firstName + lastName.
 */
export class RegisterDto {
  @ApiPropertyOptional({ enum: [Role.CLIENT, Role.AGENT], default: Role.CLIENT })
  @IsOptional()
  @IsIn([Role.CLIENT, Role.AGENT], {
    message: 'role must be client or agent',
  })
  role?: Role.CLIENT | Role.AGENT;

  @ApiPropertyOptional({ example: 'Maria Santos', maxLength: 121 })
  @ValidateIf((o: RegisterDto) => o.firstName === undefined)
  @Transform(trim)
  @IsString()
  @Length(2, 121, { message: 'Please enter your full name.' })
  @Matches(NAME_REGEX, {
    message: 'fullName may only contain letters, spaces, hyphens, periods, and ñ',
  })
  fullName?: string;

  @ApiPropertyOptional({ example: 'Maria', maxLength: 60 })
  @ValidateIf((o: RegisterDto) => o.fullName === undefined)
  @Transform(trim)
  @IsString()
  @Length(1, 60)
  @Matches(NAME_REGEX, {
    message: 'firstName may only contain letters, spaces, hyphens, periods, and ñ',
  })
  firstName?: string;

  @ApiPropertyOptional({ example: 'Santos', maxLength: 60 })
  @ValidateIf((o: RegisterDto) => o.fullName === undefined)
  @Transform(trim)
  @IsString()
  @Length(1, 60)
  @Matches(NAME_REGEX, {
    message: 'lastName may only contain letters, spaces, hyphens, periods, and ñ',
  })
  lastName?: string;

  @ApiProperty({ example: 'maria@example.com', maxLength: 150 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(150)
  email!: string;

  @ApiProperty({ example: 'client123', minLength: 8, maxLength: 72 })
  @IsString()
  @MinLength(8, { message: 'Use at least 8 characters.' })
  @MaxLength(72)
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  password!: string;

  @ApiPropertyOptional({ example: '09171234567' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[\s-]/g, '') : value,
  )
  @IsString()
  @Matches(PHONE_REGEX, {
    message: 'Use a PH mobile number, for example 09171234567.',
  })
  phone?: string;

  @ApiProperty({ example: true, description: 'Terms and privacy consent' })
  @Transform(toBoolean)
  @Equals(true, { message: 'You need to accept the terms to continue.' })
  acceptTerms!: boolean;

  // ------------------------------------------------ agent application fields

  @ApiPropertyOptional({ example: '0019442', description: 'Agents: 7 digits' })
  @ValidateIf(isAgent)
  @Transform(trim)
  @IsString()
  @Matches(/^\d{7}$/, { message: 'The PRC license number has 7 digits.' })
  prcLicenseNo?: string;

  @ApiPropertyOptional({ enum: LicenseType })
  @ValidateIf(isAgent)
  @IsIn(Object.values(LicenseType))
  licenseType?: LicenseType;

  @ApiPropertyOptional({ example: '2027-08-31' })
  @ValidateIf(isAgent)
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'expiryDate must be YYYY-MM-DD' })
  expiryDate?: string;

  @ApiPropertyOptional({ example: 3, minimum: 0, maximum: 99 })
  @ValidateIf(isAgent)
  @Type(() => Number)
  @IsInt({ message: 'Enter your years of experience (0 to 99).' })
  @Min(0)
  @Max(99)
  yearsExperience?: number;

  @ApiPropertyOptional({ example: 'Ampayon, Libertad, Doongan' })
  @ValidateIf(isAgent)
  @Transform(trim)
  @IsString()
  @Length(3, 255, { message: 'Tell us which areas you serve.' })
  areasServed?: string;

  @ApiPropertyOptional({ example: 'Anthony Adlawon' })
  @ValidateIf(
    (o: RegisterDto) => isAgent(o) && o.licenseType === LicenseType.SALESPERSON,
  )
  @Transform(trim)
  @IsString()
  @Length(3, 120, { message: 'A salesperson must name the supervising broker.' })
  supervisingBroker?: string;

  @ApiPropertyOptional({ example: '123-456-789' })
  @ValidateIf(isAgent)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[-\s]/g, '') : value,
  )
  @IsString()
  @Matches(/^\d{9,12}$/, { message: 'A TIN has 9 to 12 digits.' })
  tin?: string;

  @ApiPropertyOptional({ example: true })
  @ValidateIf(isAgent)
  @Transform(toBoolean)
  @Equals(true, { message: 'Please confirm the consent box.' })
  licenseConsent?: boolean;

  // --------------------------------------------------------- client ID check

  @ApiPropertyOptional({ enum: ID_TYPES })
  @ValidateIf(hasBuyerId)
  @IsIn(ID_TYPES)
  idType?: string;

  @ApiPropertyOptional({ example: '1234-5678-9012' })
  @ValidateIf(hasBuyerId)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[\s-]/g, '') : value,
  )
  @IsString()
  @Matches(/^[A-Za-z0-9]{5,30}$/, {
    message: 'Enter the number shown on your ID.',
  })
  idNumber?: string;

  @ApiPropertyOptional({ example: true })
  @ValidateIf(hasBuyerId)
  @Transform(toBoolean)
  @Equals(true, { message: 'Please confirm the consent box.' })
  idConsent?: boolean;
}
