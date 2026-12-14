import { join } from 'node:path';
import { FileTemplateEngine } from '@nestjs/mail';
import { PasswordChangedMail } from './password-changed.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = { email: 'ada@example.com' };

const copy = {
  en: [
    'The password of ada@example.com just changed',
    'every other session was signed',
  ],
  vi: [
    'Mật khẩu của ada@example.com vừa thay đổi',
    'mọi phiên khác đã bị đăng xuất',
  ],
  pl: [
    'Hasło do ada@example.com zostało właśnie zmienione',
    'wszystkie inne sesje',
  ],
} as const;

describe('PasswordChangedMail', () => {
  it('carries the account and the subject', () => {
    const content = new PasswordChangedMail().render(notice);

    expect(content).toMatchObject({
      subject: 'Your password changed',
      template: 'password-changed',
      context: { email: notice.email },
    });
  });

  it.each(Object.entries(copy))(
    'renders the %s notice with the account and the sign-out',
    async (locale, [changed, signedOut]) => {
      const content = new PasswordChangedMail().render(notice);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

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
