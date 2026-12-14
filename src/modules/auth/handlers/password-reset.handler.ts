import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  PasswordResetHandler,
  type PasswordResetAccount,
  type PasswordResetLink,
} from '@nestjs/authentication';
import { Mailer } from '@nestjs/mail';
import { PasswordResetMail } from '../../../mail/mails/password-reset.mail.js';
import { UsersRepository } from '../../users/users.repository.js';

/**
 * Finds the account behind a reset request, delivers the link, and stores the
 * new password's hash. The package owns the tokens, the timing and the
 * sign-out; this class is the app's side of the contract.
 */
@Injectable()
export class AuthPasswordResetHandler extends PasswordResetHandler {
  constructor(
    private readonly users: UsersRepository,
    private readonly mailer: Mailer,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('passwordReset', this);
  }

  async findUser(email: string): Promise<PasswordResetAccount | null> {
    return (await this.users.findCredentials(email)) ?? null;
  }

  async send(link: PasswordResetLink): Promise<void> {
    const user = await this.users.findById(link.userId);

    await this.mailer.send(PasswordResetMail, {
      to: link.email,
      data: link,
      locale: user?.locale,
    });
  }

  updatePassword(userId: string, passwordHash: string): Promise<void> {
    return this.users.changePassword(userId, passwordHash);
  }
}
