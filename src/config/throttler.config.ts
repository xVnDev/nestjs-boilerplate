import { registerAs } from '@nestjs/config';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import { normalizeIp } from '@nestjs/throttler';
import { z } from 'zod';
import { accountEmail } from '../common/utils/account-email.util.js';

export type ThrottlerConfig = ThrottlerModuleOptions;

const positive = (value: string | undefined, fallback: number) =>
  z.coerce.number().int().positive().default(fallback).parse(value);

/**
 * Paths that must never be rate limited: probes and the public API reference.
 * Checked against the request path without the global prefix.
 */
const SKIP_THROTTLE_PREFIXES = ['/api/docs', '/docs'];

/** True when the request path is a throttling exception. */
const shouldSkipThrottlePath = (path: string | undefined): boolean => {
  if (!path) {
    return false;
  }

  return SKIP_THROTTLE_PREFIXES.some(
    (prefix) =>
      path === prefix ||
      path.startsWith(`${prefix}/`) ||
      path.startsWith(`${prefix}-json`),
  );
};

/**
 * Defaults for rate limiting.
 *
 * Two named windows:
 *
 * - `default` applies to every route: a client, identified by its IP address
 *   unless a custom tracker says otherwise, may send `THROTTLE_LIMIT`
 *   requests per `THROTTLE_TTL_MS` window, and stays blocked for
 *   `THROTTLE_BLOCK_DURATION_MS` once it goes over.
 * - `account` applies only to requests that carry an email address in the
 *   body, and counts `THROTTLE_ACCOUNT_LIMIT` attempts per address and IP
 *   per `THROTTLE_ACCOUNT_TTL_MS` window. Sign-in routes use it so guesses
 *   against one account are counted together, from every client.
 *
 * Override the limits on a controller or handler with `@Throttle()`, and skip
 * one with `@SkipThrottle()`.
 *
 * @see https://docs.nestjs.com/security/rate-limiting
 * @see https://docs.nestjs.com/security/authentication#rate-limit-the-authentication-routes
 */
export const throttlerConfig = registerAs<ThrottlerConfig>('throttler', () => {
  const accountTtl = positive(process.env.THROTTLE_ACCOUNT_TTL_MS, 900_000);

  return {
    throttlers: [
      {
        name: 'default',
        // Length of the window, in milliseconds.
        ttl: positive(process.env.THROTTLE_TTL_MS, 60_000),
        // Requests allowed per window and client.
        limit: positive(process.env.THROTTLE_LIMIT, 100),
        // How long a client stays blocked after exceeding the limit, in
        // milliseconds; zero blocks only until the window ends.
        blockDuration: z.coerce
          .number()
          .int()
          .min(0)
          .default(60_000)
          .parse(process.env.THROTTLE_BLOCK_DURATION_MS),
        // Probes and the API reference should not burn the client budget.
        skipIf: (context) =>
          shouldSkipThrottlePath(context.switchToHttp().getRequest().path),
      },
      {
        name: 'account',
        ttl: accountTtl,
        limit: positive(process.env.THROTTLE_ACCOUNT_LIMIT, 5),
        // Blocks only until the window ends.
        blockDuration: 0,
        // Routes without an email in the body have no account to count
        // against; the default window still applies to them.
        skipIf: (context) => !accountEmail(context.switchToHttp().getRequest()),
        // Browsers behind one NAT keep their own budget per account.
        getTracker: (request) => {
          const email = accountEmail(request);
          const ip = normalizeIp(
            typeof request.ip === 'string' ? request.ip : '',
          );

          return email ? `${email}|${ip}` : ip;
        },
      },
    ],
  };
});
