import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { type Observable, finalize } from 'rxjs';
import type { RequestWithId } from '../middleware/request-id.middleware.js';

/** The request header that asks one request for its timing breakdown. */
export const AUTHZ_TIMING_HEADER = 'x-authz-timing';

const round = (ms: number): number => Math.round(ms * 100) / 100;

/**
 * Reports how long a request spent before its handler - in the guards, which
 * is where authentication and authorization run - and inside it, when the
 * request sends `x-authz-timing: 1`.
 *
 * Off unless asked for, because it exists to read one trace while tuning the
 * authorization path, not to log every request. The answer goes to the
 * debug log as one line and to the standard `Server-Timing` response header,
 * so a browser's network panel shows the same split. Without the header the
 * interceptor is a pass-through.
 *
 * The start of the request comes from the request-id middleware, which runs
 * before the guards. Where it did not run - a test module that does not mount
 * it - only the handler time is known and the guard part is zero.
 */
@Injectable()
export class TimingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(TimingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithId>();

    if (request.headers[AUTHZ_TIMING_HEADER] !== '1') {
      return next.handle();
    }

    const response = http.getResponse<Response>();
    const handlerStartedAt = performance.now();
    const requestStartedAt = request.requestStartedAt ?? handlerStartedAt;
    const guardsMs = round(handlerStartedAt - requestStartedAt);

    return next.handle().pipe(
      finalize(() => {
        const handlerMs = round(performance.now() - handlerStartedAt);
        const totalMs = round(performance.now() - requestStartedAt);
        const route = request.originalUrl ?? request.url ?? '';

        if (!response.headersSent) {
          response.setHeader(
            'Server-Timing',
            `auth;dur=${guardsMs}, handler;dur=${handlerMs}`,
          );
        }

        this.logger.debug(
          `${request.method ?? ''} ${route} auth=${guardsMs}ms handler=${handlerMs}ms total=${totalMs}ms requestId=${request.requestId ?? '-'}`,
        );
      }),
    );
  }
}
