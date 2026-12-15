import type { AuthenticationRegistry } from '@nestjs/authentication';
import type { Mailer } from '@nestjs/mail';
import { MagicLinkMail } from '../../../mail/mails/magic-link.mail.js';
import type { UsersRepository } from '../../users/users.repository.js';
import { AuthMagicLinkHandler } from './magic-link.handler.js';

const createHandler = () => {
  const users = { findByEmail: vi.fn() };
  const mailer = { send: vi.fn() };
  const registry = { registerHandler: vi.fn() };
  const handler = new AuthMagicLinkHandler(
    users as unknown as UsersRepository,
    mailer as unknown as Mailer,
    registry as unknown as AuthenticationRegistry,
  );

  return { handler, users, mailer, registry };
};

describe('AuthMagicLinkHandler', () => {
  it('registers itself for the feature', () => {
    const { handler, registry } = createHandler();

    expect(registry.registerHandler).toHaveBeenCalledWith('magicLink', handler);
  });

  it('mails the link to the address', async () => {
    const { handler, users, mailer } = createHandler();
    const link = {
      email: 'ada@example.com',
      url: 'https://app.test/magic-link?token=abc',
      expiresAt: new Date('2026-01-02T00:00:00.000Z'),
      code: '123456',
    };
    users.findByEmail.mockResolvedValue({ locale: 'vi' });

    await handler.send(link);

    expect(mailer.send).toHaveBeenCalledWith(MagicLinkMail, {
      to: 'ada@example.com',
      locale: 'vi',
      data: link,
    });
  });

  it('sends the link in the default locale when the account is gone', async () => {
    const { handler, mailer } = createHandler();

    await handler.send({
      email: 'missing@example.com',
      url: 'https://app.test/magic-link?token=abc',
      expiresAt: new Date('2026-01-02T00:00:00.000Z'),
    });

    expect(mailer.send).toHaveBeenCalledWith(
      MagicLinkMail,
      expect.objectContaining({ locale: undefined }),
    );
  });

  it('resolves a verified account', async () => {
    const { handler, users } = createHandler();
    users.findByEmail.mockResolvedValue({
      id: 'user',
      email: 'ada@example.com',
      emailVerified: true,
    });

    await expect(handler.resolveUser('ada@example.com')).resolves.toEqual({
      id: 'user',
      email: 'ada@example.com',
    });
    expect(users.findByEmail).toHaveBeenCalledWith('ada@example.com');
  });

  it('refuses an address without an account', async () => {
    const { handler } = createHandler();

    await expect(
      handler.resolveUser('missing@example.com'),
    ).resolves.toBeNull();
  });

  it('refuses an account whose address is not verified', async () => {
    const { handler, users } = createHandler();
    users.findByEmail.mockResolvedValue({
      id: 'user',
      email: 'ada@example.com',
      emailVerified: false,
    });

    await expect(handler.resolveUser('ada@example.com')).resolves.toBeNull();
  });
});
