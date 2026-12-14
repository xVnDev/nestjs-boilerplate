import { Injectable } from '@nestjs/common';
import type { PasswordResetLink } from '@nestjs/authentication';
import type { Mailable, MailTemplateContent } from '@nestjs/mail';

/** The link with which a user chooses a new password. */
@Injectable()
export class PasswordResetMail implements Mailable<PasswordResetLink> {
  render({ url, expiresAt }: PasswordResetLink): MailTemplateContent {
    return {
      subject: 'Reset your password',
      template: 'password-reset',
      context: {
        url,
        expiresAt: expiresAt.toISOString(),
        preheader: 'Reset your password',
      },
    };
  }
}
