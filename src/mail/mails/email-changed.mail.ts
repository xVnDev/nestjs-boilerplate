import { Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type {
  Mailable,
  MailRenderContext,
  MailTemplateContent,
} from '@nestjs/mail';

/** The address the account now signs in with. */
export interface EmailChangedNotice {
  email: string;
}

/** Tells the account that its address changed. */
@Injectable()
export class EmailChangedMail implements Mailable<EmailChangedNotice> {
  constructor(private readonly i18n: I18nService) {}

  render(
    { email }: EmailChangedNotice,
    { locale }: MailRenderContext,
  ): MailTemplateContent {
    const subject = this.i18n.t('mail.emailChanged.subject', { locale });

    return {
      subject,
      template: 'email-changed',
      context: { email, preheader: subject, lang: locale },
    };
  }
}
