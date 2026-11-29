/**
 * @file Unit tests for the security config slice.
 */

import { describe, expect, it } from 'vitest';
import { securityConfig, SECURITY_DUMMY_HASH_DEFAULT } from './security.config.js';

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
});