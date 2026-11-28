import { describe, expect, it } from 'vitest';
import { createSeededFaker } from '../../../../common/fixtures/seeded-faker.js';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { RefreshTokenFamily } from '../entities/refresh-token-family.entity.js';
import { RevocationScope } from './revocation-scope.vo.js';

describe('RevocationScope', () => {
  it('rejects an invalid scope', () => {
    expect(() => new RevocationScope('nope' as any)).toThrow(
      ValidationDomainError,
    );
  });

  it('matches the intended families', () => {
    const faker = createSeededFaker(31);
    const accountId = faker.string.uuid();
    const userId = faker.string.uuid();
    const deviceId = 'device-1';
    const sessionId = 'session-1';

    const families = [
      new RefreshTokenFamily({
        id: faker.string.uuid(),
        userId,
        accountId,
        deviceId,
        sessionId,
        hash: 'h1',
      }),
      new RefreshTokenFamily({
        id: faker.string.uuid(),
        userId: faker.string.uuid(),
        accountId: faker.string.uuid(),
        deviceId: 'other-device',
        sessionId: 'other-session',
        hash: 'h2',
      }),
    ];

    expect(
      families.filter((f) => RevocationScope.account(accountId).matches(f)),
    ).toHaveLength(1);
    expect(
      families.filter((f) => RevocationScope.user(userId).matches(f)),
    ).toHaveLength(1);
    expect(
      families.filter((f) => RevocationScope.device(deviceId).matches(f)),
    ).toHaveLength(1);
    expect(
      families.filter((f) => RevocationScope.session(sessionId).matches(f)),
    ).toHaveLength(1);
  });

  it('does not match mismatched targets', () => {
    const faker = createSeededFaker(32);
    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      accountId: faker.string.uuid(),
      deviceId: 'd',
      sessionId: 's',
      hash: 'h',
    });
    expect(RevocationScope.account('other').matches(family)).toBe(false);
    expect(RevocationScope.user('other').matches(family)).toBe(false);
    expect(RevocationScope.device('other').matches(family)).toBe(false);
    expect(RevocationScope.session('other').matches(family)).toBe(false);
  });
});
