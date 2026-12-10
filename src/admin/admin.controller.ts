import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Role, Roles } from '../common';
import { AdminService } from './admin.service';
import { AdminAnalyticsResponseDto } from './dto/admin-analytics-response.dto';
import { AdminStatsResponseDto } from './dto/admin-stats-response.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get admin dashboard summary statistics' })
  @ApiOkResponse({ type: AdminStatsResponseDto })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Admin role required' })
  async getStats(): Promise<AdminStatsResponseDto> {
    return this.adminService.getStats();
  }

  @Get('analytics')
  @ApiOperation({
    summary:
      'Waiting queues and chart data: listings per location and type, requests per week (8 weeks)',
  })
  @ApiOkResponse({ type: AdminAnalyticsResponseDto })
  async getAnalytics(): Promise<AdminAnalyticsResponseDto> {
    return this.adminService.getAnalytics();
  }
}
