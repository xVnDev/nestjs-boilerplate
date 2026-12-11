import { join } from 'node:path';
import { FileTemplateEngine } from '@nestjs/mail';
import { PasswordResetMail } from './password-reset.mail.js';
import { VerifyEmailMail } from './verify-email.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

describe('auth mail', () => {
  it('renders a verification link into the shared layout', async () => {
    const content = new VerifyEmailMail().render({
      userId: 'user',
      email: 'ada@example.com',
      url: 'https://app.test/verify-email?token=verify',
      expiresAt: new Date('2026-01-02T00:00:00.000Z'),
    });

    expect(content).toMatchObject({
      subject: 'Verify your email address',
      template: 'verify-email',
      context: { url: 'https://app.test/verify-email?token=verify' },
    });

    const { html } = await engine.render(
      content.template,
      content.context ?? {},
      { locale: undefined },
    );

    expect(html).toContain('Verify email address');
    expect(html).toContain('href="https://app.test/verify-email?token=verify"');
    expect(html).toContain('<title>nestjs-boilerplate</title>');
  });

  it('renders a reset link into the shared layout', async () => {
    const content = new PasswordResetMail().render({
      userId: 'user',
      email: 'ada@example.com',
      url: 'https://app.test/reset-password?token=reset',
      expiresAt: new Date('2026-01-02T00:00:00.000Z'),
    });

    expect(content).toMatchObject({
      subject: 'Reset your password',
      template: 'password-reset',
      context: { url: 'https://app.test/reset-password?token=reset' },
    });

    const { html } = await engine.render(
      content.template,
      content.context ?? {},
      { locale: undefined },
    );

    expect(html).toContain('Reset password');
    expect(html).toContain(
      'href="https://app.test/reset-password?token=reset"',
    );
  });
});
