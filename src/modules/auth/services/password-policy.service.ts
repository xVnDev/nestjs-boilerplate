import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { passwordPolicyConfig } from '../../../config/password-policy.config.js';

/**
 * Why a password was refused, as an i18n key.
 *
 * The catalogs are filled in Phase 2; the service never returns a sentence in
 * one language, so the route that answers `400` decides how the message is
 * translated and where the code appears in the body.
 */
export type PasswordPolicyErrorCode =
  | 'auth.password.required'
  | 'auth.password.whitespace'
  | 'auth.password.tooShort'
  | 'auth.password.tooLong';

/** One reason a password was refused, with the values its message uses. */
export interface PasswordPolicyError {
  code: PasswordPolicyErrorCode;
  params: {
    /** Shortest accepted password, in code points. */
    minimum: number;
    /** Longest accepted password, in code points. */
    maximum: number;
    /** What the caller sent, in code points, after normalization. */
    length: number;
  };
}

/**
 * A password that may be hashed, or every reason it may not.
 *
 * `password` is the NFKC form of what the caller sent. Hashing it, instead of
 * the original, keeps sign-up and sign-in on the same bytes when the same
 * characters are typed in a different but equivalent form.
 */
export type PasswordPolicyResult =
  { ok: true; password: string } | { ok: false; errors: PasswordPolicyError[] };

/**
 * The rules a new password has to meet before it is hashed.
 *
 * Lengths are counted in Unicode code points after NFKC normalization, so a
 * combining accent or a full-width letter counts as the character a reader
 * sees. Leading and trailing whitespace is refused rather than trimmed: a
 * password that silently loses a character at either end would never match
 * again. Interior whitespace is allowed, so passphrases keep working.
 *
 * This step only checks shape. The breach lookup is a separate service, called
 * after this one accepts the input.
 */
@Injectable()
export class PasswordPolicyService {
  constructor(
    @Inject(passwordPolicyConfig.KEY)
    private readonly config: ConfigType<typeof passwordPolicyConfig>,
  ) {}

  /** The canonical form to hash and compare: Unicode NFKC. */
  normalize(password: string): string {
    return password.normalize('NFKC');
  }

  /** Checks the minimum and maximum length and the whitespace rule. */
  validate(password: string): PasswordPolicyResult {
    const normalized = this.normalize(password);
    const length = Array.from(normalized).length;

    if (length === 0 || normalized.trim().length === 0) {
      return {
        ok: false,
        errors: [this.error('auth.password.required', length)],
      };
    }

    const errors: PasswordPolicyError[] = [];

    if (normalized.trim() !== normalized) {
      errors.push(this.error('auth.password.whitespace', length));
    }

    if (length < this.config.minLength) {
      errors.push(this.error('auth.password.tooShort', length));
    }

    if (length > this.config.maxLength) {
      errors.push(this.error('auth.password.tooLong', length));
    }

    return errors.length === 0
      ? { ok: true, password: normalized }
      : { ok: false, errors };
  }

  private error(
    code: PasswordPolicyErrorCode,
    length: number,
  ): PasswordPolicyError {
    return {
      code,
      params: {
        minimum: this.config.minLength,
        maximum: this.config.maxLength,
        length,
      },
    };
  }
}
