import { registerAs } from '@nestjs/config';
import { z } from 'zod';

/**
 * The lowest minimum length an override may set.
 *
 * A misconfigured `.env` must not make the app weaker than NIST SP 800-63B
 * expects, so `AUTH_PASSWORD_MIN_LENGTH` below this floor fails the parse at
 * startup instead of accepting one-character passwords.
 */
export const passwordMinLengthFloor = 8;

/**
 * Environment rules for the password policy and the breach check.
 *
 * Shared with `envValidationSchema`, so the app fails at boot on the same
 * values this config refuses instead of at the first sign-up.
 */
export const passwordPolicyEnvSchema = {
  AUTH_PASSWORD_MIN_LENGTH: z.coerce
    .number()
    .int()
    .min(passwordMinLengthFloor)
    .max(128)
    .default(12),
  AUTH_PASSWORD_MAX_LENGTH: z.coerce
    .number()
    .int()
    .min(passwordMinLengthFloor)
    .max(1024)
    .default(128),
  // Check new passwords against Have I Been Pwned, and whether a failed check
  // blocks the password (closed) or lets it through (open).
  AUTH_PASSWORD_BREACH_CHECK: z.stringbool().default(true),
  AUTH_PASSWORD_BREACH_FAIL_OPEN: z.stringbool().default(true),
  // How long a range of SHA-1 suffixes is cached, and how long a request to
  // the range API may take.
  AUTH_PASSWORD_BREACH_CACHE_TTL_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(86_400_000),
  AUTH_PASSWORD_BREACH_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(2_000),
};

/** The shape `passwordPolicyConfig` exposes under `passwordPolicy`. */
export type PasswordPolicyConfig = {
  /** Shortest accepted password, counted in Unicode code points. */
  minLength: number;
  /** Longest accepted password, before the hash cost grows with the input. */
  maxLength: number;
  breachCheck: {
    enabled: boolean;
    failOpen: boolean;
    cacheTtlMs: number;
    timeoutMs: number;
  };
};

const passwordPolicySchema = z
  .object(passwordPolicyEnvSchema)
  .refine(
    (env) => env.AUTH_PASSWORD_MAX_LENGTH >= env.AUTH_PASSWORD_MIN_LENGTH,
    {
      message:
        'AUTH_PASSWORD_MAX_LENGTH must be at least AUTH_PASSWORD_MIN_LENGTH',
      path: ['AUTH_PASSWORD_MAX_LENGTH'],
    },
  );

/**
 * Password strength rules and the Have I Been Pwned range lookup.
 *
 * The defaults are the ones the roadmap asks for: 12 characters minimum, 128
 * maximum, and a breach check that stores nothing about the password and fails
 * open, so an outage at the range API does not stop sign-ups.
 */
export const passwordPolicyConfig = registerAs<PasswordPolicyConfig>(
  'passwordPolicy',
  () => {
    const env = passwordPolicySchema.parse({
      AUTH_PASSWORD_MIN_LENGTH: process.env.AUTH_PASSWORD_MIN_LENGTH,
      AUTH_PASSWORD_MAX_LENGTH: process.env.AUTH_PASSWORD_MAX_LENGTH,
      AUTH_PASSWORD_BREACH_CHECK: process.env.AUTH_PASSWORD_BREACH_CHECK,
      AUTH_PASSWORD_BREACH_FAIL_OPEN:
        process.env.AUTH_PASSWORD_BREACH_FAIL_OPEN,
      AUTH_PASSWORD_BREACH_CACHE_TTL_MS:
        process.env.AUTH_PASSWORD_BREACH_CACHE_TTL_MS,
      AUTH_PASSWORD_BREACH_TIMEOUT_MS:
        process.env.AUTH_PASSWORD_BREACH_TIMEOUT_MS,
    });

    return {
      minLength: env.AUTH_PASSWORD_MIN_LENGTH,
      maxLength: env.AUTH_PASSWORD_MAX_LENGTH,
      breachCheck: {
        enabled: env.AUTH_PASSWORD_BREACH_CHECK,
        failOpen: env.AUTH_PASSWORD_BREACH_FAIL_OPEN,
        cacheTtlMs: env.AUTH_PASSWORD_BREACH_CACHE_TTL_MS,
        timeoutMs: env.AUTH_PASSWORD_BREACH_TIMEOUT_MS,
      },
    };
  },
);
