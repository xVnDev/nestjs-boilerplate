import { join } from 'node:path';
import type { I18nService } from '@nestjs/i18n';
import { FileTemplateEngine } from '@nestjs/mail';
import { createMailI18n } from '../../../test/helpers/mail-i18n.js';
import { NewSignInMail } from './new-sign-in.mail.js';
import type { NewSignInNotice } from './new-sign-in.mail.js';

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
  en: [
    'New sign-in to your account',
    'A new client just signed in',
    'If this was you',
  ],
  vi: [
    'Đăng nhập mới vào tài khoản của bạn',
    'Một thiết bị mới vừa đăng nhập',
    'Nếu là bạn',
  ],
  pl: [
    'Nowe logowanie do Twojego konta',
    'Nowe urządzenie właśnie zalogowało się',
    'Jeśli to Ty',
  ],
} as const;

let i18n: I18nService;

beforeAll(async () => {
  i18n = await createMailI18n();
});

const render = (locale: string, data: NewSignInNotice = notice) =>
  new NewSignInMail(i18n).render(data, { locale, to: [] });

describe('NewSignInMail', () => {
  it.each(Object.entries(copy))(
    'translates the %s client details into the shared layout',
    async (locale, [subject, intro, reassurance]) => {
      const content = render(locale);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(content.subject).toBe(subject);
      expect(content.context).toMatchObject({ preheader: subject });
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
    const content = render('en');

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
    const content = render('en', { ...notice, ip: null, userAgent: null });

    expect(content.context).toMatchObject({
      ip: 'unknown',
      userAgent: 'unknown',
      at: '2026-01-02T03:04:05.000Z',
    });
  });
});
