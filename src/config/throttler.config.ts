import { registerAs } from '@nestjs/config';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import { z } from 'zod';

export type ThrottlerConfig = ThrottlerModuleOptions;

/**
 * Defaults for rate limiting.
 *
 * One named window applies to every route: a client - identified by its IP
 * address unless a custom tracker says otherwise - may send `THROTTLE_LIMIT`
 * requests per `THROTTLE_TTL_MS` window, and stays blocked for
 * `THROTTLE_BLOCK_DURATION_MS` once it goes over. Override the limits on a
 * controller or handler with `@Throttle()`, and skip one with
 * `@SkipThrottle()`.
 *
 * @see https://docs.nestjs.com/security/rate-limiting
 */
export const throttlerConfig = registerAs<ThrottlerConfig>('throttler', () => ({
  throttlers: [
    {
      name: 'default',
      // Length of the window, in milliseconds.
      ttl: z.coerce
        .number()
        .int()
        .positive()
        .default(60_000)
        .parse(process.env.THROTTLE_TTL_MS),
      // Requests allowed per window and client.
      limit: z.coerce
        .number()
        .int()
        .positive()
        .default(100)
        .parse(process.env.THROTTLE_LIMIT),
      // How long a client stays blocked after exceeding the limit, in
      // milliseconds; zero blocks only until the window ends.
      blockDuration: z.coerce
        .number()
        .int()
        .min(0)
        .default(60_000)
        .parse(process.env.THROTTLE_BLOCK_DURATION_MS),
    },
  ],
}));
