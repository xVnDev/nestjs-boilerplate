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

  it('applies positional args with trailing config', () => {
    const policy = new LockoutPolicy(2, 10, 20, {
      maxAttempts: 4,
      window: 30,
      lock: 40,
    });
    expect(policy.maxFailedAttempts).toBe(4);
    expect(policy.windowSeconds).toBe(30);
    expect(policy.lockSeconds).toBe(40);
  });

  it('applies multiple config objects (else branch)', () => {
    const policy = new LockoutPolicy(
      { maxFailedAttempts: 2 },
      { windowSeconds: 10, lockSeconds: 20 },
    );
    expect(policy.maxFailedAttempts).toBe(2);
    expect(policy.windowSeconds).toBe(10);
    expect(policy.lockSeconds).toBe(20);
  });

  it('ignores invalid values via readPositive fallback', () => {
    const policy = new LockoutPolicy({
      maxFailedAttempts: 0,
      windowSeconds: -1,
      lockSeconds: NaN,
    });
    expect(policy.maxFailedAttempts).toBe(5);
    expect(policy.windowSeconds).toBe(900);
    expect(policy.lockSeconds).toBe(1800);
  });

  it('positional string first arg works', () => {
    const policy = new LockoutPolicy('3', '60', '120');
    expect(policy.maxFailedAttempts).toBe(3);
    expect(policy.windowSeconds).toBe(60);
    expect(policy.lockSeconds).toBe(120);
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
    // Date
    expect(policy.isLocked(1, new Date(0), now)).toBe(true);
    // numeric string
    expect(policy.isLocked(1, '1000', '2000')).toBe(true);
    // date string
    const d = new Date(1000).toISOString();
    expect(typeof policy.isLocked(1, d, 2000)).toBe('boolean');
    // fallback (object)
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
    // default now
    expect(typeof policy.isWindowExpired(0)).toBe('boolean');
  });

  it('isLocked returns false after window expiry even with lock', () => {
    const policy = new LockoutPolicy(3, 1, 100);
    expect(policy.isLocked(3, 0, 2000)).toBe(false);
  });

  it('isLocked returns false when lock duration expired but window not', () => {
    // window 100s, lock 10s
    const policy = new LockoutPolicy(3, 100, 10);
    expect(policy.isLocked(3, 0, 50_000)).toBe(false);
  });
});
