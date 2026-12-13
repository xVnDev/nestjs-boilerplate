import { Injectable } from '@nestjs/common';
import type { Mailable, MailContent } from '@nestjs/mail';

/** The address the account now signs in with. */
export interface EmailChangedNotice {
  email: string;
}

/** Tells the account that its address changed. */
@Injectable()
export class EmailChangedMail implements Mailable<EmailChangedNotice> {
  render({ email }: EmailChangedNotice): MailContent {
    return {
      subject: 'Your email address changed',
      text:
        `Hello,\n\n` +
        `The email address of your account just changed to ${email}. Sign in ` +
        `with the new address from now on.\n\n` +
        `If this was not you, reset the password of the old address and ` +
        `contact support.\n`,
    };
  }
}
