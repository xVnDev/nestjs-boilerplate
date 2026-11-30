/**
 * @file Unit tests for the security config slice.
 */

import { describe, expect, it } from 'vitest';
import {
  securityConfig,
  SECURITY_CONFIG,
  SECURITY_DUMMY_HASH_DEFAULT,
} from './security.config.js';

describe('securityConfig', () => {
  it('returns the documented dummy hash by default', () => {
    delete process.env.SECURITY_DUMMY_HASH;
    const cfg = securityConfig() as any;
    expect(cfg.dummyHash).toBe(SECURITY_DUMMY_HASH_DEFAULT);
    expect(cfg.dummyHash).toContain('$argon2id$');
  });

  it('uses env override when provided', () => {
    process.env.SECURITY_DUMMY_HASH = 'override-hash';
    const cfg = securityConfig() as any;
    expect(cfg.dummyHash).toBe('override-hash');
    delete process.env.SECURITY_DUMMY_HASH;
  });

  it('returns timing tolerance values', () => {
    const cfg = securityConfig() as any;
    expect(cfg.timingToleranceMs).toBeGreaterThan(0);
    expect(cfg.timingSampleSize).toBeGreaterThan(0);
  });

  it('committed hash is a test vector, not a real secret', () => {
    expect(SECURITY_DUMMY_HASH_DEFAULT).not.toMatch(/password|secret/i);
  });

  it('returns typed lockout values', () => {
    process.env.LOCKOUT_MAX_FAILED_ATTEMPTS = '3';
    process.env.LOCKOUT_WINDOW_SECONDS = '10';
    process.env.LOCKOUT_LOCK_SECONDS = '20';
    const result = securityConfig() as any;
    expect(result.lockout.maxFailedAttempts).toBe(3);
    expect(result.lockout.windowSeconds).toBe(10);
    expect(result.lockout.lockSeconds).toBe(20);
  });

  it('falls back to defaults', () => {
    delete process.env.LOCKOUT_MAX_FAILED_ATTEMPTS;
    delete process.env.LOCKOUT_WINDOW_SECONDS;
    delete process.env.LOCKOUT_LOCK_SECONDS;
    delete process.env.SECURITY_LOCKOUT_MAX_FAILED_ATTEMPTS;
    delete process.env.SECURITY_LOCKOUT_WINDOW_SECONDS;
    delete process.env.SECURITY_LOCKOUT_LOCK_SECONDS;
    const result = securityConfig() as any;
    expect(result.lockout.maxFailedAttempts).toBe(5);
    expect(result.lockout.windowSeconds).toBe(900);
    expect(result.lockout.lockSeconds).toBe(1800);
  });

  it('token defined', () => {
    expect(SECURITY_CONFIG).toBeDefined();
  });
});
