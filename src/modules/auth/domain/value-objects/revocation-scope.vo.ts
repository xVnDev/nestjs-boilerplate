/**
 * @file Revocation scope value object.
 */

import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { ValueObject } from '../../../shared/domain/value-object.base.js';
import type { RefreshTokenFamily } from '../entities/refresh-token-family.entity.js';

export type RevocationScopeType = 'account' | 'user' | 'device' | 'session';

export interface RevocationProps {
  type: RevocationScopeType;
  accountId?: string;
  userId?: string;
  deviceId?: string | null;
  sessionId?: string | null;
}

/**
 * Normalises the optional revocation fields from a raw record.
 */
export function normaliseRevocationFields(raw: Record<string, unknown>): {
  accountId?: string;
  userId?: string;
  deviceId?: string | null;
  sessionId?: string | null;
} {
  return {
    accountId: typeof raw.accountId === 'string' ? raw.accountId : undefined,
    userId: typeof raw.userId === 'string' ? raw.userId : undefined,
    deviceId:
      raw.deviceId === null || typeof raw.deviceId === 'string'
        ? (raw.deviceId as string | null)
        : undefined,
    sessionId:
      raw.sessionId === null || typeof raw.sessionId === 'string'
        ? (raw.sessionId as string | null)
        : undefined,
  };
}

function normaliseType(value: unknown): RevocationScopeType {
  if (
    value === 'account' ||
    value === 'user' ||
    value === 'device' ||
    value === 'session'
  ) {
    return value;
  }
  throw new ValidationDomainError('Invalid revocation scope');
}

/**
 * Shared base for revocation scope/command value objects.
 */
export abstract class RevocationBase extends ValueObject<RevocationProps> {
  protected constructor(props: RevocationProps) {
    super(props);
    Object.freeze(this);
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

  protected static normaliseType(value: unknown): RevocationScopeType {
    return normaliseType(value);
  }
}

export class RevocationScope extends RevocationBase {
  public constructor(
    typeOrProps:
      | RevocationScopeType
      | (Partial<RevocationProps> & {
          scope?: RevocationScopeType | RevocationScope;
        }),
  ) {
    let props: RevocationProps;
    if (typeof typeOrProps === 'string') {
      props = { type: RevocationBase.normaliseType(typeOrProps) };
    } else if (typeOrProps instanceof RevocationScope) {
      const base = typeOrProps.getProps();
      props = { ...base };
    } else {
      const raw = typeOrProps as Record<string, unknown>;
      const type = RevocationBase.normaliseType(raw.type ?? raw.scope);
      const fields = normaliseRevocationFields(raw);
      props = { type, ...fields };
    }
    super(props);
  }

  public matches(family: RefreshTokenFamily): boolean {
    switch (this.type) {
      case 'account':
        return (
          this.accountId !== undefined && family.accountId === this.accountId
        );
      case 'user':
        return this.userId !== undefined && family.userId === this.userId;
      case 'device':
        return (
          this.deviceId !== undefined &&
          this.deviceId !== null &&
          family.deviceId === this.deviceId
        );
      case 'session':
        return (
          this.sessionId !== undefined &&
          this.sessionId !== null &&
          family.sessionId === this.sessionId
        );
      /* v8 ignore next 2 */
      default:
        return false;
    }
  }

  // Factories
  public static account(accountId: string): RevocationScope {
    return new RevocationScope({ type: 'account', accountId });
  }

  public static user(userId: string, accountId?: string): RevocationScope {
    return new RevocationScope({ type: 'user', userId, accountId });
  }

  public static device(deviceId: string): RevocationScope {
    return new RevocationScope({ type: 'device', deviceId });
  }

  public static session(sessionId: string): RevocationScope {
    return new RevocationScope({ type: 'session', sessionId });
  }
}
