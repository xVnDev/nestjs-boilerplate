/**
 * @file Shared guard helpers for auth use cases.
 */

import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import type { TokenBlacklist } from '../../shared/ports/token-blacklist.port.js';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';
import type { PasswordHasher } from '../../shared/ports/password-hasher.port.js';
import type { PasswordResetTokenPort } from '../../shared/ports/password-reset-token/password-reset-token.port.js';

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
  const o = v as any;
  return (
    !!v &&
    typeof o?.execute === 'function' &&
    typeof o?.check !== 'function' &&
    typeof o?.enforce !== 'function' &&
    typeof o?.validate !== 'function'
  );
}

export function isHasher(v: unknown): v is PasswordHasher {
  const o = v as any;
  return !!v && typeof o?.hash === 'function';
}

export function isResetTokens(v: unknown): v is PasswordResetTokenPort {
  return (
    !!v &&
    typeof (v as { issue?: unknown }).issue === 'function' &&
    typeof (v as { consume?: unknown }).consume === 'function'
  );
}

export function isVerifier(v: unknown): boolean {
  const o = v as any;
  return (
    !!v &&
    typeof o?.verify === 'function' &&
    typeof o?.hash !== 'function' &&
    typeof o?.issueAccessToken !== 'function' &&
    typeof o?.enqueue !== 'function' &&
    typeof o?.produce !== 'function' &&
    typeof o?.findByEmail !== 'function'
  );
}

export function isPolicy(v: unknown): boolean {
  const o = v as any;
  return (
    !!v &&
    (typeof o?.check === 'function' ||
      typeof o?.enforce === 'function' ||
      typeof o?.validate === 'function' ||
      typeof o?.execute === 'function')
  );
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
