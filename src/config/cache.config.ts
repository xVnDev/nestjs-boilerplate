import type { CacheOptions } from '@nestjs/cache-manager';
import { registerAs } from '@nestjs/config';
import { z } from 'zod';

export type CacheConfig = CacheOptions;

/**
 * Defaults for the in-memory cache.
 *
 * `namespace` separates the keys this app writes from anything else sharing the
 * store, and `ttl` bounds how long an entry lives. A TTL of `0` keeps entries
 * until they are removed or the app restarts.
 *
 * @see https://docs.nestjs.com/data/caching
 */
export const cacheConfig = registerAs<CacheConfig>('cache', () => ({
  // Namespace every key the cache store receives.
  namespace: process.env.CACHE_NAMESPACE || 'cache',
  // Default time to live, in milliseconds.
  ttl: z.coerce
    .number()
    .int()
    .min(0)
    .default(60_000)
    .parse(process.env.CACHE_TTL_MS),
}));
