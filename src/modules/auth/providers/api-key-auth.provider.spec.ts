import type { ExecutionContext } from '@nestjs/common';
import type { AuthenticationRegistry } from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import type { UsersRepository } from '../../users/users.repository.js';
import type { ApiKeysRepository } from '../services/api-keys.repository.js';
import { ApiKeyAuth } from './api-key-auth.provider.js';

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

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const expiresAt = new Date('2027-01-01T00:00:00.000Z');

const createProvider = () => {
  const apiKeys = {
    findById: vi.fn(),
    touchLastUsed: vi.fn().mockResolvedValue(undefined),
  };
  const users = { findById: vi.fn() };
  const registry = { registerProvider: vi.fn() };
  const provider = new ApiKeyAuth(
    apiKeys as unknown as ApiKeysRepository,
    users as unknown as UsersRepository,
    registry as unknown as AuthenticationRegistry,
  );

  return { provider, apiKeys, users, registry };
};

const findKey = (provider: ApiKeyAuth, id: string) =>
  (
    provider as unknown as {
      findKey(input: string): Promise<{
        hash: string;
        user: User;
        expiresAt: Date;
      } | null>;
    }
  ).findKey(id);

const contextWith = (authorization: string) =>
  ({
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => ({ headers: { authorization } }),
    }),
  }) as unknown as ExecutionContext;

describe('ApiKeyAuth', () => {
  it('registers third in the provider chain', () => {
    const { provider, registry } = createProvider();

    expect(registry.registerProvider).toHaveBeenCalledWith(provider, {
      order: 2,
    });
  });

  it('generates keys with its prefix, an id and a hash', () => {
    const { provider } = createProvider();

    const { key, id, hash } = provider.generate();

    expect(key).toMatch(new RegExp(`^cat_${id}_[A-Za-z0-9_-]+$`));
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(hash).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('reads the key and its owner', async () => {
    const { provider, apiKeys, users } = createProvider();
    apiKeys.findById.mockResolvedValue({
      id: 'key',
      userId: 'user',
      hash: 'hash',
      createdAt,
      expiresAt,
    });
    users.findById.mockResolvedValue(user);

    await expect(findKey(provider, 'key')).resolves.toEqual({
      hash: 'hash',
      user,
      expiresAt,
    });
    expect(users.findById).toHaveBeenCalledWith('user');
  });

  it('rejects an unknown key without reading a user', async () => {
    const { provider, apiKeys, users } = createProvider();
    apiKeys.findById.mockResolvedValue(null);

    await expect(findKey(provider, 'missing')).resolves.toBeNull();
    expect(users.findById).not.toHaveBeenCalled();
  });

  it('rejects a key whose owner is gone', async () => {
    const { provider, apiKeys, users } = createProvider();
    apiKeys.findById.mockResolvedValue({
      id: 'key',
      userId: 'gone',
      hash: 'hash',
      createdAt,
      expiresAt,
    });
    users.findById.mockResolvedValue(undefined);

    await expect(findKey(provider, 'key')).resolves.toBeNull();
  });

  it('rejects a revoked key without reading a user', async () => {
    const { provider, apiKeys, users } = createProvider();
    apiKeys.findById.mockResolvedValue({
      id: 'key',
      userId: 'user',
      hash: 'hash',
      createdAt,
      expiresAt,
      revokedAt: new Date('2026-06-01T00:00:00.000Z'),
    });

    await expect(findKey(provider, 'key')).resolves.toBeNull();
    expect(users.findById).not.toHaveBeenCalled();
  });

  it('records the last use once a key authenticates', async () => {
    const { provider, apiKeys, users } = createProvider();
    const generated = provider.generate();
    apiKeys.findById.mockResolvedValue({
      id: generated.id,
      userId: 'user',
      hash: generated.hash,
      createdAt,
      expiresAt,
      revokedAt: null,
    });
    users.findById.mockResolvedValue(user);
    const context = contextWith(`Bearer ${generated.key}`);

    await expect(provider.authenticate(context)).resolves.toMatchObject({
      user,
      session: { method: 'api-key', keyId: generated.id },
    });
    expect(apiKeys.touchLastUsed).toHaveBeenCalledWith(generated.id);
  });

  it('never fails the request when only the last use cannot be written', async () => {
    const { provider, apiKeys, users } = createProvider();
    const generated = provider.generate();
    apiKeys.findById.mockResolvedValue({
      id: generated.id,
      userId: 'user',
      hash: generated.hash,
      createdAt,
      expiresAt,
      revokedAt: null,
    });
    apiKeys.touchLastUsed.mockRejectedValue(new Error('connection lost'));
    users.findById.mockResolvedValue(user);

    await expect(
      provider.authenticate(contextWith(`Bearer ${generated.key}`)),
    ).resolves.toMatchObject({ user });
  });

  it('writes nothing when the key is refused', async () => {
    const { provider, apiKeys, users } = createProvider();
    apiKeys.findById.mockResolvedValue(null);
    const context = contextWith('Bearer cat_0123456789abcdef_secret');

    await expect(provider.authenticate(context)).rejects.toThrow();
    expect(users.findById).not.toHaveBeenCalled();
    expect(apiKeys.touchLastUsed).not.toHaveBeenCalled();
  });
});
