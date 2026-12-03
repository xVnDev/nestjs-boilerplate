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
  it('returns ip, account and sliding-window dimensions', () => {
    withEnv({}, () => {
      const cfg = rateLimitConfig() as RateLimitConfig;
      expect(cfg.ip).toEqual({ windowSeconds: 60, limit: 10 });
      expect(cfg.account).toEqual({ windowSeconds: 60, limit: 10 });
      expect(cfg.slidingWindow).toEqual({
        windowMs: 60_000,
        max: 10,
        keyPrefix: 'nestjs-ddd:sliding-window',
        enabled: true,
      });
    });
  });

  it('reads account keys + unchanged P03-11 ip keys', () => {
    withEnv(
      {
        THROTTLE_TTL_MS: '30000',
        THROTTLE_LIMIT: '100',
        RATE_LIMIT_ACCOUNT_WINDOW_SECONDS: '120',
        RATE_LIMIT_ACCOUNT_LIMIT: '7',
        RATE_LIMIT_SLIDING_WINDOW_MS: '15000',
        RATE_LIMIT_SLIDING_MAX: '3',
        RATE_LIMIT_SLIDING_KEY_PREFIX: 'custom:sw',
        RATE_LIMIT_SLIDING_ENABLED: 'false',
      },
      () => {
        const cfg = rateLimitConfig() as RateLimitConfig;
        expect(cfg.ip).toEqual({ windowSeconds: 30, limit: 100 });
        expect(cfg.account).toEqual({ windowSeconds: 120, limit: 7 });
        expect(cfg.slidingWindow).toEqual({
          windowMs: 15_000,
          max: 3,
          keyPrefix: 'custom:sw',
          enabled: false,
        });
      },
    );
  });

  it('falls back to the default when the sliding-window flag is malformed', () => {
    withEnv({ RATE_LIMIT_SLIDING_ENABLED: 'sometimes' }, () => {
      const cfg = rateLimitConfig() as RateLimitConfig;
      expect(cfg.slidingWindow.enabled).toBe(true);
    });
  });

  it('reads truthy boolean flags', () => {
    withEnv({ RATE_LIMIT_SLIDING_ENABLED: '1' }, () => {
      const cfg = rateLimitConfig() as RateLimitConfig;
      expect(cfg.slidingWindow.enabled).toBe(true);
    });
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

  it('Joi rejects non-positive sliding-window values', () => {
    expect(() =>
      validateEnv({ ...baseEnv, RATE_LIMIT_SLIDING_WINDOW_MS: '0' }),
    ).toThrow();
    expect(() =>
      validateEnv({ ...baseEnv, RATE_LIMIT_SLIDING_MAX: '-1' }),
    ).toThrow();
  });
});
