import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  InquiryPriority,
  InquiryRoutingStatus,
  InquiryStatus,
} from '../enums/inquiry-status.enum';

export class InquiryPropertySummaryDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'Modern House in Libertad' })
  title!: string;

  @ApiProperty({ example: 10 })
  agentId!: number;
}

export class InquiryClientSummaryDto {
  @ApiProperty({ example: 25 })
  id!: number;

  @ApiProperty({ example: 'Juan' })
  firstName!: string;

  @ApiProperty({ example: 'Dela Cruz' })
  lastName!: string;

  @ApiPropertyOptional({ example: '09171234567', nullable: true })
  phone!: string | null;
}

export class InquirySenderSummaryDto {
  @ApiProperty({ example: 10 })
  id!: number;

  @ApiProperty({ example: 'Maria' })
  firstName!: string;

  @ApiProperty({ example: 'Santos' })
  lastName!: string;
}

export class InquiryResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 1 })
  propertyId!: number;

  @ApiProperty({ example: 25 })
  clientId!: number;

  @ApiProperty({
    example: 'Hello, is this house in Libertad still available for viewing?',
  })
  message!: string;

  @ApiProperty({ enum: InquiryStatus, example: InquiryStatus.NEW })
  status!: InquiryStatus;

  @ApiProperty({ enum: InquiryPriority, example: InquiryPriority.NORMAL })
  priority!: InquiryPriority;

  @ApiProperty({ enum: InquiryRoutingStatus, example: InquiryRoutingStatus.NEW })
  routingStatus!: InquiryRoutingStatus;

  @ApiPropertyOptional({ type: Number, nullable: true })
  assignedAgentId!: number | null;

  @ApiPropertyOptional({ nullable: true, example: { id: 3, name: 'Anthony Adlawon' } })
  assignedAgent!: { id: number; name: string } | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Client email: listing agent, assignee and admins only',
  })
  clientEmail?: string | null;

  @ApiProperty({ example: '2026-11-29T08:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-11-29T08:00:00.000Z' })
  updatedAt!: Date;

  @ApiPropertyOptional({ type: InquiryPropertySummaryDto })
  property?: InquiryPropertySummaryDto;

  @ApiPropertyOptional({ type: InquiryClientSummaryDto })
  client?: InquiryClientSummaryDto;
}

export class InquiryMessageResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 1 })
  inquiryId!: number;

  @ApiProperty({ example: 10 })
  senderId!: number;

  @ApiProperty({
    example: 'Yes, it is still available. Would Saturday at 10 AM work for you?',
  })
  message!: string;

  @ApiProperty({ example: '2026-11-29T08:05:00.000Z' })
  createdAt!: Date;

  @ApiPropertyOptional({ type: InquirySenderSummaryDto })
  sender?: InquirySenderSummaryDto;
}
