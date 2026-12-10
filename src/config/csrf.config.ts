import type { CsrfProtectionOptions } from '@nestjs/common';
import { registerAs } from '@nestjs/config';
import { z } from 'zod';

export interface CsrfConfig extends CsrfProtectionOptions {
  /** Enables the protection only when `true`. */
  enabled: boolean;
}

/** Splits a comma-separated list, trimming entries and dropping empty ones. */
const list = (value: string): string[] =>
  value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

/**
 * A browser origin in its serialized form, `scheme://host[:port]`, as it
 * appears in the `Origin` header. A path, credentials, the default port or a
 * wildcard make the entry impossible to match, so they are rejected at
 * startup.
 */
const serializedOrigin = z
  .url()
  .refine((value) => new URL(value).origin === value, {
    message: 'must be a serialized origin such as https://app.example.com',
  });

/**
 * Defaults for cross-site request forgery protection.
 *
 * The protection rejects state-changing requests (`POST`, `PUT`, `PATCH`,
 * `DELETE`, ...) that a browser reports as cross-origin, based on the
 * `Sec-Fetch-Site` header with an `Origin`/`Host` fallback. `GET`, `HEAD` and
 * `OPTIONS` requests always pass, and clients that send neither header - such
 * as curl, servers and tests - are allowed.
 *
 * @see https://docs.nestjs.com/security/csrf
 */
export const csrfConfig = registerAs<CsrfConfig>('csrf', () => {
  // Browser origins allowed to send state-changing requests, e.g. a separate
  // admin front end. CORS origins are not trusted implicitly.
  const trustedOrigins = list(process.env.CSRF_TRUSTED_ORIGINS ?? '').map(
    (origin) => serializedOrigin.parse(origin),
  );
  // Routes that skip the protection, such as webhooks called by third-party
  // servers. They are matched exactly, without the global API prefix.
  const exclude = list(process.env.CSRF_EXCLUDE ?? '');

  return {
    enabled: z.stringbool().default(true).parse(process.env.CSRF_ENABLED),
    ...(trustedOrigins.length > 0 && { trustedOrigins }),
    ...(exclude.length > 0 && { exclude }),
  };
});
