import { Injectable } from '@nestjs/common';
import type { Mailable, MailTemplateContent } from '@nestjs/mail';

/** The details of a sign-in the account has not seen before. */
export interface NewSignInNotice {
  email: string;
  ip: string | null;
  userAgent: string | null;
  at: Date;
}

/** Warns an account that a new client just signed in. */
@Injectable()
export class NewSignInMail implements Mailable<NewSignInNotice> {
  render({ ip, userAgent, at }: NewSignInNotice): MailTemplateContent {
    return {
      subject: 'New sign-in to your account',
      template: 'new-sign-in',
      context: {
        ip: ip ?? 'unknown',
        userAgent: userAgent ?? 'unknown',
        at: at.toISOString(),
      },
    };
  }
}
