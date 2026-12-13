import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { Catch, HttpException, HttpStatus } from '@nestjs/common';
import { AuthenticationError } from '@nestjs/authentication';
import { I18nService } from '@nestjs/i18n';
import { ThrottlerException } from '@nestjs/throttler';
import type { Response } from 'express';
import { ErrorCode } from '../constants/error-codes.js';
import type { RequestWithId } from '../middleware/request-id.middleware.js';

/** The catalog key of the message a status without its own key answers. */
const UNKNOWN_MESSAGE_KEY = 'errors.http.unknown';

/** The catalog key of the summary a refused body answers. */
const VALIDATION_MESSAGE_KEY = 'validation.failed';

/** The header a throttled client reads to know when to retry. */
const RETRY_AFTER_HEADER = 'Retry-After';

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
 * Answers every `HttpException` and `AuthenticationError` with the `ApiError`
 * envelope.
 *
 * The body carries the status, a stable `errorCode`, a message in the language
 * of the request and the id the request id middleware assigned. The message
 * always comes from a catalog key, never from the exception: a controller may
 * pass a key as its message, an authentication error names its code
 * (`mfa_required`) and the catalogs hold `auth.errors.<code>`, a refused body
 * answers `validation.failed`, and anything else answers
 * `errors.http.<status>`, or `errors.http.unknown` for a status the catalogs
 * do not know. The original message is what leaks internals, so none of the
 * branches reads it.
 *
 * An `errorCode` the exception carries is kept; otherwise the status picks one
 * from `ErrorCode`, with `http_<status>` as the last resort.
 *
 * Step 2.9 of the auth hardening roadmap handled the HTTP statuses, step 2.10
 * adds the authentication codes, and step 2.11 the throttler, whose named
 * windows write `Retry-After-<name>` and get the standard `Retry-After` header
 * from here. The filter reaches the app in step 2.12.
 */
@Catch(HttpException, AuthenticationError, ThrottlerException)
export class I18nExceptionFilter implements ExceptionFilter<
  HttpException | AuthenticationError | ThrottlerException
> {
  constructor(private readonly i18n: I18nService) {}

  catch(
    exception: HttpException | AuthenticationError,
    host: ArgumentsHost,
  ): void {
    const http = host.switchToHttp();
    const request = http.getRequest<RequestWithId>();
    const response = http.getResponse<Response>();
    const auth =
      exception instanceof AuthenticationError ? exception : undefined;
    const throttled = exception instanceof ThrottlerException;
    let status: number;
    let body: unknown;

    if (auth) {
      status = auth.status;
      body = {};
    } else {
      status = (exception as HttpException).getStatus();
      body = (exception as HttpException).getResponse();
    }

    const own: Record<string, unknown> =
      typeof body === 'object' && body !== null
        ? (body as Record<string, unknown>)
        : {};
    const errorCode =
      auth?.code ?? (throttled ? ErrorCode.rateLimited : own.errorCode);
    const details =
      this.details(own) ??
      (auth?.details !== undefined ? { details: auth.details } : undefined);

    if (auth?.challenge) {
      response.setHeader('WWW-Authenticate', auth.challenge);
    }

    if (throttled) {
      this.copyRetryAfter(response);
    }

    response.status(status).json({
      statusCode: status,
      errorCode:
        typeof errorCode === 'string'
          ? errorCode
          : (STATUS_CODES[status] ?? `http_${status}`),
      message: this.i18n.t(this.messageKey(own, status, errorCode)),
      ...details,
      requestId: request.requestId ?? '',
    });
  }

  /**
   * Copies the `Retry-After-<window>` header of a named throttler to the
   * standard one, so a client reads the same header whichever window stopped
   * it. The `default` window already writes `Retry-After`, and a response
   * without one is left as it is.
   */
  private copyRetryAfter(response: Response): void {
    const headers = response.getHeaders();
    const standard = RETRY_AFTER_HEADER.toLowerCase();
    if (headers[standard] !== undefined) {
      return;
    }

    const named = Object.entries(headers).find(([name]) =>
      name.toLowerCase().startsWith(`${standard}-`),
    );
    const value = named?.[1];

    if (value !== undefined) {
      response.setHeader(RETRY_AFTER_HEADER, value);
    }
  }

  /**
   * The detail list of the envelope. The validation pipe sends `details`; the
   * password rejections sent `errors` before the envelope existed, with the
   * same entries, so both are accepted.
   */
  private details(
    own: Record<string, unknown>,
  ): { details: unknown } | undefined {
    if (Array.isArray(own.details)) {
      return { details: own.details };
    }

    return Array.isArray(own.errors) ? { details: own.errors } : undefined;
  }

  /**
   * The key of the message: the key the exception names, the catalog entry of
   * its code, `validation.failed` for a refused body, or the one the catalogs
   * hold for the status.
   */
  private messageKey(
    own: Record<string, unknown>,
    status: number,
    errorCode: unknown,
  ): string {
    if (typeof own.message === 'string' && this.i18n.exists(own.message)) {
      return own.message;
    }

    if (typeof errorCode === 'string') {
      const authKey = `auth.errors.${errorCode}`;
      if (this.i18n.exists(authKey)) {
        return authKey;
      }

      if (errorCode === ErrorCode.validationFailed) {
        return VALIDATION_MESSAGE_KEY;
      }
    }

    const key = `errors.http.${status}`;

    return this.i18n.exists(key) ? key : UNKNOWN_MESSAGE_KEY;
  }
}
