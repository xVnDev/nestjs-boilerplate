import { ErrorCode } from './error-codes.js';

describe('ErrorCode', () => {
  it('pins the wire value of every code', () => {
    expect(ErrorCode).toEqual({
      invalidCredentials: 'invalid_credentials',
      validationFailed: 'validation_failed',
      rateLimited: 'rate_limited',
      accountLocked: 'account_locked',
      tooManyLoginAttempts: 'too_many_login_attempts',
      passwordPolicyViolation: 'password_policy_violation',
      passwordBreached: 'password_breached',
      passwordCheckUnavailable: 'password_check_unavailable',
      badRequest: 'bad_request',
      unauthorized: 'unauthorized',
      forbidden: 'forbidden',
      notFound: 'not_found',
      conflict: 'conflict',
      unprocessableEntity: 'unprocessable_entity',
      internalError: 'internal_error',
      serviceUnavailable: 'service_unavailable',
    });
  });

  it('keeps every code unique and in snake_case', () => {
    const values = Object.values(ErrorCode);

    expect(new Set(values).size).toBe(values.length);
    for (const value of values) {
      expect(value).toMatch(/^[a-z]+(?:_[a-z]+)*$/);
    }
  });
});
