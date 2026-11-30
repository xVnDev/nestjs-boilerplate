/**
 * @file Typed security configuration slice registered via registerAs.
 */

import { registerAs } from '@nestjs/config';
import type { Env } from './env.interface.js';

/** Well-known Argon2id dummy hash used for timing defence (public test vector). */
export const SECURITY_DUMMY_HASH_DEFAULT =
  '$argon2id$v=19$m=65536,t=3,p=4$18d+6G/MKcCsTCgUue0CuA$QwbXOqm/JZf5QtGjBIcM7vHAhyG8FryoqNXuno79ul4';

/** Typed shape of the lockout configuration slice. */
export interface LockoutConfig {
  /** Number of failed attempts before an account is locked. */
  maxFailedAttempts: number;
  /** Window in seconds during which failed attempts are counted. */
  windowSeconds: number;
  /** Duration in seconds an account stays locked. */
  lockSeconds: number;
}

/** Typed shape of the security configuration slice. */
export interface SecurityConfig {
  /** Dummy Argon2id hash used when the account is unknown. */
  dummyHash: string;
  /** Timing tolerance in milliseconds for known vs unknown verification. */
  timingToleranceMs: number;
  /** Alias for timingToleranceMs. */
  timingTolerance: number;
  /** Number of samples used by the timing measurement spec. */
  timingSampleSize: number;
  /** Alias for timingSampleSize. */
  timingSamples: number;
  /** Base URL for the k-anonymity breach API. */
  breachApiBaseUrl: string;
  /** Optional token for the breach API. */
  breachApiToken: string;
  
  /** Account lockout settings. */
  lockout: LockoutConfig;
}

function readNumber(envValue: unknown, fallback: number): number {
  const parsed = Number(envValue);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Typed security configuration slice.
 *
 * @returns The security config values derived from the environment.
 */
export const securityConfig = registerAs<SecurityConfig>('security', () => {
  const env = process.env as unknown as Env & Record<string, unknown>;
  const parsedTolerance = Number(env.SECURITY_TIMING_TOLERANCE_MS);
  const parsedSamples = Number(env.SECURITY_TIMING_SAMPLES);
  
  const maxFailedAttempts = readNumber(
    env.LOCKOUT_MAX_FAILED_ATTEMPTS ?? env.SECURITY_LOCKOUT_MAX_FAILED_ATTEMPTS,
    5,
  );
  const windowSeconds = readNumber(
    env.LOCKOUT_WINDOW_SECONDS ?? env.SECURITY_LOCKOUT_WINDOW_SECONDS,
    900,
  );
  const lockSeconds = readNumber(
    env.LOCKOUT_LOCK_SECONDS ?? env.SECURITY_LOCKOUT_LOCK_SECONDS,
    1800,
  );
  return {
    dummyHash:
      (env.SECURITY_DUMMY_HASH && env.SECURITY_DUMMY_HASH.trim().length > 0
        ? env.SECURITY_DUMMY_HASH
        : SECURITY_DUMMY_HASH_DEFAULT),
    timingToleranceMs:
      Number.isFinite(parsedTolerance) && parsedTolerance > 0
        ? parsedTolerance
        : 100,
    timingTolerance:
      Number.isFinite(parsedTolerance) && parsedTolerance > 0
        ? parsedTolerance
        : 100,
    timingSampleSize:
      Number.isFinite(parsedSamples) && parsedSamples > 0 ? parsedSamples : 20,
    timingSamples:
      Number.isFinite(parsedSamples) && parsedSamples > 0 ? parsedSamples : 20,
    breachApiBaseUrl: env.BREACH_API_BASE_URL || 'https://api.pwnedpasswords.com/range',
    breachApiToken: env.BREACH_API_TOKEN || '',
    lockout: {
      maxFailedAttempts,
      windowSeconds,
      lockSeconds,
    },
  };
});

/** DI token under which the security config slice is registered. */
export const SECURITY_CONFIG = securityConfig.KEY;

export type SecurityConfigType = ReturnType<typeof securityConfig>;
