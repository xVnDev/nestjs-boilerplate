import type { Mailable, MailTemplateContent } from '@nestjs/mail';
import type { MagicLink } from '@nestjs/authentication';

export class MagicLinkMail implements Mailable<MagicLink> {
  render({ url, code, expiresAt }: MagicLink): MailTemplateContent {
    return {
      subject: 'Sign in to your account',
      template: 'magic-link',
      context: {
        url,
        code,
        expiresAt: expiresAt.toISOString(),
        preheader: 'Sign in to your account',
      },
    };
  }
}
