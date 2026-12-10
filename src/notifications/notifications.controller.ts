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
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Observable } from 'rxjs';
import type { PaginatedResult } from '../common';
import { CurrentUser, ErrorCode, Public, Role } from '../common';
import { NotificationResponseDto } from './dto/notification-response.dto';
import { QueryNotificationsDto } from './dto/query-notifications.dto';
import { NotificationsService } from './notifications.service';
import { RealtimeService } from './realtime.service';

@ApiTags('Notifications')
@Controller()
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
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
   * Live stream of notifications and messages (server-sent events).
   * EventSource cannot send headers, so the access token goes in ?token=.
   * Events: notification, message, message.read, ping (every 25 s).
   * When the access token expires the browser reconnects with a fresh one.
   */
  @Public()
  @SkipThrottle()
  @Sse('events')
  @ApiOperation({ summary: 'Server-sent events stream (?token=<accessToken>)' })
  @ApiQuery({ name: 'token', required: true })
  stream(@Query('token') token?: string): Observable<MessageEvent> {
    const userId = this.verifyStreamToken(token);
    return this.realtime.streamFor(userId);
  }

  private verifyStreamToken(token: string | undefined): number {
    if (!token) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Authentication required',
      });
    }
    try {
      const payload = this.jwtService.verify<{ sub: number; role: Role }>(
        token,
        {
          secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
          algorithms: ['HS256'],
        },
      );
      const userId = Number(payload.sub);
      if (!Number.isInteger(userId) || userId <= 0) {
        throw new Error('bad subject');
      }
      return userId;
    } catch (error) {
      const expired =
        error instanceof Error && error.name === 'TokenExpiredError';
      throw new UnauthorizedException({
        code: expired ? ErrorCode.TOKEN_EXPIRED : ErrorCode.UNAUTHORIZED,
        message: expired ? 'Access token has expired' : 'Invalid access token',
      });
    }
  }
}
