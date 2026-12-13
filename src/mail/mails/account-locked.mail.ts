import { Injectable } from '@nestjs/common';
import type { Mailable, MailContent } from '@nestjs/mail';

/** The account that just had too many failed sign-ins. */
export interface AccountLockedNotice {
  email: string;
}

/** Warns the account that sign-in from one client was paused. */
@Injectable()
export class AccountLockedMail implements Mailable<AccountLockedNotice> {
  render({ email }: AccountLockedNotice): MailContent {
    return {
      subject: 'Sign-in attempts to your account are paused',
      text:
        `Hello,\n\n` +
        `Too many sign-in attempts failed for ${email} from one client, so ` +
        `sign-in from it is paused for a while.\n\n` +
        `If this was not you, someone may be trying passwords. Change your ` +
        `password when you can sign in again.\n`,
    };
  }
}
