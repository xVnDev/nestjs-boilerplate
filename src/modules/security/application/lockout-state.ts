/**
 * @file Shared lockout state helpers.
 *
 * The local strategy and the login use case both reconcile the persisted user
 * aggregate with the lockout policy and store. Keeping that mapping in one
 * place prevents the two entry points from drifting apart.
 */

import type {
  LockoutDecision,
  LockoutPolicy,
} from '../domain/lockout-policy.js';
import type {
  LockoutState,
  LockoutStorePort,
} from '../domain/ports/lockout-store.port.js';

/** Structural check for the lockout store port used by variadic constructors. */
export function isLockoutStore(value: unknown): value is LockoutStorePort {
  return (
    !!value &&
    typeof (value as { recordFailure?: unknown }).recordFailure ===
      'function' &&
    typeof (value as { isLocked?: unknown }).isLocked === 'function' &&
    typeof (value as { reset?: unknown }).reset === 'function'
  );
}

/** Storage key for a user, falling back to the normalized email. */
export function lockoutKeyFor(user: unknown, fallback: string): string {
  const id = (user as { id?: unknown } | null | undefined)?.id;
  if (typeof id === 'string' || typeof id === 'number') {
    return String(id);
  }
  return fallback;
}

/** Normalizes the aggregate's lockout columns into a policy state. */
export function readLockoutState(user: unknown): LockoutState {
  const aggregate = user as Record<string, any> | null | undefined;
  return {
    failedAttempts: Number(aggregate?.failedLoginAttempts ?? 0),
    firstFailedAt: null,
    lockedUntil: aggregate?.lockedUntil ?? null,
    lockoutLevel: aggregate?.lockoutLevel ?? null,
    temporaryLockCount: Number(aggregate?.temporaryLockCount ?? 0),
  };
}

/** True when the aggregate carries any persisted lockout state. */
export function hasPersistedLockout(user: unknown): boolean {
  const aggregate = user as Record<string, any> | null | undefined;
  return (
    Number(aggregate?.failedLoginAttempts ?? 0) !== 0 ||
    aggregate?.lockoutLevel !== null ||
    aggregate?.lockedUntil !== null ||
    Number(aggregate?.temporaryLockCount ?? 0) !== 0
  );
}

/** Copies a policy decision onto the aggregate. */
export function applyLockoutDecision(
  user: unknown,
  decision: LockoutDecision,
): void {
  (
    user as
      | { applyLockoutState?: (state: Record<string, unknown>) => void }
      | null
      | undefined
  )?.applyLockoutState?.({
    failedLoginAttempts: decision.failedAttempts,
    lockoutLevel: decision.level,
    lockedUntil: decision.lockedUntil ? new Date(decision.lockedUntil) : null,
    temporaryLockCount: decision.temporaryLockCount,
  });
}

/** Clears any persisted lockout state on the aggregate. */
export function clearUserLockout(user: unknown): void {
  (user as { clearLockout?: () => void } | null | undefined)?.clearLockout?.();
}

/**
 * Records a failed attempt in the store and registers it with the policy,
 * applying the resulting decision to the aggregate.
 */
export async function registerLockoutFailure(
  user: unknown,
  store: LockoutStorePort,
  policy: LockoutPolicy,
  key: string,
  now: number,
): Promise<LockoutDecision> {
  await store.recordFailure(key, now);
  const decision = policy.registerFailure(readLockoutState(user), now);
  applyLockoutDecision(user, decision);
  return decision;
}

/**
 * Clears the store entry and the aggregate state. Returns true when the
 * aggregate changed and therefore needs to be saved.
 */
export async function resetLockout(
  user: unknown,
  store: LockoutStorePort,
  key: string,
): Promise<boolean> {
  await store.reset(key);
  if (!hasPersistedLockout(user)) return false;
  clearUserLockout(user);
  return true;
}
