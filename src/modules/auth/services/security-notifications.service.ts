import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import { CacheService } from '../../../common/cache/cache.service.js';
import { AccountLockedMail } from '../../../mail/mails/account-locked.mail.js';
import { ApiKeyCreatedMail } from '../../../mail/mails/api-key-created.mail.js';
import { EmailChangedOldMail } from '../../../mail/mails/email-changed-old.mail.js';
import { EmailChangedMail } from '../../../mail/mails/email-changed.mail.js';
import { NewSignInMail } from '../../../mail/mails/new-sign-in.mail.js';
import { PasswordChangedMail } from '../../../mail/mails/password-changed.mail.js';
import type { ClientDetails } from '../events/security-events.js';

/** One warning per account and client per day. */
export const NEW_SIGN_IN_COOLDOWN_MS = 24 * 60 * 60 * 1_000;

/** One lockout warning per account per hour. */
export const ACCOUNT_LOCKED_COOLDOWN_MS = 60 * 60 * 1_000;

/** The account a notice is about, and where it goes. */
interface NoticeRecipient {
  id: string;
  email: string;
  /** The language the account reads; the default when never chosen. */
  locale?: string | null;
}

/**
 * Identifies the client by address and user agent, without keeping either.
 *
 * The two are grouped into one fingerprint, so the same browser on a new
 * address, or another browser on a known one, counts as a new client. Only the
 * digest reaches the cache, so Redis never holds a raw address or agent.
 */
const fingerprint = ({ ip, userAgent }: ClientDetails): string =>
  createHash('sha256')
    .update(`${(ip ?? '').trim()}\n${(userAgent ?? '').trim()}`)
    .digest('hex');

/** The cache key that remembers a warned client for a day. */
const noticeKey = (userId: string, client: ClientDetails): string =>
  `auth:new-sign-in:${userId}:${fingerprint(client)}`;

/** The cache key that keeps a lockout from mailing on every refused attempt. */
const lockedKey = (userId: string): string => `auth:account-locked:${userId}`;

/**
 * Warns an account about the changes an attacker would make.
 *
 * A new client, a lockout, a password change and an address change each mail
 * the account. The new-client and lockout notices are rate limited, so a
 * browser that signs in repeatedly, or an attacker who keeps trying, cannot
 * turn the mailbox into a second attack. A cache or transport failure never
 * turns a successful flow into an error; a failed read sends the notice rather
 * than hiding the change.
 */
@Injectable()
export class SecurityNotificationsService {
  private readonly logger = new Logger(SecurityNotificationsService.name);

  constructor(
    private readonly mailer: Mailer,
    private readonly cache: CacheService,
  ) {}

  /**
   * Mails a warning for a client the account has not been warned about in the
   * last day. `sent: false` means the client was already warned, or the mail
   * failed.
   */
  notifyNewSignIn(
    user: NoticeRecipient,
    client: ClientDetails,
  ): Promise<{ sent: boolean }> {
    return this.once(
      noticeKey(user.id, client),
      NEW_SIGN_IN_COOLDOWN_MS,
      user.id,
      () =>
        this.deliver(user, () =>
          this.mailer.send(NewSignInMail, {
            to: user.email,
            locale: user.locale ?? undefined,
            data: { email: user.email, ...client, at: new Date() },
          }),
        ),
    );
  }

  /**
   * Mails a warning for a lockout, at most once an hour per account, so every
   * refused attempt during the block does not send another copy.
   */
  notifyAccountLocked(user: NoticeRecipient): Promise<{ sent: boolean }> {
    return this.once(
      lockedKey(user.id),
      ACCOUNT_LOCKED_COOLDOWN_MS,
      user.id,
      () =>
        this.deliver(user, () =>
          this.mailer.send(AccountLockedMail, {
            to: user.email,
            locale: user.locale ?? undefined,
            data: { email: user.email },
          }),
        ),
    );
  }

  /** Tells the account that a new API key now acts as it. */
  notifyApiKeyCreated(
    user: NoticeRecipient,
    keyId?: string,
  ): Promise<{ sent: boolean }> {
    return this.deliver(user, () =>
      this.mailer.send(ApiKeyCreatedMail, {
        to: user.email,
        locale: user.locale ?? undefined,
        data: { email: user.email, keyId },
      }),
    );
  }

  /** Tells the account that its password changed. */
  notifyPasswordChanged(user: NoticeRecipient): Promise<{ sent: boolean }> {
    return this.deliver(user, () =>
      this.mailer.send(PasswordChangedMail, {
        to: user.email,
        locale: user.locale ?? undefined,
        data: { email: user.email },
      }),
    );
  }

  /**
   * Tells the new address that it now owns the account, and the previous one
   * that it no longer does. The old address only hears about a change that
   * really happened, so a caller without the previous value still mails the
   * new address.
   */
  async notifyEmailChanged(
    user: NoticeRecipient,
    previousEmail?: string | null,
  ): Promise<{ sent: boolean }> {
    const sent = await this.deliver(user, () =>
      this.mailer.send(EmailChangedMail, {
        to: user.email,
        locale: user.locale ?? undefined,
        data: { email: user.email },
      }),
    );

    if (previousEmail && previousEmail !== user.email) {
      await this.deliver(user, () =>
        this.mailer.send(EmailChangedOldMail, {
          to: previousEmail,
          locale: user.locale ?? undefined,
          data: { email: previousEmail, newEmail: user.email },
        }),
      );
    }

    return sent;
  }

  /** Sends one notice unless the key says the account already got it. */
  private async once(
    key: string,
    ttl: number,
    userId: string,
    send: () => Promise<{ sent: boolean }>,
  ): Promise<{ sent: boolean }> {
    if (await this.alreadyWarned(key, userId)) {
      return { sent: false };
    }

    const result = await send();

    if (result.sent) {
      await this.remember(key, ttl, userId);
    }

    return result;
  }

  /** A broken cache read sends the notice instead of hiding the change. */
  private async alreadyWarned(key: string, userId: string): Promise<boolean> {
    try {
      return Boolean(await this.cache.get<boolean>(key));
    } catch (error) {
      this.logger.warn(
        `Could not read the security notice key of user ${userId}`,
        error instanceof Error ? error.stack : String(error),
      );

      return false;
    }
  }

  /** A broken write only risks a second notice, never a failed request. */
  private async remember(
    key: string,
    ttl: number,
    userId: string,
  ): Promise<void> {
    try {
      await this.cache.set(key, true, ttl);
    } catch (error) {
      this.logger.warn(
        `Could not store the security notice key of user ${userId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /** Renders and sends one notice, leaving a failure to the log. */
  private async deliver(
    user: NoticeRecipient,
    send: () => Promise<unknown>,
  ): Promise<{ sent: boolean }> {
    try {
      await send();

      return { sent: true };
    } catch (error) {
      this.logger.error(
        `Could not send a security notice to user ${user.id}`,
        error instanceof Error ? error.stack : String(error),
      );

      return { sent: false };
    }
  }
}
