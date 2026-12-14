import { join } from 'node:path';
import { FileTemplateEngine } from '@nestjs/mail';
import { NewSignInMail } from './new-sign-in.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = {
  email: 'ada@example.com',
  ip: '203.0.113.7',
  userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Firefox/128.0',
  at: new Date('2026-01-02T03:04:05.000Z'),
};

const copy = {
  en: ['A new client just signed in', 'If this was you'],
  vi: ['Một thiết bị mới vừa đăng nhập', 'Nếu là bạn'],
  pl: ['Nowe urządzenie właśnie zalogowało się', 'Jeśli to Ty'],
} as const;

describe('NewSignInMail', () => {
  it.each(Object.entries(copy))(
    'renders the %s client details into the shared layout',
    async (locale, [intro, reassurance]) => {
      const content = new NewSignInMail().render(notice);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(html).toContain(intro);
      expect(html).toContain(reassurance);
      expect(html).toContain(notice.ip);
      expect(html).toContain(notice.userAgent);
      expect(html).toContain('2026-01-02T03:04:05.000Z');
      expect(text).toContain(intro);
      expect(text).toContain(notice.ip);
      expect(text).toContain(notice.userAgent);
      expect(text).toContain('2026-01-02T03:04:05.000Z');
      expect(text).not.toContain('<');
    },
  );

  it('carries the client details and the subject', () => {
    const content = new NewSignInMail().render(notice);

    expect(content).toMatchObject({
      subject: 'New sign-in to your account',
      template: 'new-sign-in',
      context: {
        ip: notice.ip,
        userAgent: notice.userAgent,
        at: '2026-01-02T03:04:05.000Z',
      },
    });
  });

  it('marks a missing address or user agent as unknown', () => {
    const content = new NewSignInMail().render({
      ...notice,
      ip: null,
      userAgent: null,
    });

    expect(content.context).toEqual({
      ip: 'unknown',
      userAgent: 'unknown',
      at: '2026-01-02T03:04:05.000Z',
    });
  });
});
