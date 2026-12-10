import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { PaginatedResult } from '../common';
import { Role, Roles } from '../common';
import { ActivityService } from './activity.service';
import { ActivityLogResponseDto } from './dto/activity-log-response.dto';
import { QueryActivityDto } from './dto/query-activity.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin/activity')
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Roles(Role.ADMIN)
  @Get()
  @ApiOperation({ summary: 'Admin activity log, newest first' })
  @ApiOkResponse({ type: [ActivityLogResponseDto] })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  findAll(
    @Query() query: QueryActivityDto,
  ): Promise<PaginatedResult<ActivityLogResponseDto[]>> {
    return this.activityService.findAll(query);
  }
}
