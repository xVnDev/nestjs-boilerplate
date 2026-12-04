/**
 * @file Unit tests for the shared lockout state helpers.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  applyLockoutDecision,
  clearUserLockout,
  hasPersistedLockout,
  isLockoutStore,
  lockoutKeyFor,
  readLockoutState,
  registerLockoutFailure,
  resetLockout,
} from './lockout-state.js';
import { LockoutPolicy } from '../domain/lockout-policy.js';

describe('lockout-state', () => {
  it('recognizes a complete lockout store', () => {
    const store = {
      recordFailure: vi.fn(),
      isLocked: vi.fn(),
      reset: vi.fn(),
    };
    expect(isLockoutStore(store)).toBe(true);
    expect(isLockoutStore(null)).toBe(false);
    expect(isLockoutStore(undefined)).toBe(false);
    expect(isLockoutStore('nope')).toBe(false);
    expect(isLockoutStore({ isLocked: vi.fn(), reset: vi.fn() })).toBe(false);
  });

  it('derives the storage key from the user id or the fallback', () => {
    expect(lockoutKeyFor({ id: 'user-1' }, 'fallback@example.com')).toBe(
      'user-1',
    );
    expect(lockoutKeyFor({ id: 42 }, 'fallback@example.com')).toBe('42');
    expect(lockoutKeyFor(null, 'fallback@example.com')).toBe(
      'fallback@example.com',
    );
    expect(lockoutKeyFor({}, 'fallback@example.com')).toBe(
      'fallback@example.com',
    );
  });

  it('normalizes the aggregate lockout columns', () => {
    expect(readLockoutState(null)).toEqual({
      failedAttempts: 0,
      firstFailedAt: null,
      lockedUntil: null,
      lockoutLevel: null,
      temporaryLockCount: 0,
    });
    expect(
      readLockoutState({
        failedLoginAttempts: '3',
        lockoutLevel: 'temporary',
        lockedUntil: 1_000,
        temporaryLockCount: '2',
      }),
    ).toEqual({
      failedAttempts: 3,
      firstFailedAt: null,
      lockedUntil: 1_000,
      lockoutLevel: 'temporary',
      temporaryLockCount: 2,
    });
  });

  it('detects persisted lockout state', () => {
    expect(
      hasPersistedLockout({
        failedLoginAttempts: 0,
        lockoutLevel: null,
        lockedUntil: null,
        temporaryLockCount: 0,
      }),
    ).toBe(false);
    expect(hasPersistedLockout({ failedLoginAttempts: 1 })).toBe(true);
    expect(hasPersistedLockout({ lockoutLevel: 'temporary' })).toBe(true);
    expect(hasPersistedLockout({ lockedUntil: new Date() })).toBe(true);
    expect(hasPersistedLockout({ temporaryLockCount: 1 })).toBe(true);
  });

  it('applies a decision to the aggregate', () => {
    const user = { applyLockoutState: vi.fn() };
    applyLockoutDecision(user, {
      status: 'temporary',
      level: 'temporary',
      locked: true,
      failedAttempts: 5,
      temporaryLockCount: 1,
      lockedUntil: 1_000,
      reason: 'temporary-applied',
    });
    expect(user.applyLockoutState).toHaveBeenCalledWith({
      failedLoginAttempts: 5,
      lockoutLevel: 'temporary',
      lockedUntil: new Date(1_000),
      temporaryLockCount: 1,
    });
  });

  it('maps a missing lockedUntil to null and tolerates aggregates without the hook', () => {
    const user = { applyLockoutState: vi.fn() };
    applyLockoutDecision(user, {
      status: 'permanent',
      level: 'permanent',
      locked: true,
      failedAttempts: 9,
      temporaryLockCount: 3,
      lockedUntil: null,
      reason: 'permanent-applied',
    });
    expect(user.applyLockoutState).toHaveBeenCalledWith(
      expect.objectContaining({ lockedUntil: null }),
    );
    expect(() => applyLockoutDecision({}, {} as any)).not.toThrow();
  });

  it('clears aggregate lockout state when supported', () => {
    const user = { clearLockout: vi.fn() };
    clearUserLockout(user);
    expect(user.clearLockout).toHaveBeenCalled();
    expect(() => clearUserLockout({})).not.toThrow();
  });

  it('records failures and applies the resulting decision', async () => {
    const user = {
      failedLoginAttempts: 0,
      lockoutLevel: null,
      lockedUntil: null,
      temporaryLockCount: 0,
      applyLockoutState: vi.fn(function (this: any, state: any) {
        Object.assign(this, state);
      }),
    };
    const store = {
      recordFailure: vi.fn().mockResolvedValue(1),
      isLocked: vi.fn(),
      reset: vi.fn(),
    };
    const policy = new LockoutPolicy({
      maxFailedAttempts: 2,
      windowSeconds: 60,
      temporaryLockSeconds: 30,
      permanentAfterCycles: 3,
    });
    const now = Date.now();

    const decision = await registerLockoutFailure(
      user,
      store,
      policy,
      'user-1',
      now,
    );

    expect(store.recordFailure).toHaveBeenCalledWith('user-1', now);
    expect(decision.failedAttempts).toBe(1);
    expect(user.applyLockoutState).toHaveBeenCalledWith(
      expect.objectContaining({ failedLoginAttempts: 1 }),
    );
  });

  it('resets the store and reports whether the aggregate changed', async () => {
    const store = {
      recordFailure: vi.fn(),
      isLocked: vi.fn(),
      reset: vi.fn().mockResolvedValue(undefined),
    };
    const clean = {
      failedLoginAttempts: 0,
      lockoutLevel: null,
      lockedUntil: null,
      temporaryLockCount: 0,
    };

    await expect(resetLockout(clean, store, 'user-1')).resolves.toBe(false);
    expect(store.reset).toHaveBeenCalledWith('user-1');

    const locked = {
      failedLoginAttempts: 3,
      lockoutLevel: 'temporary',
      lockedUntil: new Date(),
      temporaryLockCount: 1,
      clearLockout: vi.fn(),
    };
    await expect(resetLockout(locked, store, 'user-2')).resolves.toBe(true);
    expect(locked.clearLockout).toHaveBeenCalled();
  });
});
