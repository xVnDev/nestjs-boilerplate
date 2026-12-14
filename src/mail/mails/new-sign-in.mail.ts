import { Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type {
  Mailable,
  MailRenderContext,
  MailTemplateContent,
} from '@nestjs/mail';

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
  constructor(private readonly i18n: I18nService) {}

  render(
    { ip, userAgent, at }: NewSignInNotice,
    { locale }: MailRenderContext,
  ): MailTemplateContent {
    const subject = this.i18n.t('mail.newSignIn.subject', { locale });

    return {
      subject,
      template: 'new-sign-in',
      context: {
        ip: ip ?? 'unknown',
        userAgent: userAgent ?? 'unknown',
        at: at.toISOString(),
        preheader: subject,
        lang: locale,
      },
    };
  }
}
