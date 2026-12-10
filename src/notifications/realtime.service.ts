import { Injectable, MessageEvent } from '@nestjs/common';
import { filter, interval, map, merge, Observable, Subject } from 'rxjs';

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

/** Keeps proxies (Render, Vercel) from closing an idle stream. */
const HEARTBEAT_MS = 25_000;

/**
 * In-process event bus for server-sent events. Render's free tier runs one
 * instance, so an in-memory bus reaches every connected browser. Clients that
 * lose the stream (sleeping server, network change) fall back to polling the
 * REST routes, which hold the same data.
 */
@Injectable()
export class RealtimeService {
  private readonly events$ = new Subject<RealtimeEnvelope>();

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
