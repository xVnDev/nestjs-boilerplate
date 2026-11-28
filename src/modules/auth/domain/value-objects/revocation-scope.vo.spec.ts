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
  it('constructs from an existing scope', () => {
    const original = RevocationScope.user('user-1', 'account-1');
    const copy = new RevocationScope(original);
    expect(copy.type).toBe('user');
    expect(copy.userId).toBe('user-1');
    expect(copy.accountId).toBe('account-1');
  });

  it('ignores non-string fields', () => {
    const scope = new RevocationScope({
      type: 'account',
      accountId: 123 as any,
      userId: 456 as any,
      deviceId: 789 as any,
      sessionId: 999 as any,
    });
    expect(scope.accountId).toBeUndefined();
    expect(scope.userId).toBeUndefined();
    expect(scope.deviceId).toBeUndefined();
    expect(scope.sessionId).toBeUndefined();
  });

  it('accepts null device and session', () => {
    const scope = new RevocationScope({
      type: 'device',
      deviceId: null,
    });
    expect(scope.deviceId).toBeNull();
    const session = new RevocationScope({
      type: 'session',
      sessionId: null,
    });
    expect(session.sessionId).toBeNull();
  });
  it('constructs from a scope property', () => {
    const scope = new RevocationScope({
      scope: 'device',
      deviceId: 'device-1',
    });
    expect(scope.type).toBe('device');
    expect(scope.deviceId).toBe('device-1');
  });
});
