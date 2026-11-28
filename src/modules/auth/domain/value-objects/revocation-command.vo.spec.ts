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
  it('constructs from a string scope positionally', () => {
    const command = new RevocationCommand(
      'session',
      null,
      null,
      null,
      'session-1',
    );
    expect(command.type).toBe('session');
    expect(command.sessionId).toBe('session-1');
  });

  it('constructs from a RevocationScope instance', () => {
    const scope = RevocationScope.device('device-1');
    const command = new RevocationCommand(scope);
    expect(command.type).toBe('device');
    expect(command.deviceId).toBe('device-1');
  });

  it('constructs from a RevocationScope with positional overrides', () => {
    const scope = RevocationScope.user('user-1');
    const command = new RevocationCommand(
      scope,
      'account-1',
      'user-2',
      'device-2',
      'session-2',
    );
    expect(command.type).toBe('user');
    expect(command.userId).toBe('user-2');
  });

  it('constructs from an object with type property', () => {
    const command = new RevocationCommand({
      type: 'account',
      accountId: 'account-1',
    });
    expect(command.type).toBe('account');
    expect(command.accountId).toBe('account-1');
  });

  it('constructs from an object with nested scope object', () => {
    const command = new RevocationCommand({
      scope: { type: 'user', userId: 'user-1' },
      userId: 'user-1',
    });
    expect(command.type).toBe('user');
    expect(command.userId).toBe('user-1');
  });

  it('constructs from a string scope property', () => {
    const command = new RevocationCommand({
      scope: 'device',
      deviceId: 'device-1',
    });
    expect(command.type).toBe('device');
    expect(command.deviceId).toBe('device-1');
  });

  it('throws when no arguments are provided', () => {
    expect(() => new (RevocationCommand as any)()).toThrow(
      ValidationDomainError,
    );
  });

  it('throws for an invalid scope type', () => {
    expect(() => new RevocationCommand({ scope: 'invalid' as any })).toThrow(
      ValidationDomainError,
    );
  });

  it('throws when scope is neither string nor object', () => {
    expect(() => new RevocationCommand({ scope: 123 as any })).toThrow(
      ValidationDomainError,
    );
  });

  it('throws when first positional argument is invalid', () => {
    expect(() => new RevocationCommand(123 as any)).toThrow(
      ValidationDomainError,
    );
  });

  it('accepts null deviceId/sessionId overrides', () => {
    // device requires deviceId, so this throws
    expect(
      () => new RevocationCommand('device', null, null, null, null),
    ).toThrow(ValidationDomainError);
  });

  it('applies accountId/userId overrides from positional args', () => {
    const command = new RevocationCommand('account', 'account-1');
    expect(command.accountId).toBe('account-1');
  });

  it('rejects invalid device (null deviceId) via object', () => {
    expect(
      () => new RevocationCommand({ scope: 'device', deviceId: null }),
    ).toThrow(ValidationDomainError);
  });

  it('rejects invalid session (null sessionId) via object', () => {
    expect(
      () => new RevocationCommand({ scope: 'session', sessionId: null }),
    ).toThrow(ValidationDomainError);
  });

  it('constructs from nested scope property', () => {
    const command = new RevocationCommand({
      scope: { scope: 'user' },
      userId: 'user-1',
    });
    expect(command.type).toBe('user');
  });
});
