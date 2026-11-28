import { describe, expect, it } from 'vitest';
import { createSeededFaker } from '../../../common/fixtures/seeded-faker.js';
import { MemoryRefreshTokenFamilyRepository } from './memory-refresh-token-family.repository.js';
import { RefreshTokenFamily } from '../domain/entities/refresh-token-family.entity.js';

describe('MemoryRefreshTokenFamilyRepository', () => {
  it('round-trips save/findByHash', async () => {
    const faker = createSeededFaker(11);
    const repo = new MemoryRefreshTokenFamilyRepository();
    const userId = faker.string.uuid();
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId,
      hash: 'hash-1',
      accountId: userId,
      deviceId: 'device-1',
      sessionId: 'session-1',
    });

    await repo.save(family);
    const found = await repo.findByHash('hash-1');
    expect(found?.id).toBe(family.id);
    expect(found?.userId).toBe(userId);
  });

  it('returns null for an unknown hash', async () => {
    const repo = new MemoryRefreshTokenFamilyRepository();
    expect(await repo.findByHash('missing')).toBeNull();
  });

  it('findById returns the stored family', async () => {
    const faker = createSeededFaker(12);
    const repo = new MemoryRefreshTokenFamilyRepository();
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      hash: 'hash-2',
    });
    await repo.save(family);
    expect((await repo.findById(family.id))?.id).toBe(family.id);
  });

  it('revokeByUser affects only matching users', async () => {
    const faker = createSeededFaker(13);
    const repo = new MemoryRefreshTokenFamilyRepository();
    const userA = faker.string.uuid();
    const userB = faker.string.uuid();
    const a = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: userA,
      hash: 'a',
    });
    const b = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: userB,
      hash: 'b',
    });
    await repo.save(a);
    await repo.save(b);

    const affected = await repo.revokeByUser(userA);
    expect(affected).toHaveLength(1);
    expect((await repo.findByHash('a'))?.status).toBe('revoked');
    expect((await repo.findByHash('b'))?.status).toBe('active');
  });

  it('revokeByAccount respects account scope', async () => {
    const faker = createSeededFaker(14);
    const repo = new MemoryRefreshTokenFamilyRepository();
    const account = faker.string.uuid();
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      accountId: account,
      hash: 'h',
    });
    await repo.save(family);
    const affected = await repo.revokeByAccount(account);
    expect(affected).toHaveLength(1);
    expect((await repo.findByHash('h'))?.status).toBe('revoked');
    expect(await repo.revokeByAccount('other')).toHaveLength(0);
  });

  it('revokeByDevice respects device scope', async () => {
    const faker = createSeededFaker(15);
    const repo = new MemoryRefreshTokenFamilyRepository();
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      deviceId: 'device-x',
      hash: 'h',
    });
    await repo.save(family);
    expect(await repo.revokeByDevice('device-x')).toHaveLength(1);
    expect((await repo.findByHash('h'))?.status).toBe('revoked');
    expect(await repo.revokeByDevice('other')).toHaveLength(0);
  });

  it('revokeBySession respects session scope', async () => {
    const faker = createSeededFaker(16);
    const repo = new MemoryRefreshTokenFamilyRepository();
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      sessionId: 'session-x',
      hash: 'h',
    });
    await repo.save(family);
    expect(await repo.revokeBySession('session-x')).toHaveLength(1);
    expect((await repo.findByHash('h'))?.status).toBe('revoked');
    expect(await repo.revokeBySession('other')).toHaveLength(0);
  });

  it('cannot re-rotate a revoked family', async () => {
    const faker = createSeededFaker(17);
    const repo = new MemoryRefreshTokenFamilyRepository();
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      hash: 'h',
    });
    await repo.save(family);
    await repo.revokeBySession(family.sessionId ?? '');
    // session may be null; revoke by user instead
    await repo.revokeByUser(family.userId);

    const stored = await repo.findByHash('h');
    expect(() => stored?.rotate('new-hash')).toThrow();
  });
});
