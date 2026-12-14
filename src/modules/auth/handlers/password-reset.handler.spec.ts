import type { AuthenticationRegistry } from '@nestjs/authentication';
import type { Mailer } from '@nestjs/mail';
import { PasswordResetMail } from '../../../mail/mails/password-reset.mail.js';
import type { UsersRepository } from '../../users/users.repository.js';
import { AuthPasswordResetHandler } from './password-reset.handler.js';

const createHandler = () => {
  const users = {
    findById: vi.fn(),
    findCredentials: vi.fn(),
    changePassword: vi.fn(),
  };
  const mailer = { send: vi.fn() };
  const registry = { registerHandler: vi.fn() };
  const handler = new AuthPasswordResetHandler(
    users as unknown as UsersRepository,
    mailer as unknown as Mailer,
    registry as unknown as AuthenticationRegistry,
  );

  return { handler, users, mailer, registry };
};

describe('AuthPasswordResetHandler', () => {
  it('registers itself for the feature', () => {
    const { handler, registry } = createHandler();

    expect(registry.registerHandler).toHaveBeenCalledWith(
      'passwordReset',
      handler,
    );
  });

  it('finds the account behind an address', async () => {
    const { handler, users } = createHandler();
    users.findCredentials.mockResolvedValue({
      id: 'user',
      email: 'ada@example.com',
      passwordHash: 'scrypt$hash',
    });

    await expect(handler.findUser('ada@example.com')).resolves.toEqual({
      id: 'user',
      email: 'ada@example.com',
      passwordHash: 'scrypt$hash',
    });
  });

  it('reports an address without an account', async () => {
    const { handler } = createHandler();

    await expect(handler.findUser('missing@example.com')).resolves.toBeNull();
  });

  it('mails the link to the stored address', async () => {
    const { handler, users, mailer } = createHandler();
    const expiresAt = new Date('2026-01-02T00:00:00.000Z');
    users.findById.mockResolvedValue({ locale: 'pl' });

    await handler.send({
      userId: 'user',
      email: 'ada@example.com',
      url: 'https://app.test/reset-password?token=reset',
      expiresAt,
    });

    expect(mailer.send).toHaveBeenCalledWith(PasswordResetMail, {
      to: 'ada@example.com',
      locale: 'pl',
      data: {
        userId: 'user',
        email: 'ada@example.com',
        url: 'https://app.test/reset-password?token=reset',
        expiresAt,
      },
    });
  });

  it('sends the link in the default locale when the account is gone', async () => {
    const { handler, mailer } = createHandler();

    await handler.send({
      userId: 'missing',
      email: 'ada@example.com',
      url: 'https://app.test/reset-password?token=reset',
      expiresAt: new Date('2026-01-02T00:00:00.000Z'),
    });

    expect(mailer.send).toHaveBeenCalledWith(
      PasswordResetMail,
      expect.objectContaining({ locale: undefined }),
    );
  });

  it('stores the new password hash', async () => {
    const { handler, users } = createHandler();
    users.changePassword.mockResolvedValue(undefined);

    await expect(
      handler.updatePassword('user', 'scrypt$new'),
    ).resolves.toBeUndefined();
    expect(users.changePassword).toHaveBeenCalledWith('user', 'scrypt$new');
  });
});
