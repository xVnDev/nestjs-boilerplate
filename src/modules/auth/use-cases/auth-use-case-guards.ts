/**
 * @file Shared guard helpers for auth use cases.
 */

import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import type { TokenBlacklist } from '../../shared/ports/token-blacklist.port.js';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';

export function isRepo(v: unknown): v is UserRepository {
  return (
    !!v &&
    typeof (v as { findByEmail?: unknown }).findByEmail === 'function' &&
    typeof (v as { save?: unknown }).save === 'function'
  );
}

export function isFamilyRepo(v: unknown): v is RefreshTokenFamilyRepository {
  return (
    !!v &&
    (typeof (v as { revokeByUser?: unknown }).revokeByUser === 'function' ||
      typeof (v as { revokeByAccount?: unknown }).revokeByAccount ===
        'function')
  );
}

export function isBlacklist(v: unknown): v is TokenBlacklist {
  return !!v && typeof (v as { add?: unknown }).add === 'function';
}

export function isRevokeUseCase(
  v: unknown,
): v is { execute: (...args: any[]) => any } {
  return !!v && typeof (v as { execute?: unknown }).execute === 'function';
}

export function isRevocationObject(v: unknown): boolean {
  return (
    !!v &&
    (typeof (v as { revokeAll?: unknown }).revokeAll === 'function' ||
      typeof (v as { revokeAllTokens?: unknown }).revokeAllTokens ===
        'function' ||
      typeof (v as { invalidateAll?: unknown }).invalidateAll === 'function')
  );
}
