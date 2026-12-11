import type { AuthenticationRegistry } from '@nestjs/authentication';
import type { Mailer } from '@nestjs/mail';
import { VerifyEmailMail } from '../../../mail/mails/verify-email.mail.js';
import type { UsersRepository } from '../../users/users.repository.js';
import { AuthEmailVerificationHandler } from './email-verification.handler.js';

const createHandler = () => {
  const users = { markEmailVerified: vi.fn() };
  const mailer = { send: vi.fn() };
  const registry = { registerHandler: vi.fn() };
  const handler = new AuthEmailVerificationHandler(
    users as unknown as UsersRepository,
    mailer as unknown as Mailer,
    registry as unknown as AuthenticationRegistry,
  );

  return { handler, users, mailer, registry };
};

describe('AuthEmailVerificationHandler', () => {
  it('registers itself for the feature', () => {
    const { handler, registry } = createHandler();

    expect(registry.registerHandler).toHaveBeenCalledWith(
      'emailVerification',
      handler,
    );
  });

  it('mails the link to the address it verifies', async () => {
    const { handler, mailer } = createHandler();
    const expiresAt = new Date('2026-01-02T00:00:00.000Z');

    await handler.send({
      userId: 'user',
      email: 'ada@example.com',
      url: 'https://app.test/verify-email?token=verify',
      expiresAt,
    });

    expect(mailer.send).toHaveBeenCalledWith(VerifyEmailMail, {
      to: 'ada@example.com',
      data: {
        userId: 'user',
        email: 'ada@example.com',
        url: 'https://app.test/verify-email?token=verify',
        expiresAt,
      },
    });
  });

  it('records the verified address', async () => {
    const { handler, users } = createHandler();
    users.markEmailVerified.mockResolvedValue(true);

    await expect(handler.markVerified('user', 'ada@example.com')).resolves.toBe(
      true,
    );
    expect(users.markEmailVerified).toHaveBeenCalledWith(
      'user',
      'ada@example.com',
    );
  });
});
