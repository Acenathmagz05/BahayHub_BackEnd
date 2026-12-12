import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  MessageEvent,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Observable } from 'rxjs';
import type { PaginatedResult } from '../common';
import { CurrentUser, Public } from '../common';
import { NotificationResponseDto } from './dto/notification-response.dto';
import { QueryNotificationsDto } from './dto/query-notifications.dto';
import { NotificationsService } from './notifications.service';
import { RealtimeService } from './realtime.service';
import type { StreamTicketResponse } from './realtime.service';

@ApiTags('Notifications')
@Controller()
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  @ApiBearerAuth()
  @Get('notifications')
  @ApiOperation({
    summary: 'My notifications, newest first (also the polling fallback)',
  })
  @ApiOkResponse({ type: [NotificationResponseDto] })
  findAll(
    @CurrentUser('id') userId: number,
    @Query() query: QueryNotificationsDto,
  ): Promise<PaginatedResult<NotificationResponseDto[]>> {
    return this.notificationsService.findAll(userId, query);
  }

  @ApiBearerAuth()
  @Get('notifications/unread-count')
  @ApiOperation({ summary: 'Unread notification count for the bell' })
  unreadCount(@CurrentUser('id') userId: number): Promise<{ count: number }> {
    return this.notificationsService.unreadCount(userId);
  }

  @ApiBearerAuth()
  @Patch('notifications/:id/read')
  @ApiOperation({ summary: 'Mark one notification as read' })
  @ApiOkResponse({ type: NotificationResponseDto })
  markRead(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('id') userId: number,
  ): Promise<NotificationResponseDto> {
    return this.notificationsService.markRead(id, userId);
  }

  @ApiBearerAuth()
  @Post('notifications/read-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark all my notifications as read' })
  markAllRead(@CurrentUser('id') userId: number): Promise<{ updated: number }> {
    return this.notificationsService.markAllRead(userId);
  }

  /**
   * Step 1 of the two-step SSE flow: authenticated caller requests a 30-second,
   * single-use random UUID ticket so the JWT never appears in a query string.
   */
  @ApiBearerAuth()
  @Post('events/ticket')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Issue a short-lived (30s), single-use ticket for connecting to GET /api/events',
  })
  @ApiOkResponse({
    description: 'Single-use SSE ticket valid for 30 seconds',
    schema: {
      type: 'object',
      properties: {
        ticket: { type: 'string', format: 'uuid' },
        expiresIn: { type: 'number', example: 30 },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  issueStreamTicket(
    @CurrentUser('id') userId: number,
  ): StreamTicketResponse {
    return this.realtime.issueTicket(userId);
  }

  /**
   * Step 2 of the two-step SSE flow: connect EventSource using ?ticket=<uuid>
   * issued by POST /api/events/ticket. The ticket is immediately consumed on
   * connect and cannot be reused.
   * Events: notification, message, message.read, ping (every 25 s).
   */
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Sse('events')
  @ApiOperation({
    summary:
      'Server-sent events stream (?ticket=<uuid> from POST /api/events/ticket)',
  })
  @ApiQuery({
    name: 'ticket',
    required: true,
    description: 'Single-use UUID ticket issued by POST /api/events/ticket (30s TTL)',
  })
  @ApiUnauthorizedResponse({
    description: 'Missing, invalid, already-used, or expired stream ticket',
  })
  stream(@Query('ticket') ticket?: string): Observable<MessageEvent> {
    const userId = this.realtime.consumeTicket(ticket);
    return this.realtime.streamFor(userId);
  }
}
