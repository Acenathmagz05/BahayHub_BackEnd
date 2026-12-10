import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AgentDocumentResponseDto {
  @ApiProperty({ example: 4 })
  id!: number;

  @ApiProperty({ example: 'gov_id' })
  kind!: string;

  @ApiProperty({ example: 'Government-issued ID' })
  label!: string;

  @ApiProperty({ example: 'philsys-front.jpg' })
  fileName!: string;

  @ApiProperty({ example: 'image/jpeg' })
  mimeType!: string;

  @ApiProperty({ example: 'pending' })
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  rejectionReason!: string | null;

  @ApiPropertyOptional({
    description: 'Signed link valid for 5 minutes (owner and admin only)',
    nullable: true,
  })
  url!: string | null;
}

/** Owner and admin only. Never part of a public response. */
export class AgentCredentialResponseDto {
  @ApiProperty({ example: 3 })
  userId!: number;

  @ApiProperty({ example: 'Rica Santos' })
  fullName!: string;

  @ApiProperty({ example: '0019442' })
  prcLicenseNo!: string;

  @ApiProperty({ example: 'Real Estate Broker' })
  licenseType!: string;

  @ApiProperty({ example: '2027-08-31' })
  expiryDate!: string;

  @ApiProperty({ example: false })
  expired!: boolean;

  @ApiProperty({ example: 9 })
  yearsExperience!: number;

  @ApiProperty({ example: 'Libertad, Villa Kananga, Doongan' })
  areasServed!: string;

  @ApiPropertyOptional({ nullable: true })
  supervisingBroker!: string | null;

  @ApiPropertyOptional({ example: '123456789', nullable: true })
  tin!: string | null;

  @ApiProperty({ example: 'pending_review' })
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  rejectionReason!: string | null;

  @ApiPropertyOptional({ nullable: true })
  reviewedAt!: Date | null;

  @ApiProperty({ example: 'pending' })
  accountStatus!: string;

  @ApiProperty({ type: [AgentDocumentResponseDto] })
  documents!: AgentDocumentResponseDto[];

  @ApiProperty()
  createdAt!: Date;
}

export class BuyerIdCheckResponseDto {
  @ApiProperty({ example: 5 })
  userId!: number;

  @ApiProperty({ example: 'Maria Santos' })
  fullName!: string;

  @ApiProperty({ example: '09171234567' })
  phone!: string;

  @ApiProperty({ example: 'PhilSys National ID' })
  idType!: string;

  @ApiProperty({ example: '4821' })
  idLast4!: string;

  @ApiPropertyOptional({ nullable: true })
  fileName!: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Signed link, 5 minutes' })
  url!: string | null;

  @ApiProperty({ example: 'verified' })
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  rejectionReason!: string | null;

  @ApiPropertyOptional({ nullable: true })
  reviewedAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;
}
