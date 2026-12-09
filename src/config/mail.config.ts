import { registerAs } from '@nestjs/config';
import {
  FileMailTransport,
  FileTemplateEngine,
  LogMailTransport,
  ResendTransport,
  SmtpTransport,
} from '@nestjs/mail';
import type { MailModuleRootOptions, MailTransport } from '@nestjs/mail';
import { join } from 'node:path';
import { z } from 'zod';

const transportKind = () =>
  z
    .enum(['file', 'log', 'smtp', 'resend'])
    .default('file')
    .parse(process.env.MAIL_TRANSPORT);

/**
 * The transport that carries mail out of the application.
 *
 * `file` (the default) writes `.eml` files to `MAIL_DIRECTORY` instead of sending
 * them, so development never mails a real person. `log` logs the envelope and
 * body, for demos. `smtp` and `resend` are the production choices, and each
 * fails at startup when its credentials are missing.
 */
const mailTransport = (): MailTransport => {
  switch (transportKind()) {
    case 'file':
      return new FileMailTransport({
        directory: process.env.MAIL_DIRECTORY || 'var/mail',
      });
    case 'log':
      return new LogMailTransport();
    case 'smtp': {
      const url = process.env.SMTP_URL;
      if (!url) {
        throw new Error('SMTP_URL is required when MAIL_TRANSPORT is "smtp"');
      }
      // STARTTLS on 587, TLS on 465; connections are reused across messages.
      return new SmtpTransport({ url, pool: true });
    }
    case 'resend': {
      const apiKey = process.env.RESEND_API_KEY;
      if (!apiKey) {
        throw new Error(
          'RESEND_API_KEY is required when MAIL_TRANSPORT is "resend"',
        );
      }
      return new ResendTransport({ apiKey });
    }
  }
};

/**
 * Mail delivery options, shared by every mail class the app sends.
 *
 * Bodies are HTML files under `src/mail/templates`, wrapped in `layout.html`
 * and localized by file name (`order-confirmation.pl.html`). Outside production
 * the templates are read again for every mail, so edits show up without a
 * restart. Failed sends retry with jittered exponential backoff.
 *
 * `MailModule.forRoot()` registers `Mailer` globally: inject it and call
 * `send(MailClass, { to, data })`, or `render()` to preview a mail without
 * sending it.
 *
 * @see https://docs.nestjs.com/application/mail
 */
export const mailOptions = (): MailModuleRootOptions => {
  const retryEnabled = z
    .stringbool()
    .default(true)
    .parse(process.env.MAIL_RETRY_ENABLED);

  return {
    transport: mailTransport(),
    templates: new FileTemplateEngine({
      dir: join(import.meta.dirname, '..', 'mail', 'templates'),
      layout: 'layout',
      cache: process.env.NODE_ENV === 'production',
    }),
    from: process.env.MAIL_FROM || 'nestjs-boilerplate <no-reply@example.com>',
    retry: retryEnabled
      ? {
          attempts: z.coerce
            .number()
            .int()
            .positive()
            .default(3)
            .parse(process.env.MAIL_RETRY_ATTEMPTS),
          backoff: {
            delay: z.coerce
              .number()
              .int()
              .min(0)
              .default(1_000)
              .parse(process.env.MAIL_RETRY_DELAY_MS),
            maxDelay: z.coerce
              .number()
              .int()
              .min(0)
              .default(30_000)
              .parse(process.env.MAIL_RETRY_MAX_DELAY_MS),
          },
        }
      : false,
  };
};

export const mailConfig = registerAs('mail', mailOptions);
