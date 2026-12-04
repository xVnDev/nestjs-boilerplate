import { describe, expect, it } from 'vitest';
import { lockoutConfig, lockoutConfigSchema } from './lockout.config.js';

describe('lockoutConfig', () => {
  it('returns defaults', () => {
    delete process.env.LOCKOUT_MAX_FAILED_ATTEMPTS;
    delete process.env.LOCKOUT_WINDOW_SECONDS;
    delete process.env.LOCKOUT_LOCK_SECONDS;
    delete process.env.LOCKOUT_TEMPORARY_LOCK_SECONDS;
    delete process.env.LOCKOUT_PERMANENT_AFTER_CYCLES;
    delete process.env.SECURITY_LOCKOUT_MAX_FAILED_ATTEMPTS;
    delete process.env.SECURITY_LOCKOUT_WINDOW_SECONDS;
    delete process.env.SECURITY_LOCKOUT_LOCK_SECONDS;
    const cfg = lockoutConfig() as any;
    expect(cfg.maxFailedAttempts).toBe(5);
    expect(cfg.windowSeconds).toBe(900);
    expect(cfg.temporaryLockSeconds).toBe(1800);
    expect(cfg.permanentAfterCycles).toBe(3);
  });

  it('reads env overrides', () => {
    const saved = { ...process.env };
    try {
      process.env.LOCKOUT_MAX_FAILED_ATTEMPTS = '7';
      process.env.LOCKOUT_WINDOW_SECONDS = '60';
      process.env.LOCKOUT_LOCK_SECONDS = '120';
      process.env.LOCKOUT_PERMANENT_AFTER_CYCLES = '4';
      const cfg = lockoutConfig() as any;
      expect(cfg).toEqual({
        maxFailedAttempts: 7,
        windowSeconds: 60,
        temporaryLockSeconds: 120,
        permanentAfterCycles: 4,
      });
    } finally {
      process.env = saved as NodeJS.ProcessEnv;
    }
  });

  it('schema rejects invalid thresholds', () => {
    const { error } = lockoutConfigSchema.validate({
      maxFailedAttempts: 0,
      windowSeconds: 1,
      temporaryLockSeconds: 1,
      permanentAfterCycles: 1,
    });
    expect(error).toBeTruthy();
  });

  it('throws when schema validation fails after env reads', () => {
    const saved = { ...process.env };
    try {
      process.env.LOCKOUT_MAX_FAILED_ATTEMPTS = '1.5';
      expect(() => lockoutConfig()).toThrow(/Lockout config validation error/);
    } finally {
      process.env = saved as NodeJS.ProcessEnv;
    }
  });
});
