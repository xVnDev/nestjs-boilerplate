import type { AuthenticationRegistry, JwtClaims } from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import type { UsersRepository } from '../../users/users.repository.js';
import { JwtAuth } from './jwt-auth.provider.js';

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

const validate = (provider: JwtAuth, claims: JwtClaims) =>
  (
    provider as unknown as {
      validate(input: JwtClaims): Promise<User | undefined>;
    }
  ).validate(claims);

describe('JwtAuth', () => {
  it('registers second in the provider chain', () => {
    const registerProvider = vi.fn();
    const users = { findById: vi.fn() };

    new JwtAuth(
      users as unknown as UsersRepository,
      { registerProvider } as unknown as AuthenticationRegistry,
    );

    expect(registerProvider).toHaveBeenCalledWith(expect.any(JwtAuth), {
      order: 1,
    });
  });

  it('challenges with the realm the api keys use', () => {
    const provider = new JwtAuth(
      { findById: vi.fn() } as unknown as UsersRepository,
      { registerProvider: vi.fn() } as unknown as AuthenticationRegistry,
    );

    expect(provider.challenge()).toBe('Bearer realm="store"');
  });

  it('reads the user the token was issued to', async () => {
    const users = { findById: vi.fn().mockResolvedValue(user) };
    const provider = new JwtAuth(
      users as unknown as UsersRepository,
      { registerProvider: vi.fn() } as unknown as AuthenticationRegistry,
    );

    await expect(validate(provider, { sub: 'user' })).resolves.toBe(user);
    expect(users.findById).toHaveBeenCalledWith('user');
  });

  it('rejects a token without a subject', async () => {
    const users = { findById: vi.fn() };
    const provider = new JwtAuth(
      users as unknown as UsersRepository,
      { registerProvider: vi.fn() } as unknown as AuthenticationRegistry,
    );

    await expect(validate(provider, {})).resolves.toBeUndefined();
    expect(users.findById).not.toHaveBeenCalled();
  });

  it('rejects a token whose user is gone', async () => {
    const users = { findById: vi.fn().mockResolvedValue(undefined) };
    const provider = new JwtAuth(
      users as unknown as UsersRepository,
      { registerProvider: vi.fn() } as unknown as AuthenticationRegistry,
    );

    await expect(validate(provider, { sub: 'user' })).resolves.toBeUndefined();
  });
});
