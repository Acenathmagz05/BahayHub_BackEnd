import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Response } from 'express';
import { map, Observable } from 'rxjs';

// Same key Nest uses in @Sse() (SSE_METADATA in @nestjs/common/constants).
const SSE_METADATA_KEY = '__sse__';

export interface PaginatedResult<T> {
  data: T;
  meta: Record<string, unknown>;
}

export interface ApiSuccessResponse<T = unknown> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

function isPaginatedResult(value: unknown): value is PaginatedResult<unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }

  const keys = Object.keys(value);
  return (
    keys.includes('data') &&
    keys.includes('meta') &&
    keys.every((key) => key === 'data' || key === 'meta')
  );
}

@Injectable()
export class ResponseInterceptor<T>
  implements NestInterceptor<T, ApiSuccessResponse<T> | undefined>
{
  constructor(private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiSuccessResponse<T> | undefined> {
    // Server-sent event streams emit their own MessageEvent objects.
    if (this.reflector.get<boolean>(SSE_METADATA_KEY, context.getHandler())) {
      return next.handle() as unknown as Observable<ApiSuccessResponse<T>>;
    }

    const response = context.switchToHttp().getResponse<Response>();

    return next.handle().pipe(
      map((value) => {
        if (response.statusCode === HttpStatus.NO_CONTENT) {
          return undefined;
        }

        if (isPaginatedResult(value)) {
          return {
            success: true as const,
            data: (value.data ?? null) as T,
            meta: value.meta,
          };
        }

        return {
          success: true as const,
          data: (value ?? null) as T,
        };
      }),
    );
  }
}
