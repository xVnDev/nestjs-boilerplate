/**
 * @file Unit tests for auth config.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { authConfig, SECRET_ROTATION_GRACE_DEFAULT } from './auth.config.js';

describe('authConfig', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns typed RS256 values', () => {
    const cfg = (authConfig as any)();
    expect(cfg.algorithm).toBe('RS256');
    expect(cfg.issuer).toBeTruthy();
    expect(cfg.audience).toBeTruthy();
    expect(cfg.accessTtl).toBeTruthy();
    expect(cfg.refreshTtl).toBeTruthy();
    expect(cfg.privateKeyPath).toBeTruthy();
    expect(cfg.publicKeyPath).toBeTruthy();
  });

  it('uses production defaults and fallback params', () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousMemory = process.env.ARGON2_MEMORY_COST;
    const previousTime = process.env.ARGON2_TIME_COST;
    const previousParallelism = process.env.ARGON2_PARALLELISM;
    process.env.NODE_ENV = 'production';
    process.env.ARGON2_MEMORY_COST = '0';
    process.env.ARGON2_TIME_COST = '0';
    process.env.ARGON2_PARALLELISM = '0';

    const cfg = (authConfig as any)();
    expect(cfg.adapter).toBe('argon2');
    expect(cfg.argon2.memoryCost).toBe(65536);

    process.env.NODE_ENV = previousNodeEnv;
    process.env.ARGON2_MEMORY_COST = previousMemory;
    process.env.ARGON2_TIME_COST = previousTime;
    process.env.ARGON2_PARALLELISM = previousParallelism;
  });

  it('defaults the signing-secret grace window when unset or invalid', () => {
    vi.stubEnv('SECRET_ROTATION_GRACE_MS', '');

    expect((authConfig as any)().secretRotationGraceMs).toBe(
      SECRET_ROTATION_GRACE_DEFAULT,
    );
  });

  it('uses the configured signing-secret grace window', () => {
    vi.stubEnv('SECRET_ROTATION_GRACE_MS', '60000');

    expect((authConfig as any)().secretRotationGraceMs).toBe(60_000);
  });

  it('reads JWT identity overrides', () => {
    vi.stubEnv('JWT_ISSUER', 'https://auth.example.com');
    vi.stubEnv('JWT_AUDIENCE', 'https://api.example.com');
    vi.stubEnv('JWT_KID', 'v1-0123456789abcdef');

    const cfg = (authConfig as any)();
    expect(cfg.issuer).toBe('https://auth.example.com');
    expect(cfg.audience).toBe('https://api.example.com');
    expect(cfg.kid).toBe('v1-0123456789abcdef');
  });
});
