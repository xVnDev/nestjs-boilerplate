import { join } from 'node:path';
import { FileTemplateEngine } from '@nestjs/mail';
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
  en: ['Sign in to your account', 'If you did not request this'],
  vi: ['Đăng nhập vào tài khoản của bạn', 'Nếu bạn không yêu cầu'],
  pl: ['Zaloguj się do swojego konta', 'Jeśli to nie Ty'],
} as const;

describe('MagicLinkMail', () => {
  it.each(Object.entries(copy))(
    'renders the %s link alone when no code was issued',
    async (locale, [action, decline]) => {
      const content = new MagicLinkMail().render(link);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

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
    'renders the %s code alongside the link',
    async (locale, [action]) => {
      const content = new MagicLinkMail().render({ ...link, code: '123456' });
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(html).toContain('123456');
      expect(html).toContain(action);
      expect(text).toContain('123456');
    },
  );

  it('carries the link, code, expiry and preheader', () => {
    const content = new MagicLinkMail().render({ ...link, code: '123456' });

    expect(content).toMatchObject({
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
