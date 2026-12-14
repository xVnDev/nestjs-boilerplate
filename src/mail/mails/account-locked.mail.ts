import { Injectable } from '@nestjs/common';
import type { Mailable, MailTemplateContent } from '@nestjs/mail';

/** The account that just had too many failed sign-ins. */
export interface AccountLockedNotice {
  email: string;
}

/** Warns the account that sign-in from one client was paused. */
@Injectable()
export class AccountLockedMail implements Mailable<AccountLockedNotice> {
  render({ email }: AccountLockedNotice): MailTemplateContent {
    return {
      subject: 'Sign-in attempts to your account are paused',
      template: 'account-locked',
      context: { email },
    };
  }
}
