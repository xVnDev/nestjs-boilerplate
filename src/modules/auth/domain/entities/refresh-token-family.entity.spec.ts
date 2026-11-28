import { describe, expect, it, vi } from 'vitest';
import { createSeededFaker } from '../../../../common/fixtures/seeded-faker.js';
import { ConflictDomainError } from '../../../shared/domain/domain-error.js';
import { RefreshTokenFamily } from './refresh-token-family.entity.js';
import { TokenHash } from '../value-objects/token-hash.vo.js';

describe('RefreshTokenFamily', () => {
  function makeHasher() {
    return vi.fn((token: string) => `salted:${token}`);
  }

  it('stores only hashes, never raw tokens', () => {
    const faker = createSeededFaker(2);
    const hasher = makeHasher();
    const rawToken = faker.string.uuid();
    const hash = hasher(rawToken);
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      hash,
    });

    expect(family.hashes).toHaveLength(1);
    expect(family.hashes[0].value).toBe(hash);
    expect(family.hashes[0].value).not.toBe(rawToken);
    expect(family.currentGeneration).toBe(0);
    expect(family.status).toBe('active');
  });

  it('advances the generation on a valid rotate', () => {
    const faker = createSeededFaker(3);
    const hasher = makeHasher();
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      hash: hasher(faker.string.uuid()),
    });

    const newHash = hasher(faker.string.uuid());
    family.rotate(newHash);

    expect(family.currentGeneration).toBe(1);
    expect(family.currentHash?.value).toBe(newHash);
    expect(family.hashes).toHaveLength(2);
  });

  it('does not treat the current generation as reuse', () => {
    const faker = createSeededFaker(4);
    const hasher = makeHasher();
    const current = hasher(faker.string.uuid());
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      hash: current,
    });

    expect(family.detectReuse(current)).toBe(false);
    expect(family.status).toBe('active');
  });

  it('revokes the whole family when an older generation is presented', () => {
    const faker = createSeededFaker(5);
    const hasher = makeHasher();
    const oldHash = hasher(faker.string.uuid());
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      hash: oldHash,
    });
    family.rotate(hasher(faker.string.uuid()));

    const reuse = family.detectReuse(oldHash);

    expect(reuse).toBe(true);
    expect(family.status).toBe('revoked');
    expect(family.isRevoked()).toBe(true);
  });

  it('throws when rotating a revoked family', () => {
    const faker = createSeededFaker(6);
    const hasher = makeHasher();
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      hash: hasher(faker.string.uuid()),
    });
    family.revokeFamily();

    expect(() => family.rotate(hasher(faker.string.uuid()))).toThrow(
      ConflictDomainError,
    );
  });

  it('supports TokenHash instances directly', () => {
    const faker = createSeededFaker(7);
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      hash: new TokenHash('hash-1'),
    });
    family.rotate(new TokenHash('hash-2'));
    expect(family.detectReuse('hash-1')).toBe(true);
  });
  it('supports positional constructor arguments', () => {
    const family = new RefreshTokenFamily(
      'family-1',
      'user-1',
      'hash-1',
      'account-1',
      'device-1',
      'session-1',
      0,
      'active',
    );
    expect(family.id).toBe('family-1');
    expect(family.userId).toBe('user-1');
    expect(family.accountId).toBe('account-1');
    expect(family.deviceId).toBe('device-1');
    expect(family.sessionId).toBe('session-1');
    expect(family.currentGeneration).toBe(0);
  });

  it('normalises multiple hash props', () => {
    const family = new RefreshTokenFamily({
      id: 'f1',
      userId: 'u1',
      tokenHashes: ['h1'],
      hashes: ['h2'],
      tokenHash: 'h3',
      currentHash: 'h4',
      hash: 'h5',
      currentGeneration: 10,
    });
    expect(family.hashes.length).toBe(5);
    expect(family.currentGeneration).toBe(4);
  });

  it('throws when userId is missing', () => {
    expect(() => new RefreshTokenFamily({ id: 'f1', userId: '' })).toThrow();
    expect(() => new RefreshTokenFamily({ id: 'f1', userId: '   ' })).toThrow();
  });

  it('clamps currentGeneration', () => {
    const low = new RefreshTokenFamily({
      id: 'f1',
      userId: 'u1',
      hash: 'h1',
      currentGeneration: -5,
    });
    expect(low.currentGeneration).toBe(-1);
    const high = new RefreshTokenFamily({
      id: 'f2',
      userId: 'u1',
      hash: 'h1',
      currentGeneration: 99,
    });
    expect(high.currentGeneration).toBe(0);
  });

  it('returns undefined currentHash when empty', () => {
    const family = new RefreshTokenFamily({ id: 'f1', userId: 'u1' });
    expect(family.currentHash).toBeUndefined();
  });

  it('reports active and revoked status', () => {
    const family = new RefreshTokenFamily({
      id: 'f1',
      userId: 'u1',
      hash: 'h1',
    });
    expect(family.isActive()).toBe(true);
    family.revokeFamily();
    expect(family.isRevoked()).toBe(true);
    expect(family.isActive()).toBe(false);
  });

  it('detects reuse when family is already revoked', () => {
    const family = new RefreshTokenFamily({
      id: 'f1',
      userId: 'u1',
      hash: 'h1',
    });
    family.revokeFamily();
    expect(family.detectReuse('other')).toBe(true);
  });

  it('returns false when presented hash is unknown', () => {
    const family = new RefreshTokenFamily({
      id: 'f1',
      userId: 'u1',
      hash: 'h1',
    });
    expect(family.detectReuse('unknown')).toBe(false);
    expect(family.status).toBe('active');
  });

  it('checks hasHash membership', () => {
    const family = new RefreshTokenFamily({
      id: 'f1',
      userId: 'u1',
      hash: 'h1',
    });
    expect(family.hasHash('h1')).toBe(true);
    expect(family.hasHash('h2')).toBe(false);
  });

  it('supports familyId and TokenHash instances', () => {
    const family = new RefreshTokenFamily({
      familyId: '  family-2  ',
      userId: 'u1',
      hash: new TokenHash('h9'),
    });
    expect(family.id).toBe('family-2');
  });
});
