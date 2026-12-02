/**
 * @file Typed dual-dimension rate-limit configuration slice.
 *
 * `registerAs('rateLimit', ...)`. The `ip` dimension mirrors the existing
 * per-IP `@nestjs/throttler` config from P03-11 (unchanged); the `account`
 * dimension adds new Joi-validated keys.
 */

import { registerAs } from '@nestjs/config';

/** A single rate-limit window + max. */
export interface RateLimitWindow {
  /** Window length in seconds. */
  windowSeconds: number;
  /** Maximum number of requests per window. */
  limit: number;
}

/** Typed shape of the rate-limit configuration slice. */
export interface RateLimitConfig {
  /** Per-IP dimension (mirrors @nestjs/throttler P03-11). */
  ip: RateLimitWindow;
  /** Per-account dimension (new keys). */
  account: RateLimitWindow;
}

function readPositive(envValue: unknown, fallback: number): number {
  const parsed = Number(envValue);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Typed rate-limit configuration slice.
 *
 * @returns The rate-limit values derived from the environment.
 */
export const rateLimitConfig = registerAs<RateLimitConfig>('rateLimit', () => {
  const env = process.env;
  // IP dimension: reuse existing P03-11 throttler keys (unchanged).
  const ipWindowMs = readPositive(env.THROTTLE_TTL_MS, 60_000);
  const ipLimit = readPositive(env.THROTTLE_LIMIT, 10);
  // Account dimension: new keys.
  const accountWindowSeconds = readPositive(
    env.RATE_LIMIT_ACCOUNT_WINDOW_SECONDS,
    60,
  );
  const accountLimit = readPositive(env.RATE_LIMIT_ACCOUNT_LIMIT, 10);
  return {
    ip: { windowSeconds: ipWindowMs / 1000, limit: ipLimit },
    account: { windowSeconds: accountWindowSeconds, limit: accountLimit },
  };
});

/** DI token under which the rate-limit config slice is registered. */
export const RATE_LIMIT_CONFIG = rateLimitConfig.KEY;
