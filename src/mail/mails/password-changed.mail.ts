import { Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type {
  Mailable,
  MailRenderContext,
  MailTemplateContent,
} from '@nestjs/mail';

/** The account whose password just changed. */
export interface PasswordChangedNotice {
  email: string;
}

/** Tells the account that its password changed. */
@Injectable()
export class PasswordChangedMail implements Mailable<PasswordChangedNotice> {
  constructor(private readonly i18n: I18nService) {}

  render(
    { email }: PasswordChangedNotice,
    { locale }: MailRenderContext,
  ): MailTemplateContent {
    const subject = this.i18n.t('mail.passwordChanged.subject', { locale });

    return {
      subject,
      template: 'password-changed',
      context: { email, preheader: subject, lang: locale },
    };
  }
}
