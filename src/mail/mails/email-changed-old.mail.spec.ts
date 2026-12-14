import { join } from 'node:path';
import { FileTemplateEngine } from '@nestjs/mail';
import { EmailChangedOldMail } from './email-changed-old.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = { email: 'ada@example.com', newEmail: 'new@example.com' };

const copy = {
  en: [
    'The account that used ada@example.com now signs in with new@example.com',
    'contact support now',
  ],
  vi: [
    'Tài khoản từng dùng ada@example.com nay đăng nhập bằng new@example.com',
    'không còn truy cập được tài khoản',
  ],
  pl: [
    'Konto, które używało ada@example.com, loguje się teraz jako new@example.com',
    'nie ma już dostępu do konta',
  ],
} as const;

describe('EmailChangedOldMail', () => {
  it('carries both addresses and the subject', () => {
    const content = new EmailChangedOldMail().render(notice);

    expect(content).toMatchObject({
      subject: 'Your email address changed',
      template: 'email-changed-old',
      context: { email: notice.email, newEmail: notice.newEmail },
    });
  });

  it.each(Object.entries(copy))(
    'renders the %s notice with both addresses',
    async (locale, [moved, warning]) => {
      const content = new EmailChangedOldMail().render(notice);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(html).toContain(moved);
      expect(html).toContain(warning);
      expect(text).toContain(moved);
      expect(text).toContain(warning);
      expect(text).not.toContain('<');
    },
  );
});
