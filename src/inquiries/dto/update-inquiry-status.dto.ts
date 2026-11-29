import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { InquiryStatus } from '../enums/inquiry-status.enum';

export const UPDATABLE_INQUIRY_STATUSES = [
  InquiryStatus.READ,
  InquiryStatus.CLOSED,
] as const;

export type UpdatableInquiryStatus =
  (typeof UPDATABLE_INQUIRY_STATUSES)[number];

export class UpdateInquiryStatusDto {
  @ApiProperty({
    enum: UPDATABLE_INQUIRY_STATUSES,
    example: InquiryStatus.READ,
    description:
      'Target status (only "read" or "closed"; "replied" is set automatically on first agent reply)',
  })
  @IsIn(UPDATABLE_INQUIRY_STATUSES, {
    message: `status must be one of: ${UPDATABLE_INQUIRY_STATUSES.join(', ')}`,
  })
  status!: UpdatableInquiryStatus;
}
