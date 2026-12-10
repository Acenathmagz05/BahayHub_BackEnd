import { ApiProperty } from '@nestjs/swagger';

export class AdminQueuesDto {
  @ApiProperty({ example: 2 }) prcToReview!: number;
  @ApiProperty({ example: 1 }) buyerIdsToReview!: number;
  @ApiProperty({ example: 1 }) listingsAwaitingReview!: number;
  @ApiProperty({ example: 4 }) openClientRequests!: number;
  @ApiProperty({ example: 2 }) unassignedRequests!: number;
  @ApiProperty({ example: 2 }) paymentsPending!: number;
  @ApiProperty({ example: 1 }) openOffers!: number;
  @ApiProperty({ example: 2 }) pendingReservations!: number;
}

export class LabelCountDto {
  @ApiProperty({ example: 'Baan Riverside' }) label!: string;
  @ApiProperty({ example: 3 }) count!: number;
}

export class WeeklyRequestsDto {
  @ApiProperty({ example: '2026-11-30' }) weekStart!: string;
  @ApiProperty({ example: 4 }) inquiries!: number;
  @ApiProperty({ example: 2 }) viewings!: number;
  @ApiProperty({ example: 1 }) reservations!: number;
}

export class AdminAnalyticsResponseDto {
  @ApiProperty({ type: AdminQueuesDto })
  queues!: AdminQueuesDto;

  @ApiProperty({ type: [LabelCountDto] })
  listingsByLocation!: LabelCountDto[];

  @ApiProperty({ type: [LabelCountDto] })
  listingsByType!: LabelCountDto[];

  @ApiProperty({ type: [WeeklyRequestsDto] })
  requestsPerWeek!: WeeklyRequestsDto[];
}
