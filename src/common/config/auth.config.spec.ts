/**
 * @file Unit tests for auth config.
 */

import { describe, expect, it } from 'vitest';
import { authConfig } from './auth.config.js';

describe('authConfig', () => {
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
});
