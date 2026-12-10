import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min, ValidateIf } from 'class-validator';
import {
  InquiryPriority,
  InquiryRoutingStatus,
} from '../enums/inquiry-status.enum';

export class RouteInquiryDto {
  @ApiPropertyOptional({
    example: 3,
    nullable: true,
    description: 'Admin only. null removes the assignment.',
  })
  @IsOptional()
  @ValidateIf((o: RouteInquiryDto) => o.assignedAgentId !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  assignedAgentId?: number | null;

  @ApiPropertyOptional({ enum: InquiryPriority, description: 'Admin only' })
  @IsOptional()
  @IsEnum(InquiryPriority)
  priority?: InquiryPriority;

  @ApiPropertyOptional({ enum: InquiryRoutingStatus })
  @IsOptional()
  @IsEnum(InquiryRoutingStatus)
  routingStatus?: InquiryRoutingStatus;
}
