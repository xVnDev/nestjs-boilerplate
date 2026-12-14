import { join } from 'node:path';
import type { I18nService } from '@nestjs/i18n';
import { FileTemplateEngine } from '@nestjs/mail';
import { createMailI18n } from '../../../test/helpers/mail-i18n.js';
import { AccountLockedMail } from './account-locked.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = { email: 'ada@example.com' };

const copy = {
  en: [
    'Sign-in attempts to your account are paused',
    'Too many sign-in attempts failed for ada@example.com',
    'Change your password',
  ],
  vi: [
    'Các lần đăng nhập vào tài khoản đang tạm dừng',
    'Quá nhiều lần đăng nhập thất bại cho ada@example.com',
    'Hãy đổi mật khẩu',
  ],
  pl: [
    'Próby logowania do Twojego konta zostały wstrzymane',
    'Zbyt wiele prób logowania do ada@example.com',
    'Zmień hasło',
  ],
} as const;

let i18n: I18nService;

beforeAll(async () => {
  i18n = await createMailI18n();
});

const render = (locale: string) =>
  new AccountLockedMail(i18n).render(notice, { locale, to: [] });

describe('AccountLockedMail', () => {
  it('carries the account and the subject', () => {
    const content = render('en');

    expect(content).toMatchObject({
      subject: 'Sign-in attempts to your account are paused',
      template: 'account-locked',
      context: {
        email: notice.email,
        preheader: 'Sign-in attempts to your account are paused',
      },
    });
  });

  it.each(Object.entries(copy))(
    'translates the %s notice with the paused client and the advice',
    async (locale, [subject, paused, advice]) => {
      const content = render(locale);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(content.subject).toBe(subject);
      expect(content.context).toMatchObject({ preheader: subject });
      expect(html).toContain(paused);
      expect(html).toContain(advice);
      expect(text).toContain(paused);
      expect(text).toContain(advice);
      expect(text).not.toContain('<');
    },
  );
});
