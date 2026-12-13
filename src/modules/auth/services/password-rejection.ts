import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ErrorCode } from '../../../common/constants/error-codes.js';
import type { PasswordPolicyError } from './password-policy.service.js';

/** One refused field, shaped for the error body. */
export interface PasswordViolation {
  field: 'password';
  /** The i18n key the message is translated from in Phase 2. */
  code: string;
  params?: Record<string, number>;
}

/**
 * The error bodies every flow that sets a password answers.
 *
 * Sign-up and password reset share them, so a client sees the same
 * `errorCode` and the same `errors` entries whichever route refused the
 * password. Phase 2 moves the message text to the i18n catalogs; the codes
 * and the shape stay.
 */
export const passwordPolicyRejected = (
  errors: PasswordPolicyError[],
): BadRequestException =>
  new BadRequestException({
    statusCode: 400,
    errorCode: ErrorCode.passwordPolicyViolation,
    message: 'The password does not meet the policy',
    errors: errors.map(({ code, params }): PasswordViolation => ({
      field: 'password',
      code,
      params,
    })),
  });

export const passwordBreached = (count: number): BadRequestException =>
  new BadRequestException({
    statusCode: 400,
    errorCode: ErrorCode.passwordBreached,
    message: 'This password appears in a public breach',
    errors: [
      {
        field: 'password',
        code: 'auth.password.breached',
        params: { count },
      },
    ],
  });

export const passwordCheckUnavailable = (): ServiceUnavailableException =>
  new ServiceUnavailableException({
    statusCode: 503,
    errorCode: ErrorCode.passwordCheckUnavailable,
    message: 'The password could not be checked, try again later',
    errors: [{ field: 'password', code: 'auth.password.checkUnavailable' }],
  });
