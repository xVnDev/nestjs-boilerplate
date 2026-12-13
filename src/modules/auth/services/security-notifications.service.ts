import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import { CacheService } from '../../../common/cache/cache.service.js';
import { NewSignInMail } from '../../../mail/mails/new-sign-in.mail.js';
import type { ClientDetails } from '../events/security-events.js';

/** One warning per account and client per day. */
export const NEW_SIGN_IN_COOLDOWN_MS = 24 * 60 * 60 * 1_000;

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

/**
 * Warns an account when a client it has not seen signs in.
 *
 * A notice is sent at most once a day per account and client, so a browser
 * that signs in repeatedly is not mailed every time. The cache answers that
 * question, and both the cache and the transport are allowed to fail: a mail
 * outage never turns a successful sign-in into an error. A failed read sends
 * the notice rather than hiding a new client.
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
  async notifyNewSignIn(
    user: { id: string; email: string },
    client: ClientDetails,
  ): Promise<{ sent: boolean }> {
    const key = noticeKey(user.id, client);

    if (await this.alreadyWarned(key, user.id)) {
      return { sent: false };
    }

    try {
      await this.mailer.send(NewSignInMail, {
        to: user.email,
        data: { email: user.email, ...client, at: new Date() },
      });
    } catch (error) {
      this.logger.error(
        `Could not warn user ${user.id} about a new sign-in`,
        error instanceof Error ? error.stack : String(error),
      );

      return { sent: false };
    }

    await this.remember(key, user.id);

    return { sent: true };
  }

  /** A broken cache read sends the notice instead of hiding the client. */
  private async alreadyWarned(key: string, userId: string): Promise<boolean> {
    try {
      return Boolean(await this.cache.get<boolean>(key));
    } catch (error) {
      this.logger.warn(
        `Could not read the new sign-in key of user ${userId}`,
        error instanceof Error ? error.stack : String(error),
      );

      return false;
    }
  }

  /** A broken write only risks a second notice, never a failed sign-in. */
  private async remember(key: string, userId: string): Promise<void> {
    try {
      await this.cache.set(key, true, NEW_SIGN_IN_COOLDOWN_MS);
    } catch (error) {
      this.logger.warn(
        `Could not store the new sign-in key of user ${userId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
