import { Logger, Injectable } from '@nestjs/common';
import { EmailVerificationService } from '@nestjs/authentication';
import { CacheService } from '../../../common/cache/cache.service.js';

/** One verification link per account per minute. */
const VERIFICATION_COOLDOWN_MS = 60_000;

/**
 * The account flows that send mail: proving an address.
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
    private readonly cache: CacheService,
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
}
