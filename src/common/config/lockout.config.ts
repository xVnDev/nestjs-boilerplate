/**
 * @file Typed lockout configuration slice with Joi validation.
 *
 * Extends the P08-03 lockout settings with TEMPORARY/PERMANENT level
 * thresholds. Framework-free config shape; Joi validates env-derived values.
 */

import { registerAs } from '@nestjs/config';
import * as Joi from 'joi';

/** Lockout severity level. */
export type LockoutLevel = 'temporary' | 'permanent';

/** Typed shape of the lockout configuration slice. */
export interface LockoutConfig {
  /** Failed attempts before a lockout is applied. */
  maxFailedAttempts: number;
  /** Window in seconds during which failed attempts are counted. */
  windowSeconds: number;
  /** Duration in seconds for a TEMPORARY lockout. */
  temporaryLockSeconds: number;
  /** Number of temporary lockout cycles before escalation to PERMANENT. */
  permanentAfterCycles: number;
}

function readPositive(envValue: unknown, fallback: number): number {
  const parsed = Number(envValue);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const lockoutConfigSchema = Joi.object<LockoutConfig>({
  maxFailedAttempts: Joi.number().integer().min(1).required(),
  windowSeconds: Joi.number().integer().min(1).required(),
  temporaryLockSeconds: Joi.number().integer().min(1).required(),
  permanentAfterCycles: Joi.number().integer().min(1).required(),
});

/**
 * Typed lockout configuration slice.
 *
 * @returns Lockout config derived from environment.
 */
export const lockoutConfig = registerAs<LockoutConfig>('lockout', () => {
  const env = process.env;
  const maxFailedAttempts = readPositive(
    env.LOCKOUT_MAX_FAILED_ATTEMPTS ?? env.SECURITY_LOCKOUT_MAX_FAILED_ATTEMPTS,
    5,
  );
  const windowSeconds = readPositive(
    env.LOCKOUT_WINDOW_SECONDS ?? env.SECURITY_LOCKOUT_WINDOW_SECONDS,
    900,
  );
  const temporaryLockSeconds = readPositive(
    env.LOCKOUT_LOCK_SECONDS ??
      env.LOCKOUT_TEMPORARY_LOCK_SECONDS ??
      env.SECURITY_LOCKOUT_LOCK_SECONDS,
    1800,
  );
  const permanentAfterCycles = readPositive(
    env.LOCKOUT_PERMANENT_AFTER_CYCLES,
    3,
  );

  const config: LockoutConfig = {
    maxFailedAttempts,
    windowSeconds,
    temporaryLockSeconds,
    permanentAfterCycles,
  };

  const { error, value } = lockoutConfigSchema.validate(config, {
    abortEarly: false,
    allowUnknown: false,
  });
  if (error) {
    throw new Error(`Lockout config validation error: ${error.message}`);
  }
  return value as LockoutConfig;
});

/** DI token under which the lockout config slice is registered. */
export const LOCKOUT_CONFIG = lockoutConfig.KEY;
