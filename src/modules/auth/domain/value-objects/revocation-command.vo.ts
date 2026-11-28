/**
 * @file Revocation command value object.
 */

import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { ValueObject } from '../../../shared/domain/value-object.base.js';
import { RevocationScope, normaliseRevocationFields } from './revocation-scope.vo.js';
import type { RevocationScopeType } from './revocation-scope.vo.js';

interface RevocationCommandProps {
  type: RevocationScopeType;
  accountId?: string;
  userId?: string;
  deviceId?: string | null;
  sessionId?: string | null;
}

export class RevocationCommand extends ValueObject<RevocationCommandProps> {
  public constructor(...args: unknown[]) {
    let type: RevocationScopeType;
    let accountId: string | undefined;
    let userId: string | undefined;
    let deviceId: string | null | undefined;
    let sessionId: string | null | undefined;

    if (args.length === 1 && args[0] && typeof args[0] === 'object') {
      const raw = args[0] as Record<string, unknown>;
      const scopeInput = raw.scope ?? raw;
      if (scopeInput instanceof RevocationScope) {
        type = scopeInput.type;
        accountId = scopeInput.accountId;
        userId = scopeInput.userId;
        deviceId = scopeInput.deviceId;
        sessionId = scopeInput.sessionId;
      } else if (typeof scopeInput === 'string') {
        type = scopeInput as RevocationScopeType;
      } else if (scopeInput && typeof scopeInput === 'object') {
        const s = scopeInput as Record<string, unknown>;
        type = (s.type ?? s.scope) as RevocationScopeType;
      } else {
        throw new ValidationDomainError('Revocation command requires a scope');
      }

      if (typeof raw.accountId === 'string') accountId = raw.accountId;
      if (typeof raw.userId === 'string') userId = raw.userId;
      if (raw.deviceId === null || typeof raw.deviceId === 'string')
        deviceId = raw.deviceId as string | null;
      if (raw.sessionId === null || typeof raw.sessionId === 'string')
        sessionId = raw.sessionId as string | null;
    } else if (args.length >= 1) {
      const first = args[0];
      if (first instanceof RevocationScope) {
        type = first.type;
        accountId = first.accountId;
        userId = first.userId;
        deviceId = first.deviceId;
        sessionId = first.sessionId;
      } else if (typeof first === 'string') {
        type = first as RevocationScopeType;
      } else {
        throw new ValidationDomainError('Revocation command requires a scope');
      }
      if (typeof args[1] === 'string') accountId = args[1];
      if (typeof args[2] === 'string') userId = args[2];
      if (args[3] === null || typeof args[3] === 'string')
        deviceId = args[3] as string | null;
      if (args[4] === null || typeof args[4] === 'string')
        sessionId = args[4] as string | null;
    } else {
      throw new ValidationDomainError('Revocation command requires a scope');
    }

    if (
      type !== 'account' &&
      type !== 'user' &&
      type !== 'device' &&
      type !== 'session'
    ) {
      throw new ValidationDomainError('Invalid revocation scope');
    }

    switch (type) {
      case 'account':
        if (!accountId)
          throw new ValidationDomainError(
            'Account revocation requires accountId',
          );
        break;
      case 'user':
        if (!userId)
          throw new ValidationDomainError('User revocation requires userId');
        break;
      case 'device':
        if (!deviceId)
          throw new ValidationDomainError('Device revocation requires deviceId');
        break;
      case 'session':
        if (!sessionId)
          throw new ValidationDomainError('Session revocation requires sessionId');
        break;
    }

    super({ type, accountId, userId, deviceId, sessionId });
    Object.freeze(this);
  }

  public get scope(): RevocationScope {
    const props = this.getProps();
    return new RevocationScope({
      type: props.type,
      accountId: props.accountId,
      userId: props.userId,
      deviceId: props.deviceId,
      sessionId: props.sessionId,
    });
  }

  public get type(): RevocationScopeType {
    return this.getProps().type;
  }

  public get accountId(): string | undefined {
    return this.getProps().accountId;
  }

  public get userId(): string | undefined {
    return this.getProps().userId;
  }

  public get deviceId(): string | null | undefined {
    return this.getProps().deviceId;
  }

  public get sessionId(): string | null | undefined {
    return this.getProps().sessionId;
  }
}

