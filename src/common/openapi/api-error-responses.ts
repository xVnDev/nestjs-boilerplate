import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  type ApiResponseOptions,
} from '@nestjs/swagger';
import { ApiErrorDto } from '../dto/api-error.dto.js';

/**
 * The error responses, documented with the body they actually send.
 *
 * `I18nExceptionFilter` answers every refused request with the `ApiError`
 * envelope (a status, a stable `errorCode`, a translated `message`, optional
 * field `details` and the `requestId`). These decorators add that schema to
 * the status the route can answer with, so the reference shows the envelope
 * instead of an empty response.
 */

/** The 400 a route answers with a refused body or rule. */
export function ApiBadRequestError(options: ApiResponseOptions = {}) {
  return ApiBadRequestResponse({ ...options, type: ApiErrorDto });
}

/** The 401 a route answers without a valid credential. */
export function ApiUnauthorizedError(options: ApiResponseOptions = {}) {
  return ApiUnauthorizedResponse({ ...options, type: ApiErrorDto });
}

/** The 403 a route answers when the account may not do this. */
export function ApiForbiddenError(options: ApiResponseOptions = {}) {
  return ApiForbiddenResponse({ ...options, type: ApiErrorDto });
}

/** The 404 a route answers when nothing has the given id. */
export function ApiNotFoundError(options: ApiResponseOptions = {}) {
  return ApiNotFoundResponse({ ...options, type: ApiErrorDto });
}

/** The 409 a route answers when the request clashes with the current state. */
export function ApiConflictError(options: ApiResponseOptions = {}) {
  return ApiConflictResponse({ ...options, type: ApiErrorDto });
}

/** The 429 a route answers when the client is over its rate limit. */
export function ApiTooManyRequestsError(options: ApiResponseOptions = {}) {
  return ApiTooManyRequestsResponse({ ...options, type: ApiErrorDto });
}

/** The 503 a route answers when a dependency it needs is down. */
export function ApiServiceUnavailableError(options: ApiResponseOptions = {}) {
  return ApiServiceUnavailableResponse({ ...options, type: ApiErrorDto });
}
