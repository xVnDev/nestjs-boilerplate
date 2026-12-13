import { registerAs } from '@nestjs/config';
import { z } from 'zod';

/** A duration such as `500ms`, `15m` or `1h`. */
const durationPattern = /^\d+(?:ms|s|m|h|d|w)$/;

const DURATION_UNIT_MS = {
  ms: 1,
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
} as const;

/** Milliseconds for a value the pattern above accepted. */
export const durationToMs = (value: string): number => {
  const match = /^(\d+)(ms|s|m|h|d|w)$/.exec(value);

  if (!match) {
    throw new Error(`Unsupported duration: ${value}`);
  }

  return (
    Number(match[1]) *
    DURATION_UNIT_MS[match[2] as keyof typeof DURATION_UNIT_MS]
  );
};

/**
 * Environment rules for the sign-in attempt counter.
 *
 * Kept beside `passwordPolicyEnvSchema` and spread into
 * `envValidationSchema`, so a bad value stops the boot rather than the first
 * sign-in.
 */
export const loginAttemptsEnvSchema = {
  // How many failures in one window are tolerated before a key is blocked.
  AUTH_LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  // The sliding window a failure counts in.
  AUTH_LOGIN_WINDOW: z.string().regex(durationPattern).default('15m'),
  // How long a key stays blocked once it goes over the limit.
  AUTH_LOGIN_LOCKOUT_TTL: z.string().regex(durationPattern).default('15m'),
  // The first wait after a failure; every further failure doubles it.
  AUTH_LOGIN_BACKOFF_BASE_MS: z.coerce
    .number()
    .int()
    .nonnegative()
    .default(500),
};

/** The shape `loginAttemptsConfig` exposes under `loginAttempts`. */
export type LoginAttemptsConfig = {
  maxAttempts: number;
  windowMs: number;
  lockoutMs: number;
  backoffBaseMs: number;
};

/**
 * Brute-force limits for sign-in.
 *
 * Five failures in fifteen minutes block one account and address for fifteen
 * minutes, and each failure asks the client to wait a little longer, starting
 * at half a second. The values only bound one key; the wider per-IP detection
 * arrives in step 1.12.
 */
export const loginAttemptsConfig = registerAs<LoginAttemptsConfig>(
  'loginAttempts',
  () => {
    const env = z.object(loginAttemptsEnvSchema).parse({
      AUTH_LOGIN_MAX_ATTEMPTS: process.env.AUTH_LOGIN_MAX_ATTEMPTS,
      AUTH_LOGIN_WINDOW: process.env.AUTH_LOGIN_WINDOW,
      AUTH_LOGIN_LOCKOUT_TTL: process.env.AUTH_LOGIN_LOCKOUT_TTL,
      AUTH_LOGIN_BACKOFF_BASE_MS: process.env.AUTH_LOGIN_BACKOFF_BASE_MS,
    });

    return {
      maxAttempts: env.AUTH_LOGIN_MAX_ATTEMPTS,
      windowMs: durationToMs(env.AUTH_LOGIN_WINDOW),
      lockoutMs: durationToMs(env.AUTH_LOGIN_LOCKOUT_TTL),
      backoffBaseMs: env.AUTH_LOGIN_BACKOFF_BASE_MS,
    };
  },
);
