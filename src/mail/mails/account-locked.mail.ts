import { Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type {
  Mailable,
  MailRenderContext,
  MailTemplateContent,
} from '@nestjs/mail';

/** The account that just had too many failed sign-ins. */
export interface AccountLockedNotice {
  email: string;
}

/** Warns the account that sign-in from one client was paused. */
@Injectable()
export class AccountLockedMail implements Mailable<AccountLockedNotice> {
  constructor(private readonly i18n: I18nService) {}

  render(
    { email }: AccountLockedNotice,
    { locale }: MailRenderContext,
  ): MailTemplateContent {
    const subject = this.i18n.t('mail.accountLocked.subject', { locale });

    return {
      subject,
      template: 'account-locked',
      context: { email, preheader: subject, lang: locale },
    };
  }
}
