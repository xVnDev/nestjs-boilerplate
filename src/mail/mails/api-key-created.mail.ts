import { Injectable } from '@nestjs/common';
import type { Mailable, MailTemplateContent } from '@nestjs/mail';

/** The account that just issued an API key, and the key's public id. */
export interface ApiKeyCreatedNotice {
  email: string;
  keyId?: string;
}

/** Tells the account that a new API key now acts as it. */
@Injectable()
export class ApiKeyCreatedMail implements Mailable<ApiKeyCreatedNotice> {
  render({ email, keyId }: ApiKeyCreatedNotice): MailTemplateContent {
    return {
      subject: 'A new API key was created',
      template: 'api-key-created',
      context: { email, keyId },
    };
  }
}
