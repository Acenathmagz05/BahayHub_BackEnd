import { UnauthorizedException } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { ErrorCode, IS_PUBLIC_KEY } from '../common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { RealtimeService, SSE_TICKET_TTL_MS } from './realtime.service';

describe('NotificationsController & RealtimeService SSE tickets', () => {
  let realtime: RealtimeService;
  let controller: NotificationsController;
  let notificationsService: jest.Mocked<NotificationsService>;

  beforeEach(() => {
    realtime = new RealtimeService();
    notificationsService = {
      findAll: jest.fn(),
      unreadCount: jest.fn(),
      markRead: jest.fn(),
      markAllRead: jest.fn(),
    } as unknown as jest.Mocked<NotificationsService>;
    controller = new NotificationsController(notificationsService, realtime);
  });

  afterEach(() => {
    realtime.onModuleDestroy();
    jest.useRealTimers();
  });

  it('issues a single-use UUID ticket and streams events for that user', async () => {
    const issued = controller.issueStreamTicket(42);
    expect(issued.expiresIn).toBe(30);
    expect(issued.ticket).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );

    const stream$ = controller.stream(issued.ticket);
    const nextEventPromise = firstValueFrom(stream$);
    realtime.emit(42, 'notification', { id: 1, title: 'Approved' });

    const event = await nextEventPromise;
    expect(event).toEqual({
      type: 'notification',
      data: { id: 1, title: 'Approved' },
    });

    // Ticket is single-use: second attempt must fail with 401
    expect(() => controller.stream(issued.ticket)).toThrow(UnauthorizedException);
  });

  it('rejects missing or unknown tickets with 401 UNAUTHORIZED', () => {
    for (const bad of [undefined, '', '   ', 'not-a-valid-ticket']) {
      try {
        controller.stream(bad);
        fail(`Expected UnauthorizedException for ticket=${String(bad)}`);
      } catch (error) {
        expect(error).toBeInstanceOf(UnauthorizedException);
        expect((error as UnauthorizedException).getResponse()).toMatchObject({
          code: ErrorCode.UNAUTHORIZED,
        });
      }
    }
  });

  it('expires tickets automatically after 30 seconds', () => {
    jest.useFakeTimers();
    const { ticket } = controller.issueStreamTicket(7);

    jest.advanceTimersByTime(SSE_TICKET_TTL_MS + 1);

    expect(() => controller.stream(ticket)).toThrow(UnauthorizedException);
  });

  it('protects POST /events/ticket with JwtAuthGuard and throttles GET /events without @SkipThrottle', () => {
    const issueHandler = Object.getOwnPropertyDescriptor(
      NotificationsController.prototype,
      'issueStreamTicket',
    )?.value as object;
    const streamHandler = Object.getOwnPropertyDescriptor(
      NotificationsController.prototype,
      'stream',
    )?.value as object;

    // POST /events/ticket is NOT @Public()
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, issueHandler)).toBeUndefined();

    // GET /events IS @Public() (ticket-authenticated)
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, streamHandler)).toBe(true);

    // @SkipThrottle() must NOT be present on GET /events
    const skipThrottleMeta: unknown = Reflect.getMetadata(
      'THROTTLER:SKIPdefault',
      streamHandler,
    );
    expect(skipThrottleMeta).toBeUndefined();

    // @Throttle() metadata IS present on both routes
    expect(
      Reflect.getMetadata('THROTTLER:LIMITdefault', issueHandler),
    ).toBe(20);
    expect(
      Reflect.getMetadata('THROTTLER:LIMITdefault', streamHandler),
    ).toBe(20);
  });
});
