/**
 * @file Tests for the rate-limit config slice + Joi validation.
 */

import { describe, expect, it } from 'vitest';
import { rateLimitConfig, type RateLimitConfig } from './rate-limit.config.js';
import { validateEnv } from './validation/env.validation.js';

const baseEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://localhost:5432/db',
};

function withEnv(overrides: Record<string, string>, fn: () => void): void {
  const saved = { ...process.env };
  Object.assign(process.env, overrides);
  try {
    fn();
  } finally {
    process.env = saved as NodeJS.ProcessEnv;
  }
}

describe('rateLimitConfig', () => {
  it('returns both ip and account dimensions', () => {
    withEnv({}, () => {
      const cfg = rateLimitConfig() as RateLimitConfig;
      expect(cfg.ip).toEqual({ windowSeconds: 60, limit: 10 });
      expect(cfg.account).toEqual({ windowSeconds: 60, limit: 10 });
    });
  });

  it('reads account keys + unchanged P03-11 ip keys', () => {
    withEnv(
      {
        THROTTLE_TTL_MS: '30000',
        THROTTLE_LIMIT: '100',
        RATE_LIMIT_ACCOUNT_WINDOW_SECONDS: '120',
        RATE_LIMIT_ACCOUNT_LIMIT: '7',
      },
      () => {
        const cfg = rateLimitConfig() as RateLimitConfig;
        expect(cfg.ip).toEqual({ windowSeconds: 30, limit: 100 });
        expect(cfg.account).toEqual({ windowSeconds: 120, limit: 7 });
      },
    );
  });

  it('Joi accepts positive integer account limits', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        RATE_LIMIT_ACCOUNT_WINDOW_SECONDS: '60',
        RATE_LIMIT_ACCOUNT_LIMIT: '5',
      }),
    ).not.toThrow();
  });

  it('Joi rejects non-positive values', () => {
    expect(() =>
      validateEnv({ ...baseEnv, RATE_LIMIT_ACCOUNT_LIMIT: '0' }),
    ).toThrow();
    expect(() =>
      validateEnv({ ...baseEnv, RATE_LIMIT_ACCOUNT_LIMIT: '-1' }),
    ).toThrow();
    expect(() =>
      validateEnv({ ...baseEnv, RATE_LIMIT_ACCOUNT_WINDOW_SECONDS: '0' }),
    ).toThrow();
    expect(() =>
      validateEnv({ ...baseEnv, RATE_LIMIT_ACCOUNT_WINDOW_SECONDS: 'abc' }),
    ).toThrow();
  });
});
