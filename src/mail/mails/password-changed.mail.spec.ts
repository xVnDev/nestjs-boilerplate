import { join } from 'node:path';
import type { I18nService } from '@nestjs/i18n';
import { FileTemplateEngine } from '@nestjs/mail';
import { createMailI18n } from '../../../test/helpers/mail-i18n.js';
import { PasswordChangedMail } from './password-changed.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = { email: 'ada@example.com' };

const copy = {
  en: [
    'Your password changed',
    'The password of ada@example.com just changed',
    'every other session was signed',
  ],
  vi: [
    'Mật khẩu của bạn đã thay đổi',
    'Mật khẩu của ada@example.com vừa thay đổi',
    'mọi phiên khác đã bị đăng xuất',
  ],
  pl: [
    'Twoje hasło zostało zmienione',
    'Hasło do ada@example.com zostało właśnie zmienione',
    'wszystkie inne sesje',
  ],
} as const;

let i18n: I18nService;

beforeAll(async () => {
  i18n = await createMailI18n();
});

const render = (locale: string) =>
  new PasswordChangedMail(i18n).render(notice, { locale, to: [] });

describe('PasswordChangedMail', () => {
  it('carries the account and the subject', () => {
    const content = render('en');

    expect(content).toMatchObject({
      subject: 'Your password changed',
      template: 'password-changed',
      context: { email: notice.email, preheader: 'Your password changed' },
    });
  });

  it.each(Object.entries(copy))(
    'translates the %s notice with the account and the sign-out',
    async (locale, [subject, changed, signedOut]) => {
      const content = render(locale);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(content.subject).toBe(subject);
      expect(content.context).toMatchObject({ preheader: subject });
      expect(html).toContain(notice.email);
      expect(html).toContain(changed);
      expect(html).toContain(signedOut);
      expect(text).toContain(notice.email);
      expect(text).toContain(changed);
      expect(text).toContain(signedOut);
      expect(text).not.toContain('<');
    },
  );
});
