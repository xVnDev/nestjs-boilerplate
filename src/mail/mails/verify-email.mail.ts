import { Injectable } from '@nestjs/common';
import type { EmailVerificationLink } from '@nestjs/authentication';
import { I18nService } from '@nestjs/i18n';
import type {
  Mailable,
  MailRenderContext,
  MailTemplateContent,
} from '@nestjs/mail';

/** The verification link sent to a new address. */
@Injectable()
export class VerifyEmailMail implements Mailable<EmailVerificationLink> {
  constructor(private readonly i18n: I18nService) {}

  render(
    { url, expiresAt }: EmailVerificationLink,
    { locale }: MailRenderContext,
  ): MailTemplateContent {
    return {
      subject: this.i18n.t('mail.verifyEmail.subject', { locale }),
      template: 'verify-email',
      context: {
        url,
        expiresAt: expiresAt.toISOString(),
        preheader: this.i18n.t('mail.verifyEmail.subject', { locale }),
      },
    };
  }
}
