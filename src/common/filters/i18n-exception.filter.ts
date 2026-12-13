import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { Catch, HttpException, HttpStatus } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type { Response } from 'express';
import { ErrorCode } from '../constants/error-codes.js';
import type { RequestWithId } from '../middleware/request-id.middleware.js';

/** The catalog key of the message a status without its own key answers. */
const UNKNOWN_MESSAGE_KEY = 'errors.http.unknown';

/**
 * The stable code a status answers with when the exception names none. A
 * status with no entry still gets one: `http_<status>`, so the envelope always
 * carries a code a client can match on.
 */
const STATUS_CODES: Readonly<Partial<Record<number, string>>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.badRequest,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.unauthorized,
  [HttpStatus.FORBIDDEN]: ErrorCode.forbidden,
  [HttpStatus.NOT_FOUND]: ErrorCode.notFound,
  [HttpStatus.CONFLICT]: ErrorCode.conflict,
  [HttpStatus.UNPROCESSABLE_ENTITY]: ErrorCode.unprocessableEntity,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.rateLimited,
  [HttpStatus.INTERNAL_SERVER_ERROR]: ErrorCode.internalError,
  [HttpStatus.SERVICE_UNAVAILABLE]: ErrorCode.serviceUnavailable,
};

/**
 * Answers every `HttpException` with the `ApiError` envelope.
 *
 * The body carries the status, a stable `errorCode`, a message in the language
 * of the request and the id the request id middleware assigned. The message
 * comes from `errors.http.<status>` unless the exception already names a
 * translated one: a controller may pass a catalog key as its message, and the
 * validation pipe passes a finished envelope, code and details included, which
 * this filter keeps instead of flattening a refused field list into "Bad
 * request". A status without a catalog entry answers `errors.http.unknown`,
 * so a missing translation never turns one error into another.
 *
 * Step 2.9 of the auth hardening roadmap. Auth errors and the throttler get
 * their own branches in steps 2.10 and 2.11, and the filter reaches the app in
 * step 2.12.
 */
@Catch(HttpException)
export class I18nExceptionFilter implements ExceptionFilter<HttpException> {
  constructor(private readonly i18n: I18nService) {}

  catch(exception: HttpException, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<RequestWithId>();
    const response = http.getResponse<Response>();
    const status = exception.getStatus();
    const body = exception.getResponse();
    const own: Record<string, unknown> =
      typeof body === 'object' && body !== null
        ? (body as Record<string, unknown>)
        : {};

    response.status(status).json({
      statusCode: status,
      errorCode:
        typeof own.errorCode === 'string'
          ? own.errorCode
          : (STATUS_CODES[status] ?? `http_${status}`),
      message: this.message(own, status),
      ...(Array.isArray(own.details) ? { details: own.details } : {}),
      requestId: request.requestId ?? '',
    });
  }

  /**
   * The message of the response: a key the exception names, the finished
   * message of an envelope, or the one the catalogs hold for the status.
   */
  private message(own: Record<string, unknown>, status: number): string {
    if (typeof own.message === 'string' && this.i18n.exists(own.message)) {
      return this.i18n.t(own.message);
    }

    if (typeof own.errorCode === 'string' && typeof own.message === 'string') {
      return own.message;
    }

    const key = `errors.http.${status}`;

    return this.i18n.t(this.i18n.exists(key) ? key : UNKNOWN_MESSAGE_KEY);
  }
}
