import { join } from 'node:path';
import type { I18nService } from '@nestjs/i18n';
import { FileTemplateEngine } from '@nestjs/mail';
import { createMailI18n } from '../../../test/helpers/mail-i18n.js';
import { PasswordResetMail } from './password-reset.mail.js';
import { VerifyEmailMail } from './verify-email.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

let i18n: I18nService;

beforeAll(async () => {
  i18n = await createMailI18n();
});

describe('auth mail', () => {
  it('renders a verification link into the shared layout', async () => {
    const content = new VerifyEmailMail(i18n).render(
      {
        userId: 'user',
        email: 'ada@example.com',
        url: 'https://app.test/verify-email?token=verify',
        expiresAt: new Date('2026-01-02T00:00:00.000Z'),
      },
      { locale: 'vi', to: [] },
    );

    expect(content).toMatchObject({
      subject: 'Xác minh địa chỉ email',
      template: 'verify-email',
      context: { url: 'https://app.test/verify-email?token=verify' },
    });

    const { html } = await engine.render(
      content.template,
      content.context ?? {},
      { locale: 'vi' },
    );

    expect(html).toContain('Xác minh địa chỉ email');
    expect(html).toContain('href="https://app.test/verify-email?token=verify"');
    expect(html).toContain('<title>nestjs-boilerplate</title>');
  });

  it('renders a reset link into the shared layout', async () => {
    const content = new PasswordResetMail(i18n).render(
      {
        userId: 'user',
        email: 'ada@example.com',
        url: 'https://app.test/reset-password?token=reset',
        expiresAt: new Date('2026-01-02T00:00:00.000Z'),
      },
      { locale: 'vi', to: [] },
    );

    expect(content).toMatchObject({
      subject: 'Đặt lại mật khẩu',
      template: 'password-reset',
      context: { url: 'https://app.test/reset-password?token=reset' },
    });

    const { html } = await engine.render(
      content.template,
      content.context ?? {},
      { locale: 'vi' },
    );

    expect(html).toContain('Đặt lại mật khẩu');
    expect(html).toContain(
      'href="https://app.test/reset-password?token=reset"',
    );
  });
});
