import { join } from 'node:path';
import { FileTemplateEngine } from '@nestjs/mail';
import { AccountLockedMail } from './account-locked.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = { email: 'ada@example.com' };

const copy = {
  en: [
    'Too many sign-in attempts failed for ada@example.com',
    'Change your password',
  ],
  vi: [
    'Quá nhiều lần đăng nhập thất bại cho ada@example.com',
    'Hãy đổi mật khẩu',
  ],
  pl: ['Zbyt wiele prób logowania do ada@example.com', 'Zmień hasło'],
} as const;

describe('AccountLockedMail', () => {
  it('carries the account and the subject', () => {
    const content = new AccountLockedMail().render(notice);

    expect(content).toMatchObject({
      subject: 'Sign-in attempts to your account are paused',
      template: 'account-locked',
      context: { email: notice.email },
    });
  });

  it.each(Object.entries(copy))(
    'renders the %s notice with the paused client and the advice',
    async (locale, [paused, advice]) => {
      const content = new AccountLockedMail().render(notice);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(html).toContain(paused);
      expect(html).toContain(advice);
      expect(text).toContain(paused);
      expect(text).toContain(advice);
      expect(text).not.toContain('<');
    },
  );
});
