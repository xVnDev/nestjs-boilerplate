import type {
  AuthenticationRegistry,
  SessionRecord,
} from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import type { UsersRepository } from '../../users/users.repository.js';
import { SessionAuth } from './session-auth.provider.js';

const user: User = {
  id: 'user',
  email: 'ada@example.com',
  emailVerified: true,
  roles: ['customer'],
  locale: 'en',
  emailVerifiedAt: null,
  lastLoginAt: null,
  disabledAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const session: SessionRecord = {
  id: 'session',
  userId: 'user',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  expiresAt: new Date('2026-01-08T00:00:00.000Z'),
  lastActiveAt: new Date('2026-01-01T00:00:00.000Z'),
};

const validate = (provider: SessionAuth, record: SessionRecord) =>
  (
    provider as unknown as {
      validate(input: SessionRecord): Promise<User | undefined>;
    }
  ).validate(record);

describe('SessionAuth', () => {
  it('registers first in the provider chain', () => {
    const registerProvider = vi.fn();
    const users = { findById: vi.fn() };

    new SessionAuth(
      users as unknown as UsersRepository,
      { registerProvider } as unknown as AuthenticationRegistry,
    );

    expect(registerProvider).toHaveBeenCalledWith(expect.any(SessionAuth), {
      order: 0,
    });
  });

  it('reads the user of the session', async () => {
    const users = { findById: vi.fn().mockResolvedValue(user) };
    const provider = new SessionAuth(
      users as unknown as UsersRepository,
      { registerProvider: vi.fn() } as unknown as AuthenticationRegistry,
    );

    await expect(validate(provider, session)).resolves.toBe(user);
    expect(users.findById).toHaveBeenCalledWith('user');
  });

  it('ends the session of a user who is gone', async () => {
    const users = { findById: vi.fn().mockResolvedValue(undefined) };
    const provider = new SessionAuth(
      users as unknown as UsersRepository,
      { registerProvider: vi.fn() } as unknown as AuthenticationRegistry,
    );

    await expect(validate(provider, session)).resolves.toBeUndefined();
  });
});
