import { Injectable } from '@nestjs/common';
import type { PasswordResetLink } from '@nestjs/authentication';
import { I18nService } from '@nestjs/i18n';
import type {
  Mailable,
  MailRenderContext,
  MailTemplateContent,
} from '@nestjs/mail';

/** The link with which a user chooses a new password. */
@Injectable()
export class PasswordResetMail implements Mailable<PasswordResetLink> {
  constructor(private readonly i18n: I18nService) {}

  render(
    { url, expiresAt }: PasswordResetLink,
    { locale }: MailRenderContext,
  ): MailTemplateContent {
    const subject = this.i18n.t('mail.passwordReset.subject', { locale });

    return {
      subject,
      template: 'password-reset',
      context: {
        url,
        expiresAt: expiresAt.toISOString(),
        preheader: subject,
        lang: locale,
      },
    };
  }
}
