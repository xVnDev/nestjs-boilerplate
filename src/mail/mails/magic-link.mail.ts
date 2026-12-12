import type { Mailable, MailContent } from '@nestjs/mail';
import type { MagicLink } from '@nestjs/authentication';

export class MagicLinkMail implements Mailable<MagicLink> {
  readonly subject = 'Sign in to your account';

  render({ url, code, expiresAt }: MagicLink): MailContent {
    const codeLine = code ? `\n\nOr enter this code: ${code}` : '';
    return {
      subject: this.subject,
      text:
        `Sign in by opening this link (expires ${expiresAt.toISOString()}):\n\n${url}${codeLine}\n\n` +
        'If you did not request this, you can ignore this email.',
      html: `<p>Sign in by opening this link (expires ${expiresAt.toISOString()}):</p>
<p><a href="${url}">${url}</a></p>${code ? `<p>Or enter this code: <strong>${code}</strong></p>` : ''}
<p>If you did not request this, you can ignore this email.</p>`,
    };
  }
}
