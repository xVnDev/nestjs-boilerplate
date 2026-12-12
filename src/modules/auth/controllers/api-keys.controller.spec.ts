import type { ApiKeyAuth } from '../providers/api-key-auth.provider.js';
import type { ApiKeysRepository } from '../services/api-keys.repository.js';
import { ApiKeysController } from './api-keys.controller.js';

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const expiresAt = new Date('2027-01-01T00:00:00.000Z');

const createController = () => {
  const apiKeys = {
    create: vi.fn(),
    listByUser: vi.fn(),
    revoke: vi.fn(),
  };
  const apiKeyAuth = { generate: vi.fn() };
  const controller = new ApiKeysController(
    apiKeys as unknown as ApiKeysRepository,
    apiKeyAuth as unknown as ApiKeyAuth,
  );

  return { controller, apiKeys, apiKeyAuth };
};

describe('ApiKeysController', () => {
  it('creates a key that expires in a year, and returns it once', async () => {
    const { controller, apiKeys, apiKeyAuth } = createController();
    apiKeyAuth.generate.mockReturnValue({
      key: 'cat_id_secret',
      id: 'id',
      hash: 'hash',
    });

    const result = await controller.create('user');

    expect(result).toEqual({
      id: 'id',
      key: 'cat_id_secret',
      createdAt: expect.any(Date),
      expiresAt: expect.any(Date),
    });
    expect(result.expiresAt.getTime() - result.createdAt.getTime()).toBe(
      365 * 24 * 60 * 60 * 1000,
    );
    expect(apiKeys.create).toHaveBeenCalledWith({
      id: 'id',
      userId: 'user',
      hash: 'hash',
      createdAt: result.createdAt,
      expiresAt: result.expiresAt,
    });
  });

  it("lists the account's keys without their hashes", async () => {
    const { controller, apiKeys } = createController();
    apiKeys.listByUser.mockResolvedValue([
      { id: 'id', userId: 'user', hash: 'hash', createdAt, expiresAt },
    ]);

    await expect(controller.list('user')).resolves.toEqual([
      { id: 'id', createdAt, expiresAt },
    ]);
    expect(apiKeys.listByUser).toHaveBeenCalledWith('user');
  });

  it("revokes the account's key", async () => {
    const { controller, apiKeys } = createController();
    apiKeys.revoke.mockResolvedValue(true);

    await expect(controller.revoke('user', 'id')).resolves.toBeUndefined();
    expect(apiKeys.revoke).toHaveBeenCalledWith('id', 'user');
  });

  it('answers another account key, or an unknown one, with a 404', async () => {
    const { controller, apiKeys } = createController();
    apiKeys.revoke.mockResolvedValue(false);

    await expect(controller.revoke('user', 'id')).rejects.toMatchObject({
      status: 404,
    });
  });
});
