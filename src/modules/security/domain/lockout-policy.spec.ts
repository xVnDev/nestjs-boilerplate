import { describe, expect, it } from 'vitest';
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
    const policy = new LockoutPolicy({ maxFailedAttempts: 2, windowSeconds: 10, lockSeconds: 20 });
    expect(policy.maxFailedAttempts).toBe(2);
    expect(policy.isLocked(2, 0, 5000)).toBe(true);
  });
});
