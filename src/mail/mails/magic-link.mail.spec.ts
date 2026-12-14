import { join } from 'node:path';
import type { I18nService } from '@nestjs/i18n';
import { FileTemplateEngine } from '@nestjs/mail';
import { createMailI18n } from '../../../test/helpers/mail-i18n.js';
import { MagicLinkMail } from './magic-link.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const link = {
  email: 'ada@example.com',
  url: 'https://app.test/magic-link?token=abc',
  expiresAt: new Date('2026-01-02T00:00:00.000Z'),
};

const copy = {
  en: [
    'Sign in to your account',
    'Sign in to your account',
    'If you did not request this',
  ],
  vi: [
    'Đăng nhập vào tài khoản của bạn',
    'Đăng nhập vào tài khoản của bạn',
    'Nếu bạn không yêu cầu',
  ],
  pl: [
    'Zaloguj się do swojego konta',
    'Zaloguj się do swojego konta',
    'Jeśli to nie Ty',
  ],
} as const;

let i18n: I18nService;

beforeAll(async () => {
  i18n = await createMailI18n();
});

const render = (locale: string, code?: string) =>
  new MagicLinkMail(i18n).render({ ...link, code }, { locale, to: [] });

describe('MagicLinkMail', () => {
  it.each(Object.entries(copy))(
    'translates the %s link alone when no code was issued',
    async (locale, [subject, action, decline]) => {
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
      expect(html).toContain(decline);
      expect(html).not.toContain('Or enter this code');
      expect(html).not.toContain('Hoặc nhập mã này');
      expect(html).not.toContain('Albo wpisz ten kod');
      expect(text).toContain(link.url);
      expect(text).not.toContain('Or enter this code');
      expect(text).not.toContain('Hoặc nhập mã này');
      expect(text).not.toContain('Albo wpisz ten kod');
    },
  );

  it.each(Object.entries(copy))(
    'translates the %s code alongside the link',
    async (locale, [subject, action]) => {
      const content = render(locale, '123456');
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(content.subject).toBe(subject);
      expect(html).toContain('123456');
      expect(html).toContain(action);
      expect(text).toContain('123456');
    },
  );

  it('carries the link, code, expiry and preheader', () => {
    const content = render('en', '123456');

    expect(content).toMatchObject({
      subject: 'Sign in to your account',
      template: 'magic-link',
      context: {
        url: link.url,
        code: '123456',
        expiresAt: link.expiresAt.toISOString(),
        preheader: 'Sign in to your account',
      },
    });
  });
});
