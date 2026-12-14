import { Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type {
  Mailable,
  MailRenderContext,
  MailTemplateContent,
} from '@nestjs/mail';

/** The address the account no longer signs in with. */
export interface EmailChangedOldNotice {
  email: string;
  newEmail: string;
}

/**
 * Tells the previous address that it left the account, so an owner who did not
 * make the change learns about it even though the new address now owns it.
 */
@Injectable()
export class EmailChangedOldMail implements Mailable<EmailChangedOldNotice> {
  constructor(private readonly i18n: I18nService) {}

  render(
    { email, newEmail }: EmailChangedOldNotice,
    { locale }: MailRenderContext,
  ): MailTemplateContent {
    const subject = this.i18n.t('mail.emailChangedOld.subject', { locale });

    return {
      subject,
      template: 'email-changed-old',
      context: { email, newEmail, preheader: subject, lang: locale },
    };
  }
}
