import { join } from 'node:path';
import { FileTemplateEngine } from '@nestjs/mail';
import { VerifyEmailMail } from './verify-email.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const link = {
  userId: 'user',
  email: 'ada@example.com',
  url: 'https://app.test/verify-email?token=verify',
  expiresAt: new Date('2026-01-02T00:00:00.000Z'),
};

const copy = {
  en: ['Verify email address', 'If you did not create an account'],
  vi: ['Xác minh địa chỉ email', 'Nếu bạn không tạo tài khoản'],
  pl: ['Zweryfikuj adres e-mail', 'Jeśli nie zakładałeś konta'],
} as const;

describe('VerifyEmailMail', () => {
  it('carries the link, its expiry and a preheader', () => {
    const content = new VerifyEmailMail().render(link);

    expect(content).toMatchObject({
      template: 'verify-email',
      context: {
        url: link.url,
        expiresAt: link.expiresAt.toISOString(),
        preheader: 'Confirm your email address',
      },
    });
  });

  it.each(Object.entries(copy))(
    'renders the %s body with the expiry and the opt-out',
    async (locale, [action, optOut]) => {
      const content = new VerifyEmailMail().render(link);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(html).toContain(`href="${link.url}"`);
      expect(html).toContain(link.expiresAt.toISOString());
      expect(html).toContain(action);
      expect(html).toContain(optOut);
      expect(text).toContain(link.url);
      expect(text).toContain(link.expiresAt.toISOString());
      expect(text).toContain(action);
      expect(text).toContain(optOut);
    },
  );
});
