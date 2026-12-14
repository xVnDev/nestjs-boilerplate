import { join } from 'node:path';
import type { I18nService } from '@nestjs/i18n';
import { FileTemplateEngine } from '@nestjs/mail';
import { createMailI18n } from '../../../test/helpers/mail-i18n.js';
import { PasswordResetMail } from './password-reset.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const link = {
  userId: 'user',
  email: 'ada@example.com',
  url: 'https://app.test/reset-password?token=reset',
  expiresAt: new Date('2026-01-02T00:00:00.000Z'),
};

const copy = {
  en: ['Reset your password', 'Reset password', 'If you did not ask for this'],
  vi: [
    'Đặt lại mật khẩu',
    'Đặt lại mật khẩu',
    'mật khẩu của bạn vẫn không đổi',
  ],
  pl: ['Zresetuj hasło', 'Zresetuj hasło', 'Twoje hasło pozostaje bez zmian'],
} as const;

let i18n: I18nService;

beforeAll(async () => {
  i18n = await createMailI18n();
});

const render = (locale: string) =>
  new PasswordResetMail(i18n).render(link, { locale, to: [] });

describe('PasswordResetMail', () => {
  it('carries the link, its expiry and a preheader', () => {
    const content = render('en');

    expect(content).toMatchObject({
      subject: 'Reset your password',
      template: 'password-reset',
      context: {
        url: link.url,
        expiresAt: link.expiresAt.toISOString(),
        preheader: 'Reset your password',
      },
    });
  });

  it.each(Object.entries(copy))(
    'translates the %s subject, expiry and unchanged-password note',
    async (locale, [subject, action, unchanged]) => {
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
      expect(html).toContain(unchanged);
      expect(text).toContain(link.url);
      expect(text).toContain(link.expiresAt.toISOString());
      expect(text).toContain(action);
      expect(text).toContain(unchanged);
    },
  );
});
