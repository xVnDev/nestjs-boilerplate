import { Injectable } from '@nestjs/common';
import type { Mailable, MailContent } from '@nestjs/mail';

/** The address the account no longer signs in with. */
export interface EmailChangedOldNotice {
  email: string;
  newEmail: string;
}

/**
 * Tells the previous address that it left the account, so an owner who did not
 * make the change learns about it even though the new address now owns it.
 */
@Injectable()
export class EmailChangedOldMail implements Mailable<EmailChangedOldNotice> {
  render({ email, newEmail }: EmailChangedOldNotice): MailContent {
    return {
      subject: 'Your email address changed',
      text:
        `Hello,\n\n` +
        `The account that used ${email} now signs in with ${newEmail}. This ` +
        `address no longer reaches the account.\n\n` +
        `If this was not you, contact support now.\n`,
    };
  }
}
