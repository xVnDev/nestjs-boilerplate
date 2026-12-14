import type { Repository } from 'typeorm';
import {
  API_KEY_LAST_USED_TOUCH_INTERVAL_MS,
  ApiKeysRepository,
  type NewApiKey,
} from './api-keys.repository.js';
import type { ApiKeyEntity } from '../entities/api-key.entity.js';

const createRepository = () => {
  const qb = {
    update: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    execute: vi.fn().mockResolvedValue({ affected: 1 }),
  };
  const apiKeys = {
    insert: vi.fn(),
    findOneBy: vi.fn(),
    find: vi.fn(),
    update: vi.fn(),
    createQueryBuilder: vi.fn(() => qb),
  };
  const repository = new ApiKeysRepository(
    apiKeys as unknown as Repository<ApiKeyEntity>,
  );

  return { repository, apiKeys, qb };
};

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const expiresAt = new Date('2027-01-01T00:00:00.000Z');

describe('ApiKeysRepository', () => {
  it('stores the id and the hash, never the key, with its metadata', async () => {
    const { repository, apiKeys } = createRepository();
    const key: NewApiKey = {
      id: 'a'.repeat(16),
      userId: 'user',
      hash: 'hash',
      createdAt,
      expiresAt,
    };

    await repository.create(key);

    expect(apiKeys.insert).toHaveBeenCalledWith({
      ...key,
      name: null,
      scopes: ['read', 'write'],
    });
  });

  it('stores the name and the scopes its owner chose', async () => {
    const { repository, apiKeys } = createRepository();

    await repository.create({
      id: 'a'.repeat(16),
      userId: 'user',
      hash: 'hash',
      name: 'Deploy script',
      scopes: ['read'],
      createdAt,
      expiresAt,
    });

    expect(apiKeys.insert).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Deploy script', scopes: ['read'] }),
    );
  });

  it('finds a key by the id its token carries', async () => {
    const { repository, apiKeys } = createRepository();
    const row = {
      id: 'key',
      userId: 'user',
      hash: 'hash',
      createdAt,
      expiresAt,
    };
    apiKeys.findOneBy.mockResolvedValue(row);

    await expect(repository.findById('key')).resolves.toBe(row);
    expect(apiKeys.findOneBy).toHaveBeenCalledWith({ id: 'key' });
  });

  it('lists one account keys, oldest first', async () => {
    const { repository, apiKeys } = createRepository();
    apiKeys.find.mockResolvedValue([]);

    await expect(repository.listByUser('user')).resolves.toEqual([]);
    expect(apiKeys.find).toHaveBeenCalledWith({
      where: { userId: 'user' },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  });

  it("soft-revokes only the owner's unrevoked key", async () => {
    const { repository, apiKeys } = createRepository();
    apiKeys.update.mockResolvedValue({ affected: 1 });
    const at = new Date('2026-12-14T10:00:00.000Z');

    await expect(repository.revoke('key', 'user', at)).resolves.toBe(true);
    expect(apiKeys.update).toHaveBeenCalledWith(
      { id: 'key', userId: 'user', revokedAt: expect.anything() },
      { revokedAt: at },
    );

    apiKeys.update.mockResolvedValue({ affected: 0 });

    await expect(repository.revoke('key', 'other')).resolves.toBe(false);
  });

  it('revokes every live key of an account being deleted', async () => {
    const { repository, apiKeys } = createRepository();
    apiKeys.update.mockResolvedValue({ affected: 3 });
    const at = new Date('2026-12-14T10:00:00.000Z');

    await expect(repository.revokeAllForUser('user', at)).resolves.toBe(3);
    expect(apiKeys.update).toHaveBeenCalledWith(
      { userId: 'user', revokedAt: expect.anything() },
      { revokedAt: at },
    );
  });

  it('records the last use, at most once per interval', async () => {
    const { repository, qb } = createRepository();
    const at = new Date('2026-12-14T10:00:00.000Z');

    await repository.touchLastUsed('key', at);

    expect(qb.set).toHaveBeenCalledWith({ lastUsedAt: at });
    expect(qb.where).toHaveBeenCalledWith('id = :id', { id: 'key' });
    expect(qb.andWhere).toHaveBeenCalledWith(
      '(last_used_at IS NULL OR last_used_at < :staleBefore)',
      {
        staleBefore: new Date(
          at.getTime() - API_KEY_LAST_USED_TOUCH_INTERVAL_MS,
        ),
      },
    );
    expect(qb.execute).toHaveBeenCalled();
  });

  it('swallows an update failure when only the last use is recorded', async () => {
    const { repository, qb } = createRepository();
    qb.execute.mockRejectedValue(new Error('connection lost'));

    await expect(repository.touchLastUsed('key')).rejects.toThrow(
      'connection lost',
    );
  });
});
