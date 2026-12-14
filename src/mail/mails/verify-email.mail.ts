import { Injectable } from '@nestjs/common';
import type { EmailVerificationLink } from '@nestjs/authentication';
import type { Mailable, MailTemplateContent } from '@nestjs/mail';

/** The link that proves an address belongs to its owner. */
@Injectable()
export class VerifyEmailMail implements Mailable<EmailVerificationLink> {
  render({ url, expiresAt }: EmailVerificationLink): MailTemplateContent {
    return {
      subject: 'Verify your email address',
      template: 'verify-email',
      context: {
        url,
        expiresAt: expiresAt.toISOString(),
        preheader: 'Confirm your email address',
      },
    };
  }
}
