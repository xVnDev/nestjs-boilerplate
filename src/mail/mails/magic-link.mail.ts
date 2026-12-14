import type { MagicLink } from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type {
  Mailable,
  MailRenderContext,
  MailTemplateContent,
} from '@nestjs/mail';

/** The sign-in link, and the code when one was issued. */
@Injectable()
export class MagicLinkMail implements Mailable<MagicLink> {
  constructor(private readonly i18n: I18nService) {}

  render(
    { url, code, expiresAt }: MagicLink,
    { locale }: MailRenderContext,
  ): MailTemplateContent {
    const subject = this.i18n.t('mail.magicLink.subject', { locale });

    return {
      subject,
      template: 'magic-link',
      context: {
        url,
        code,
        expiresAt: expiresAt.toISOString(),
        preheader: subject,
        lang: locale,
      },
    };
  }
}
