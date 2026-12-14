import { join } from 'node:path';
import { FileTemplateEngine } from '@nestjs/mail';
import { PasswordResetMail } from './password-reset.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const link = {
  userId: 'user',
  email: 'ada@example.com',
  url: 'https://app.test/reset-password?token=reset',
  expiresAt: new Date('2026-01-02T00:00:00.000Z'),
};

const copy = {
  en: ['Reset password', 'If you did not ask for this'],
  vi: ['Đặt lại mật khẩu', 'mật khẩu của bạn vẫn không đổi'],
  pl: ['Zresetuj hasło', 'Twoje hasło pozostaje bez zmian'],
} as const;

describe('PasswordResetMail', () => {
  it('carries the link, its expiry and a preheader', () => {
    const content = new PasswordResetMail().render(link);

    expect(content).toMatchObject({
      template: 'password-reset',
      context: {
        url: link.url,
        expiresAt: link.expiresAt.toISOString(),
        preheader: 'Reset your password',
      },
    });
  });

  it.each(Object.entries(copy))(
    'renders the %s body with the expiry and the unchanged-password note',
    async (locale, [action, unchanged]) => {
      const content = new PasswordResetMail().render(link);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(html).toContain(`href="${link.url}"`);
      expect(html).toContain(link.expiresAt.toISOString());
      expect(html).toContain(action);
      expect(html).toContain(unchanged);
      expect(text).toContain(link.url);
      expect(text).toContain(link.expiresAt.toISOString());
      expect(text).toContain(action);
      expect(text).toContain(unchanged);
    },
  );
});
