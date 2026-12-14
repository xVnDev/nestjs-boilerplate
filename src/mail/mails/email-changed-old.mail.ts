import { Injectable } from '@nestjs/common';
import type { Mailable, MailTemplateContent } from '@nestjs/mail';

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
  render({ email, newEmail }: EmailChangedOldNotice): MailTemplateContent {
    return {
      subject: 'Your email address changed',
      template: 'email-changed-old',
      context: { email, newEmail },
    };
  }
}
