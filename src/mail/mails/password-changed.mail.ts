import { Injectable } from '@nestjs/common';
import type { Mailable, MailContent } from '@nestjs/mail';

/** The account whose password just changed. */
export interface PasswordChangedNotice {
  email: string;
}

/** Tells the account that its password changed. */
@Injectable()
export class PasswordChangedMail implements Mailable<PasswordChangedNotice> {
  render({ email }: PasswordChangedNotice): MailContent {
    return {
      subject: 'Your password changed',
      text:
        `Hello,\n\n` +
        `The password of ${email} just changed, and every other session was ` +
        `signed out.\n\n` +
        `If this was not you, reset your password now and contact support.\n`,
    };
  }
}
