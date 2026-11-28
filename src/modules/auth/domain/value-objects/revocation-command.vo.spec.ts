import { describe, expect, it } from 'vitest';
import { createSeededFaker } from '../../../../common/fixtures/seeded-faker.js';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { RevocationCommand } from './revocation-command.vo.js';
import { RevocationScope } from './revocation-scope.vo.js';

describe('RevocationCommand', () => {
  it('rejects missing targets', () => {
    expect(() => new RevocationCommand({ scope: 'account' })).toThrow(
      ValidationDomainError,
    );
    expect(() => new RevocationCommand({ scope: 'user' })).toThrow(
      ValidationDomainError,
    );
    expect(() => new RevocationCommand({ scope: 'device' })).toThrow(
      ValidationDomainError,
    );
    expect(() => new RevocationCommand({ scope: 'session' })).toThrow(
      ValidationDomainError,
    );
  });

  it('accepts valid targets', () => {
    const faker = createSeededFaker(33);
    const accountId = faker.string.uuid();
    const userId = faker.string.uuid();
    const command = new RevocationCommand({
      scope: 'account',
      accountId,
    });
    expect(command.scope.type).toBe('account');
    expect(command.accountId).toBe(accountId);

    const userCommand = new RevocationCommand(
      RevocationScope.user(userId),
      userId,
    );
    expect(userCommand.scope.type).toBe('user');
    expect(userCommand.userId).toBe(userId);
  });

  it('keeps scope and identifiers in sync', () => {
    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    expect(command.scope.sessionId).toBe('session-1');
    expect(command.sessionId).toBe('session-1');
  });
});
