import { Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type {
  Mailable,
  MailRenderContext,
  MailTemplateContent,
} from '@nestjs/mail';

/** The account that just issued an API key, and the key's public id. */
export interface ApiKeyCreatedNotice {
  email: string;
  keyId?: string;
}

/** Tells the account that a new API key now acts as it. */
@Injectable()
export class ApiKeyCreatedMail implements Mailable<ApiKeyCreatedNotice> {
  constructor(private readonly i18n: I18nService) {}

  render(
    { email, keyId }: ApiKeyCreatedNotice,
    { locale }: MailRenderContext,
  ): MailTemplateContent {
    const subject = this.i18n.t('mail.apiKeyCreated.subject', { locale });

    return {
      subject,
      template: 'api-key-created',
      context: { email, keyId, preheader: subject, lang: locale },
    };
  }
}
