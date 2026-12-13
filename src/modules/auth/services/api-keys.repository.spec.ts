import type { Repository } from 'typeorm';
import { ApiKeysRepository, type NewApiKey } from './api-keys.repository.js';
import type { ApiKeyEntity } from '../entities/api-key.entity.js';

const createRepository = () => {
  const apiKeys = {
    insert: vi.fn(),
    findOneBy: vi.fn(),
    find: vi.fn(),
    delete: vi.fn(),
  };
  const repository = new ApiKeysRepository(
    apiKeys as unknown as Repository<ApiKeyEntity>,
  );

  return { repository, apiKeys };
};

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const expiresAt = new Date('2027-01-01T00:00:00.000Z');

describe('ApiKeysRepository', () => {
  it('stores the id and the hash, never the key', async () => {
    const { repository, apiKeys } = createRepository();
    const key: NewApiKey = {
      id: 'a'.repeat(16),
      userId: 'user',
      hash: 'hash',
      createdAt,
      expiresAt,
    };

    await repository.create(key);

    expect(apiKeys.insert).toHaveBeenCalledWith(key);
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

  it("revokes only the owner's key", async () => {
    const { repository, apiKeys } = createRepository();
    apiKeys.delete.mockResolvedValue({ affected: 1 });

    await expect(repository.revoke('key', 'user')).resolves.toBe(true);
    expect(apiKeys.delete).toHaveBeenCalledWith({ id: 'key', userId: 'user' });

    apiKeys.delete.mockResolvedValue({ affected: 0 });

    await expect(repository.revoke('key', 'other')).resolves.toBe(false);
  });
});
