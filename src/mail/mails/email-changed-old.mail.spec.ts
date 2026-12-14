import { join } from 'node:path';
import type { I18nService } from '@nestjs/i18n';
import { FileTemplateEngine } from '@nestjs/mail';
import { createMailI18n } from '../../../test/helpers/mail-i18n.js';
import { EmailChangedOldMail } from './email-changed-old.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = { email: 'ada@example.com', newEmail: 'new@example.com' };

const copy = {
  en: [
    'Your email address changed',
    'The account that used ada@example.com now signs in with new@example.com',
    'contact support now',
  ],
  vi: [
    'Địa chỉ email của bạn đã thay đổi',
    'Tài khoản từng dùng ada@example.com nay đăng nhập bằng new@example.com',
    'không còn truy cập được tài khoản',
  ],
  pl: [
    'Twój adres e-mail został zmieniony',
    'Konto, które używało ada@example.com, loguje się teraz jako new@example.com',
    'nie ma już dostępu do konta',
  ],
} as const;

let i18n: I18nService;

beforeAll(async () => {
  i18n = await createMailI18n();
});

const render = (locale: string) =>
  new EmailChangedOldMail(i18n).render(notice, { locale, to: [] });

describe('EmailChangedOldMail', () => {
  it('carries both addresses and the subject', () => {
    const content = render('en');

    expect(content).toMatchObject({
      subject: 'Your email address changed',
      template: 'email-changed-old',
      context: {
        email: notice.email,
        newEmail: notice.newEmail,
        preheader: 'Your email address changed',
      },
    });
  });

  it.each(Object.entries(copy))(
    'translates the %s notice with both addresses',
    async (locale, [subject, moved, warning]) => {
      const content = render(locale);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(content.subject).toBe(subject);
      expect(content.context).toMatchObject({ preheader: subject });
      expect(html).toContain(moved);
      expect(html).toContain(warning);
      expect(text).toContain(moved);
      expect(text).toContain(warning);
      expect(text).not.toContain('<');
    },
  );
});
