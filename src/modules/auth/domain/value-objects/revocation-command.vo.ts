/**
 * @file Revoke tokens use case (multi-scope).
 */

import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import {
  RevocationBase,
  RevocationProps,
  normaliseRevocationFields,
} from './revocation-scope.vo.js';
import { RevocationScope } from './revocation-scope.vo.js';

export class RevocationCommand extends RevocationBase {
  public constructor(...args: unknown[]) {
    let type: RevocationProps['type'];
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
        type = scopeInput as RevocationProps['type'];
      } else if (scopeInput && typeof scopeInput === 'object') {
        const s = scopeInput as Record<string, unknown>;
        type = (s.type ?? s.scope) as RevocationProps['type'];
      } else {
        throw new ValidationDomainError('Revocation command requires a scope');
      }

      const fields = normaliseRevocationFields(raw);
      if (fields.accountId !== undefined) accountId = fields.accountId;
      if (fields.userId !== undefined) userId = fields.userId;
      if (fields.deviceId !== undefined || raw.deviceId === null)
        deviceId = fields.deviceId;
      if (fields.sessionId !== undefined || raw.sessionId === null)
        sessionId = fields.sessionId;
    } else if (args.length >= 1) {
      const first = args[0];
      if (first instanceof RevocationScope) {
        type = first.type;
        accountId = first.accountId;
        userId = first.userId;
        deviceId = first.deviceId;
        sessionId = first.sessionId;
      } else if (typeof first === 'string') {
        type = first as RevocationProps['type'];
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
          throw new ValidationDomainError(
            'Device revocation requires deviceId',
          );
        break;
      case 'session':
        if (!sessionId)
          throw new ValidationDomainError(
            'Session revocation requires sessionId',
          );
        break;
    }

    super({ type, accountId, userId, deviceId, sessionId });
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
}
