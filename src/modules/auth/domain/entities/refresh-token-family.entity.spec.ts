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
});
