import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Equals, IsIn, IsString, Matches } from 'class-validator';
import { ID_TYPES } from '../verification.enums';
import { toBoolean } from './agent-application.dto';

/** Client identity check (sign-up step 2 or My Account). */
export class BuyerIdDto {
  @ApiProperty({ example: '09171234567' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[\s-]/g, '') : value,
  )
  @IsString()
  @Matches(/^(\+?63|0)9\d{9}$/, {
    message: 'Use a PH mobile number, for example 09171234567.',
  })
  phone!: string;

  @ApiProperty({ enum: ID_TYPES, example: ID_TYPES[0] })
  @IsIn(ID_TYPES)
  idType!: string;

  @ApiProperty({
    example: '1234-5678-9012',
    description: 'Only the last 4 characters are stored',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[\s-]/g, '') : value,
  )
  @IsString()
  @Matches(/^[A-Za-z0-9]{5,30}$/, {
    message: 'Enter the number shown on your ID.',
  })
  idNumber!: string;

  @ApiProperty({ example: true })
  @Transform(toBoolean)
  @Equals(true, { message: 'Please confirm the consent box.' })
  idConsent!: boolean;
}
