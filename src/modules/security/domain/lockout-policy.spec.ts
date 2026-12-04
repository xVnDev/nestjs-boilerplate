import { describe, expect, it, vi } from 'vitest';
import { LockoutPolicy } from './lockout-policy.js';

describe('LockoutPolicy', () => {
  it('locks at exact threshold within lock window', () => {
    const policy = new LockoutPolicy(3, 60, 120);
    const now = 100000;
    const first = now - 1000;
    expect(policy.isLocked(3, first, now)).toBe(true);
  });

  it('does not lock below threshold', () => {
    const policy = new LockoutPolicy(3, 60, 120);
    const now = 100000;
    const first = now - 1000;
    expect(policy.isLocked(2, first, now)).toBe(false);
  });

  it('expires after window', () => {
    const policy = new LockoutPolicy(3, 60, 120);
    const first = 0;
    const now = 61_000;
    expect(policy.isLocked(3, first, now)).toBe(false);
  });

  it('expires after lock duration', () => {
    const policy = new LockoutPolicy(3, 60, 120);
    const first = 0;
    const now = 121_000;
    expect(policy.isLocked(3, first, now)).toBe(false);
  });

  it('accepts config object', () => {
    const policy = new LockoutPolicy({
      maxFailedAttempts: 2,
      windowSeconds: 10,
      lockSeconds: 20,
    });
    expect(policy.maxFailedAttempts).toBe(2);
    expect(policy.isLocked(2, 0, 5000)).toBe(true);
  });

  it('uses defaults when no args', () => {
    const policy = new LockoutPolicy();
    expect(policy.maxFailedAttempts).toBe(5);
    expect(policy.windowSeconds).toBe(900);
    expect(policy.lockSeconds).toBe(1800);
    expect(policy.permanentAfterCycles).toBe(3);
  });

  it('applies temporary/permanent config', () => {
    const policy = new LockoutPolicy({
      maxFailedAttempts: 2,
      windowSeconds: 10,
      temporaryLockSeconds: 30,
      permanentAfterCycles: 4,
    });
    expect(policy.temporaryLockSeconds).toBe(30);
    expect(policy.lockSeconds).toBe(30);
    expect(policy.permanentAfterCycles).toBe(4);
  });

  it('applies windowMs and lockMs config', () => {
    const policy = new LockoutPolicy({
      windowMs: 5000,
      lockMs: 10000,
      threshold: 2,
    });
    expect(policy.windowSeconds).toBe(5);
    expect(policy.lockSeconds).toBe(10);
    expect(policy.maxFailedAttempts).toBe(2);
  });

  it('applies temporaryLockMs config', () => {
    const policy = new LockoutPolicy({ temporaryLockMs: 30000 });
    expect(policy.temporaryLockSeconds).toBe(30);
    expect(policy.lockSeconds).toBe(30);
  });

  it('applies positional args with trailing config', () => {
    const policy = new LockoutPolicy(2, 10, 20, {
      maxAttempts: 4,
      window: 30,
      lock: 40,
      permanentAfterCycles: 5,
    });
    expect(policy.maxFailedAttempts).toBe(4);
    expect(policy.windowSeconds).toBe(30);
    expect(policy.lockSeconds).toBe(40);
    expect(policy.permanentAfterCycles).toBe(5);
  });

  it('applies multiple config objects (else branch)', () => {
    const policy = new LockoutPolicy(
      { maxFailedAttempts: 2 },
      { windowSeconds: 10, lockSeconds: 20, permanentAfterCycles: 2 },
    );
    expect(policy.maxFailedAttempts).toBe(2);
    expect(policy.windowSeconds).toBe(10);
    expect(policy.lockSeconds).toBe(20);
    expect(policy.permanentAfterCycles).toBe(2);
  });

  it('ignores invalid values via readPositive fallback', () => {
    const policy = new LockoutPolicy({
      maxFailedAttempts: 0,
      windowSeconds: -1,
      lockSeconds: NaN,
      permanentAfterCycles: 0,
    });
    expect(policy.maxFailedAttempts).toBe(5);
    expect(policy.windowSeconds).toBe(900);
    expect(policy.lockSeconds).toBe(1800);
    expect(policy.permanentAfterCycles).toBe(3);
  });

  it('positional string first arg works', () => {
    const policy = new LockoutPolicy('3', '60', '120', '2');
    expect(policy.maxFailedAttempts).toBe(3);
    expect(policy.windowSeconds).toBe(60);
    expect(policy.lockSeconds).toBe(120);
    expect(policy.permanentAfterCycles).toBe(2);
  });

  it('handles failedAttempts object variants', () => {
    const policy = new LockoutPolicy(2, 10, 20);
    const now = 1000;
    const first = 0;
    expect(policy.isLocked({ count: 2 } as any, first, now)).toBe(true);
    expect(policy.isLocked({ failures: 2 } as any, first, now)).toBe(true);
    expect(policy.isLocked({ attempts: 2 } as any, first, now)).toBe(true);
    expect(policy.isLocked({ failedAttempts: 2 } as any, first, now)).toBe(
      true,
    );
    expect(policy.isLocked({ foo: 1 } as any, first, now)).toBe(false);
  });

  it('handles non-finite count', () => {
    const policy = new LockoutPolicy(2, 10, 20);
    expect(policy.isLocked(NaN, 0, 1000)).toBe(false);
  });

  it('uses Date.now when timestamp/now omitted', () => {
    vi.useFakeTimers();
    vi.setSystemTime(100000);
    const policy = new LockoutPolicy(1, 10, 20);
    const res = policy.isLocked(1);
    expect(typeof res).toBe('boolean');
    vi.useRealTimers();
  });

  it('toMillis handles Date, number, numeric string, date string, fallback', () => {
    const policy = new LockoutPolicy(1, 10, 20);
    const now = 5000;
    expect(policy.isLocked(1, new Date(0), now)).toBe(true);
    expect(policy.isLocked(1, '1000', '2000')).toBe(true);
    const d = new Date(1000).toISOString();
    expect(typeof policy.isLocked(1, d, 2000)).toBe('boolean');
    expect(typeof policy.isLocked(1, {} as any, 2000)).toBe('boolean');
  });

  it('aliases work', () => {
    const policy = new LockoutPolicy(2, 10, 20);
    expect(policy.isLockedOut(2, 0, 5000)).toBe(true);
    expect(policy.locked(2, 0, 5000)).toBe(true);
    expect(policy.crossesThreshold(2, 0, 5000)).toBe(true);
    expect(policy.shouldLock(2)).toBe(true);
    expect(policy.shouldLock(1)).toBe(false);
    expect(policy.shouldLock(NaN)).toBe(false);
  });

  it('isWindowExpired works', () => {
    const policy = new LockoutPolicy(2, 10, 20);
    expect(policy.isWindowExpired(0, 20_000)).toBe(true);
    expect(policy.isWindowExpired(0, 5_000)).toBe(false);
    expect(typeof policy.isWindowExpired(0)).toBe('boolean');
  });

  it('isLocked returns false after window expiry even with lock', () => {
    const policy = new LockoutPolicy(3, 1, 100);
    expect(policy.isLocked(3, 0, 2000)).toBe(false);
  });

  it('isLocked returns false when lock duration expired but window not', () => {
    const policy = new LockoutPolicy(3, 100, 10);
    expect(policy.isLocked(3, 0, 50_000)).toBe(false);
  });

  it('temporary lock expires via vi.fn clock-driven now', () => {
    const clock = vi.fn<() => number>();
    clock.mockReturnValue(1_000);
    const policy = new LockoutPolicy({
      maxFailedAttempts: 2,
      windowSeconds: 60,
      temporaryLockSeconds: 10,
      permanentAfterCycles: 3,
    });
    const locked = policy.registerFailure(
      { failedAttempts: 1, firstFailedAt: 500, temporaryLockCount: 0 },
      clock(),
    );
    expect(locked.status).toBe('temporary');
    expect(locked.lockedUntil).toBe(11_000);

    clock.mockReturnValue(10_999);
    expect(
      policy.evaluate({ ...locked, firstFailedAt: 500 }, clock()).locked,
    ).toBe(true);
    clock.mockReturnValue(11_001);
    expect(
      policy.evaluate({ ...locked, firstFailedAt: 500 }, clock()).locked,
    ).toBe(false);
  });

  it('registerFailure returns the active lock decision when already locked', () => {
    const policy = new LockoutPolicy({
      maxFailedAttempts: 2,
      windowSeconds: 60,
      temporaryLockSeconds: 10,
      permanentAfterCycles: 3,
    });
    const decision = policy.registerFailure(
      {
        failedAttempts: 2,
        firstFailedAt: 1_000,
        lockoutLevel: 'temporary',
        lockedUntil: 5_000,
        temporaryLockCount: 1,
      },
      2_000,
    );
    expect(decision.locked).toBe(true);
    expect(decision.reason).toBe('temporary-active');
  });

  it('escalates to permanent after configured cycles and never auto-unlocks', () => {
    const clock = vi.fn<() => number>();
    const policy = new LockoutPolicy({
      maxFailedAttempts: 2,
      windowSeconds: 60,
      temporaryLockSeconds: 10,
      permanentAfterCycles: 2,
    });

    clock.mockReturnValue(1_000);
    const first = policy.registerFailure(
      { failedAttempts: 1, firstFailedAt: 900, temporaryLockCount: 0 },
      clock(),
    );
    expect(first.status).toBe('temporary');
    expect(first.temporaryLockCount).toBe(1);

    clock.mockReturnValue(12_000); // temporary lock expired
    const second = policy.registerFailure(
      {
        failedAttempts: 1,
        firstFailedAt: 11_900,
        temporaryLockCount: first.temporaryLockCount,
        lockoutLevel: null,
      },
      clock(),
    );
    expect(second.status).toBe('permanent');
    expect(second.locked).toBe(true);
    expect(second.lockedUntil).toBeNull();

    clock.mockReturnValue(999_999_999);
    const stillLocked = policy.evaluate(
      {
        failedAttempts: second.failedAttempts,
        temporaryLockCount: second.temporaryLockCount,
        lockoutLevel: 'permanent',
      },
      clock(),
    );
    expect(stillLocked.status).toBe('permanent');
    expect(stillLocked.locked).toBe(true);
  });
});
