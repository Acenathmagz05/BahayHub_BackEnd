import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserStatus } from '../../common';
import { DealType, PaymentRecordStatus } from '../../deals/entities/payment-record.entity';
import { ReviewStatus } from '../../verification/verification.enums';

export class AgentOverviewProfileDto {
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

  @ApiProperty({ example: 'anthony@bahayhub.ph' })
  email!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: '09171234567' })
  phone!: string | null;

  @ApiProperty({ enum: UserStatus, example: UserStatus.ACTIVE })
  status!: UserStatus;

  @ApiProperty({ example: true })
  prcVerified!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  photoUrl!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Real Estate Broker · Butuan City' })
  title!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  about!: string | null;
}

export class AgentOverviewVerificationDto {
  @ApiProperty({ enum: ReviewStatus, example: ReviewStatus.VERIFIED })
  status!: ReviewStatus;

  @ApiProperty({ example: '0012345' })
  prcLicenseNo!: string;

  @ApiProperty({ example: '2028-12-31' })
  expiryDate!: string;

  @ApiProperty({ example: false })
  expired!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  rejectionReason!: string | null;

  @ApiProperty({ example: 6 })
  documentsCount!: number;
}

export class AgentOverviewNeedsAttentionDto {
  @ApiProperty({ example: 3 })
  openInquiries!: number;

  @ApiProperty({ example: 2 })
  unreadMessages!: number;

  @ApiProperty({ example: 1 })
  pendingAppointments!: number;

  @ApiProperty({ example: 1 })
  pendingOffers!: number;

  @ApiProperty({ example: 2 })
  pendingDeals!: number;

  @ApiProperty({ example: false })
  licenseUnverified!: boolean;
}

export class AgentOverviewWeeklyEarningDto {
  @ApiProperty({ example: '2026-11-30' })
  weekStart!: string;

  @ApiProperty({ example: 3500000 })
  amount!: number;

  @ApiProperty({ example: 1 })
  count!: number;
}

export class AgentOverviewEarningsDto {
  @ApiProperty({ example: 350000 })
  commissionEarned!: number;

  @ApiProperty({ example: 120000 })
  commissionPending!: number;

  @ApiProperty({ example: 3500000 })
  paidSales!: number;

  @ApiProperty({ example: 4 })
  dealsRecorded!: number;

  @ApiProperty({ type: [AgentOverviewWeeklyEarningDto] })
  weekly!: AgentOverviewWeeklyEarningDto[];
}

export class AgentOverviewMetricsDto {
  @ApiProperty({ example: 6 })
  activeListings!: number;

  @ApiProperty({ example: 1 })
  draftListings!: number;

  @ApiProperty({ example: 2 })
  awaitingReviewListings!: number;

  @ApiProperty({ example: 3 })
  closedDeals!: number;

  @ApiProperty({ example: 4.8 })
  rating!: number;

  @ApiProperty({ example: 5 })
  reviewCount!: number;
}

export class AgentOverviewDealDto {
  @ApiProperty({ example: 12 })
  id!: number;

  @ApiProperty({ example: 'PAY-0012' })
  reference!: string;

  @ApiProperty({ example: '2026-12-01' })
  recordDate!: string;

  @ApiProperty({ enum: DealType, example: DealType.SALE })
  dealType!: DealType;

  @ApiProperty({ example: 'Juan Dela Cruz' })
  clientName!: string;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 7 })
  propertyId!: number | null;

  @ApiProperty({ example: 'Modern House in Libertad' })
  propertyTitle!: string;

  @ApiProperty({ example: 'Libertad, Butuan City' })
  location!: string;

  @ApiProperty({ example: 3500000 })
  amount!: number;

  @ApiProperty({ example: 350000 })
  commission!: number;

  @ApiProperty({ enum: PaymentRecordStatus, example: PaymentRecordStatus.PAID })
  status!: PaymentRecordStatus;

  @ApiProperty({ example: true })
  isDemo!: boolean;

  @ApiProperty({ example: '2026-12-01T08:00:00.000Z' })
  createdAt!: Date;
}

export class AgentOverviewActivityDto {
  @ApiProperty({ example: 44 })
  id!: number;

  @ApiProperty({ example: 'inquiry' })
  type!: string;

  @ApiProperty({ example: 'New inquiry on Modern House in Libertad' })
  title!: string;

  @ApiProperty({ example: 'Juan asked about viewing availability.' })
  body!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: '/agent?tab=requests&focus=5' })
  link!: string | null;

  @ApiPropertyOptional({ type: Date, nullable: true })
  readAt!: Date | null;

  @ApiProperty({ example: '2026-12-01T08:00:00.000Z' })
  createdAt!: Date;
}

export class AgentOverviewResponseDto {
  @ApiProperty({ type: AgentOverviewProfileDto })
  agent!: AgentOverviewProfileDto;

  @ApiPropertyOptional({ type: AgentOverviewVerificationDto, nullable: true })
  verification!: AgentOverviewVerificationDto | null;

  @ApiProperty({ type: AgentOverviewNeedsAttentionDto })
  needsAttention!: AgentOverviewNeedsAttentionDto;

  @ApiProperty({ type: AgentOverviewEarningsDto })
  earnings!: AgentOverviewEarningsDto;

  @ApiProperty({ type: AgentOverviewMetricsDto })
  metrics!: AgentOverviewMetricsDto;

  @ApiProperty({ type: [AgentOverviewDealDto] })
  recentDeals!: AgentOverviewDealDto[];

  @ApiProperty({ type: [AgentOverviewActivityDto] })
  recentActivity!: AgentOverviewActivityDto[];
}
