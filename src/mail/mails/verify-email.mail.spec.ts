import { join } from 'node:path';
import type { I18nService } from '@nestjs/i18n';
import { FileTemplateEngine } from '@nestjs/mail';
import { createMailI18n } from '../../../test/helpers/mail-i18n.js';
import { VerifyEmailMail } from './verify-email.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const link = {
  userId: 'user',
  email: 'ada@example.com',
  url: 'https://app.test/verify-email?token=verify',
  expiresAt: new Date('2026-01-02T00:00:00.000Z'),
};

const copy = {
  en: [
    'Verify your email address',
    'Verify email address',
    'If you did not create an account',
  ],
  vi: [
    'Xác minh địa chỉ email',
    'Xác minh địa chỉ email',
    'Nếu bạn không tạo tài khoản',
  ],
  pl: [
    'Zweryfikuj adres e-mail',
    'Zweryfikuj adres e-mail',
    'Jeśli nie zakładałeś konta',
  ],
} as const;

let i18n: I18nService;

beforeAll(async () => {
  i18n = await createMailI18n();
});

const render = (locale: string) =>
  new VerifyEmailMail(i18n).render(link, { locale, to: [] });

describe('VerifyEmailMail', () => {
  it('carries the link, its expiry and a preheader', () => {
    const content = render('en');

    expect(content).toMatchObject({
      subject: 'Verify your email address',
      template: 'verify-email',
      context: {
        url: link.url,
        expiresAt: link.expiresAt.toISOString(),
        preheader: 'Verify your email address',
      },
    });
  });

  it.each(Object.entries(copy))(
    'translates the %s subject and body',
    async (locale, [subject, action, optOut]) => {
      const content = render(locale);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(content.subject).toBe(subject);
      expect(content.context).toMatchObject({ preheader: subject });
      expect(html).toContain(`href="${link.url}"`);
      expect(html).toContain(link.expiresAt.toISOString());
      expect(html).toContain(action);
      expect(html).toContain(optOut);
      expect(text).toContain(link.url);
      expect(text).toContain(link.expiresAt.toISOString());
      expect(text).toContain(action);
      expect(text).toContain(optOut);
    },
  );
});
