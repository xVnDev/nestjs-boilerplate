/**
 * @file Lockout store port.
 */

import { createHash } from 'node:crypto';

/**
 * Narrow contract for recording failed authentication attempts and
 * tracking account lock state. Keys are always hashed user identifiers;
 * raw emails or other PII must never be used as storage keys.
 */
export interface LockoutStorePort {
  /** Records a failed attempt for `key` (a user identifier, hashed internally). */
  recordFailure(key: string, now?: number | Date): Promise<number>;
  /** Returns true when `key` is currently locked. */
  isLocked(key: string, now?: number | Date): Promise<boolean>;
  /** Clears all lock state for `key`. */
  reset(key: string): Promise<void>;
}

/** Backwards-compatible alias. */
export type LockoutStore = LockoutStorePort;

/** DI token for the lockout store port. */
export const LOCKOUT_STORE: (symbol & { readonly __port: LockoutStorePort }) =
  Symbol.for('LOCKOUT_STORE') as symbol & { readonly __port: LockoutStorePort };

/** Helper to hash a raw identifier into a storage key. */
export function hashLockoutKey(identifier: string): string {
  return createHash('sha256').update(String(identifier)).digest('hex');
}
