/**
 * @file Typed dual-dimension rate-limit configuration slice.
 *
 * `registerAs('rateLimit', ...)`. The `ip` dimension mirrors the existing
 * per-IP `@nestjs/throttler` config from P03-11 (unchanged); the `account`
 * dimension adds new Joi-validated keys.
 */

import { registerAs } from '@nestjs/config';
import { readBoolean, readPositiveNumber } from './env-readers.js';

/** A single rate-limit window + max. */
export interface RateLimitWindow {
  /** Window length in seconds. */
  windowSeconds: number;
  /** Maximum number of requests per window. */
  limit: number;
}

/** Sliding-window HTTP rate-limit settings. */
export interface SlidingWindowRateLimit {
  /** Window length in milliseconds. */
  windowMs: number;
  /** Maximum requests allowed per window. */
  max: number;
  /** Storage key prefix. */
  keyPrefix: string;
  /** Whether the sliding-window guard is active. */
  enabled: boolean;
}

/** Typed shape of the rate-limit configuration slice. */
export interface RateLimitConfig {
  /** Per-IP dimension (mirrors @nestjs/throttler P03-11). */
  ip: RateLimitWindow;
  /** Per-account dimension (new keys). */
  account: RateLimitWindow;
  /** Global sliding-window guard settings. */
  slidingWindow: SlidingWindowRateLimit;
}

/**
 * Typed rate-limit configuration slice.
 *
 * @returns The rate-limit values derived from the environment.
 */
export const rateLimitConfig = registerAs<RateLimitConfig>('rateLimit', () => {
  const env = process.env;
  // IP dimension: reuse existing P03-11 throttler keys (unchanged).
  const ipWindowMs = readPositiveNumber(env.THROTTLE_TTL_MS, 60_000);
  const ipLimit = readPositiveNumber(env.THROTTLE_LIMIT, 10);
  // Account dimension: new keys.
  const accountWindowSeconds = readPositiveNumber(
    env.RATE_LIMIT_ACCOUNT_WINDOW_SECONDS,
    60,
  );
  const accountLimit = readPositiveNumber(env.RATE_LIMIT_ACCOUNT_LIMIT, 10);
  const slidingWindowMs = readPositiveNumber(
    env.RATE_LIMIT_SLIDING_WINDOW_MS,
    ipWindowMs,
  );
  const slidingWindowMax = readPositiveNumber(
    env.RATE_LIMIT_SLIDING_MAX,
    ipLimit,
  );
  const slidingWindowKeyPrefix =
    typeof env.RATE_LIMIT_SLIDING_KEY_PREFIX === 'string' &&
    env.RATE_LIMIT_SLIDING_KEY_PREFIX.trim().length > 0
      ? env.RATE_LIMIT_SLIDING_KEY_PREFIX.trim()
      : 'nestjs-ddd:sliding-window';
  return {
    ip: { windowSeconds: ipWindowMs / 1000, limit: ipLimit },
    account: { windowSeconds: accountWindowSeconds, limit: accountLimit },
    slidingWindow: {
      windowMs: slidingWindowMs,
      max: slidingWindowMax,
      keyPrefix: slidingWindowKeyPrefix,
      enabled: readBoolean(env.RATE_LIMIT_SLIDING_ENABLED, true),
    },
  };
});

/** DI token under which the rate-limit config slice is registered. */
export const RATE_LIMIT_CONFIG = rateLimitConfig.KEY;
