import { Injectable } from '@nestjs/common';
import type { Mailable, MailTemplateContent } from '@nestjs/mail';

/** The account whose password just changed. */
export interface PasswordChangedNotice {
  email: string;
}

/** Tells the account that its password changed. */
@Injectable()
export class PasswordChangedMail implements Mailable<PasswordChangedNotice> {
  render({ email }: PasswordChangedNotice): MailTemplateContent {
    return {
      subject: 'Your password changed',
      template: 'password-changed',
      context: { email },
    };
  }
}
