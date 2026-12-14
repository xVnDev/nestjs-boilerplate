import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  EmailVerificationHandler,
  type EmailVerificationLink,
} from '@nestjs/authentication';
import { Mailer } from '@nestjs/mail';
import { VerifyEmailMail } from '../../../mail/mails/verify-email.mail.js';
import { UsersRepository } from '../../users/users.repository.js';

/**
 * Delivers verification links and records the verified address. The package
 * stores and burns the tokens; this class is the app's side of the contract,
 * and registers itself with the authentication registry.
 */
@Injectable()
export class AuthEmailVerificationHandler extends EmailVerificationHandler {
  constructor(
    private readonly users: UsersRepository,
    private readonly mailer: Mailer,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('emailVerification', this);
  }

  async send(link: EmailVerificationLink): Promise<void> {
    const user = await this.users.findById(link.userId);

    await this.mailer.send(VerifyEmailMail, {
      to: link.email,
      data: link,
      locale: user?.locale,
    });
  }

  /** One conditional update: the link works only while the address is current. */
  markVerified(userId: string, email: string): Promise<boolean> {
    return this.users.markEmailVerified(userId, email);
  }
}
