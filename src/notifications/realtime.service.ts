import { randomUUID } from 'node:crypto';
import {
  Injectable,
  MessageEvent,
  OnModuleDestroy,
  UnauthorizedException,
} from '@nestjs/common';
import { filter, interval, map, merge, Observable, Subject } from 'rxjs';
import { ErrorCode } from '../common';

export type RealtimeEventType =
  | 'notification'
  | 'message'
  | 'message.read'
  | 'ping';

interface RealtimeEnvelope {
  userId: number;
  type: RealtimeEventType;
  data: object;
}

interface StreamTicketEntry {
  userId: number;
  expiresAt: number;
  timer: NodeJS.Timeout;
}

export interface StreamTicketResponse {
  ticket: string;
  expiresIn: number;
}

/** Keeps proxies (Render, Vercel) from closing an idle stream. */
const HEARTBEAT_MS = 25_000;

/** Single-use SSE stream ticket lifetime (30 seconds). */
export const SSE_TICKET_TTL_MS = 30_000;

/**
 * In-process event bus for server-sent events. Render's free tier runs one
 * instance, so an in-memory bus reaches every connected browser. Clients that
 * lose the stream (sleeping server, network change) fall back to polling the
 * REST routes, which hold the same data.
 */
@Injectable()
export class RealtimeService implements OnModuleDestroy {
  private readonly events$ = new Subject<RealtimeEnvelope>();
  private readonly tickets = new Map<string, StreamTicketEntry>();

  onModuleDestroy(): void {
    for (const entry of this.tickets.values()) {
      clearTimeout(entry.timer);
    }
    this.tickets.clear();
  }

  /**
   * Issues a short-lived (30s), single-use random UUID ticket mapped to userId
   * so EventSource never sends a JWT in the query string.
   */
  issueTicket(userId: number): StreamTicketResponse {
    const ticket = randomUUID();
    const expiresAt = Date.now() + SSE_TICKET_TTL_MS;
    const timer = setTimeout(() => {
      this.tickets.delete(ticket);
    }, SSE_TICKET_TTL_MS);
    timer.unref?.();

    this.tickets.set(ticket, { userId, expiresAt, timer });

    return {
      ticket,
      expiresIn: SSE_TICKET_TTL_MS / 1000,
    };
  }

  /**
   * Validates and immediately consumes (deletes) a single-use stream ticket.
   * Rejects missing, unknown, already-used, or expired tickets with 401.
   */
  consumeTicket(ticket: string | undefined): number {
    const trimmed = ticket?.trim();
    if (!trimmed) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Stream ticket is required',
      });
    }

    const entry = this.tickets.get(trimmed);
    if (!entry) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid or expired stream ticket',
      });
    }

    this.tickets.delete(trimmed);
    clearTimeout(entry.timer);

    if (entry.expiresAt <= Date.now()) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid or expired stream ticket',
      });
    }

    return entry.userId;
  }

  emit(userId: number, type: RealtimeEventType, data: object): void {
    this.events$.next({ userId, type, data });
  }

  streamFor(userId: number): Observable<MessageEvent> {
    const own = this.events$.pipe(
      filter((event: RealtimeEnvelope) => event.userId === userId),
      map(
        (event: RealtimeEnvelope): MessageEvent => ({
          type: event.type,
          data: event.data,
        }),
      ),
    );

    const heartbeat = interval(HEARTBEAT_MS).pipe(
      map(
        (): MessageEvent => ({
          type: 'ping',
          data: { at: new Date().toISOString() },
        }),
      ),
    );

    return merge(own, heartbeat);
  }
}
