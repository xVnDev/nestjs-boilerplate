import { Injectable } from '@nestjs/common';
import type { Mailable, MailTemplateContent } from '@nestjs/mail';

/** The address the account now signs in with. */
export interface EmailChangedNotice {
  email: string;
}

/** Tells the account that its address changed. */
@Injectable()
export class EmailChangedMail implements Mailable<EmailChangedNotice> {
  render({ email }: EmailChangedNotice): MailTemplateContent {
    return {
      subject: 'Your email address changed',
      template: 'email-changed',
      context: { email },
    };
  }
}
