import { join } from 'node:path';
import { FileTemplateEngine } from '@nestjs/mail';
import { EmailChangedMail } from './email-changed.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = { email: 'new@example.com' };

const copy = {
  en: [
    'just changed to new@example.com',
    'reset the password of the old address',
  ],
  vi: ['vừa đổi thành new@example.com', 'đặt lại mật khẩu của địa chỉ cũ'],
  pl: [
    'został właśnie zmieniony na new@example.com',
    'zresetuj hasło starego adresu',
  ],
} as const;

describe('EmailChangedMail', () => {
  it('carries the new address and the subject', () => {
    const content = new EmailChangedMail().render(notice);

    expect(content).toMatchObject({
      subject: 'Your email address changed',
      template: 'email-changed',
      context: { email: notice.email },
    });
  });

  it.each(Object.entries(copy))(
    'renders the %s notice with the new address',
    async (locale, [changed, recovery]) => {
      const content = new EmailChangedMail().render(notice);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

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
