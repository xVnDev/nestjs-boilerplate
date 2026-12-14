import { join } from 'node:path';
import type { I18nService } from '@nestjs/i18n';
import { FileTemplateEngine } from '@nestjs/mail';
import { createMailI18n } from '../../../test/helpers/mail-i18n.js';
import { EmailChangedMail } from './email-changed.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = { email: 'new@example.com' };

const copy = {
  en: [
    'Your email address changed',
    'just changed to new@example.com',
    'reset the password of the old address',
  ],
  vi: [
    'Địa chỉ email của bạn đã thay đổi',
    'vừa đổi thành new@example.com',
    'đặt lại mật khẩu của địa chỉ cũ',
  ],
  pl: [
    'Twój adres e-mail został zmieniony',
    'został właśnie zmieniony na new@example.com',
    'zresetuj hasło starego adresu',
  ],
} as const;

let i18n: I18nService;

beforeAll(async () => {
  i18n = await createMailI18n();
});

const render = (locale: string) =>
  new EmailChangedMail(i18n).render(notice, { locale, to: [] });

describe('EmailChangedMail', () => {
  it('carries the new address and the subject', () => {
    const content = render('en');

    expect(content).toMatchObject({
      subject: 'Your email address changed',
      template: 'email-changed',
      context: {
        email: notice.email,
        preheader: 'Your email address changed',
      },
    });
  });

  it.each(Object.entries(copy))(
    'translates the %s notice with the new address',
    async (locale, [subject, changed, recovery]) => {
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
      expect(html).toContain(recovery);
      expect(text).toContain(notice.email);
      expect(text).toContain(changed);
      expect(text).toContain(recovery);
      expect(text).not.toContain('<');
    },
  );
});
