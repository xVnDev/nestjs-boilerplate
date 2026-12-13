/**
 * The stable `errorCode` values an error response may carry.
 *
 * A client matches on these strings, so a code is never renamed once a
 * release ships it; new behaviour gets a new code. The message beside it is
 * translated from the i18n catalogs, the code is not.
 *
 * The object follows `SecurityEventType`: camelCase keys hold the `snake_case`
 * wire value, so code reads `ErrorCode.invalidCredentials` and the response
 * says `invalid_credentials`.
 */
export const ErrorCode = {
  /** A wrong address and a wrong password: neither reveals which. */
  invalidCredentials: 'invalid_credentials',
  /** The request body or query failed validation. */
  validationFailed: 'validation_failed',
  /** A rate limit or throttler stopped the request. */
  rateLimited: 'rate_limited',
  /** The account is locked for every client. */
  accountLocked: 'account_locked',
  /** One account and address failed to sign in too often, for now. */
  tooManyLoginAttempts: 'too_many_login_attempts',
  /** The new password breaks the policy. */
  passwordPolicyViolation: 'password_policy_violation',
  /** The new password appears in a public breach. */
  passwordBreached: 'password_breached',
  /** The breach service could not answer and the policy fails closed. */
  passwordCheckUnavailable: 'password_check_unavailable',
  /** A request the app cannot make sense of. */
  badRequest: 'bad_request',
  /** The request carries no usable credentials. */
  unauthorized: 'unauthorized',
  /** The caller may not do this, signed in or not. */
  forbidden: 'forbidden',
  /** The address names nothing the caller may see. */
  notFound: 'not_found',
  /** The change would collide with the current state. */
  conflict: 'conflict',
  /** The body is well-formed but the app cannot process it. */
  unprocessableEntity: 'unprocessable_entity',
  /** The app failed while handling the request. */
  internalError: 'internal_error',
  /** A dependency the request needs is down or out of budget. */
  serviceUnavailable: 'service_unavailable',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];
