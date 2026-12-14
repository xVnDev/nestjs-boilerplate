import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  MagicLinkHandler,
  type MagicLink,
  type MagicLinkAccount,
} from '@nestjs/authentication';
import { Mailer } from '@nestjs/mail';
import { MagicLinkMail } from '../../../mail/mails/magic-link.mail.js';
import { UsersRepository } from '../../users/users.repository.js';

/**
 * Delivers magic links and resolves the account for a magic-link email.
 * Only verified accounts are eligible (prevents account pre-hijacking).
 */
@Injectable()
export class AuthMagicLinkHandler extends MagicLinkHandler {
  constructor(
    private readonly users: UsersRepository,
    private readonly mailer: Mailer,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('magicLink', this);
  }

  async send(link: MagicLink): Promise<void> {
    const user = await this.users.findByEmail(link.email);

    await this.mailer.send(MagicLinkMail, {
      to: link.email,
      data: link,
      locale: user?.locale,
    });
  }

  async resolveUser(email: string): Promise<MagicLinkAccount | null> {
    const user = await this.users.findByEmail(email);
    if (!user || !user.emailVerified) {
      return null;
    }
    return { id: user.id, email: user.email };
  }
}
