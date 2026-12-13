import { Logger, Injectable } from '@nestjs/common';
import {
  EmailVerificationService,
  PasswordResetService,
  type PasswordResetResult,
} from '@nestjs/authentication';
import { CacheService } from '../../../common/cache/cache.service.js';
import { BreachCheckService } from './breach-check.service.js';
import {
  passwordBreached,
  passwordCheckUnavailable,
  passwordPolicyRejected,
} from './password-rejection.js';
import { PasswordPolicyService } from './password-policy.service.js';

/** One verification link per account per minute. */
const VERIFICATION_COOLDOWN_MS = 60_000;

/**
 * The account flows that send mail: proving an address, and choosing a new
 * password.
 *
 * A verification mail is sent at most once a minute per account. The
 * cooldown is set only after the transport accepted the message, so a failed
 * send can be retried at once, and a mail outage does not fail the sign-up
 * that triggered it: the account exists either way.
 */
@Injectable()
export class AccountMailService {
  private readonly logger = new Logger(AccountMailService.name);

  constructor(
    private readonly verification: EmailVerificationService,
    private readonly passwordReset: PasswordResetService,
    private readonly cache: CacheService,
    private readonly policy: PasswordPolicyService,
    private readonly breach: BreachCheckService,
  ) {}

  /** `sent: false` while the cooldown is running, or when the mail failed. */
  async sendVerification(user: {
    id: string;
    email: string;
  }): Promise<{ sent: boolean }> {
    const key = `auth:email-verification:${user.id}`;

    if (await this.cache.get<boolean>(key)) {
      return { sent: false };
    }

    try {
      await this.verification.send(user);
    } catch (error) {
      this.logger.error(
        `Could not send a verification mail to user ${user.id}`,
        error instanceof Error ? error.stack : String(error),
      );

      return { sent: false };
    }

    await this.cache.set(key, true, VERIFICATION_COOLDOWN_MS);

    return { sent: true };
  }

  /**
   * Starts a reset for the address. Answers at once for every address, so
   * the route cannot be used to find out which ones have accounts.
   */
  requestPasswordReset(email: string): void {
    this.passwordReset.request(email);
  }

  /**
   * Sets the password from a reset link.
   *
   * The policy and the breach lookup run before the token is spent, so a
   * refused password leaves the link usable and the account unchanged. The
   * normalized form is what gets hashed. `null` means an unknown, used or
   * expired link.
   */
  async resetPassword(
    token: string,
    password: string,
  ): Promise<PasswordResetResult | null> {
    const checked = this.policy.validate(password);

    if (!checked.ok) {
      throw passwordPolicyRejected(checked.errors);
    }

    const breach = await this.breach.check(checked.password);

    if (breach.status === 'breached') {
      throw passwordBreached(breach.count);
    }

    if (breach.status === 'unavailable') {
      throw passwordCheckUnavailable();
    }

    return this.passwordReset.reset(token, checked.password);
  }
}
