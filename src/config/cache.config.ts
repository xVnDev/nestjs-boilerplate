import type { CacheOptions } from '@nestjs/cache-manager';
import { Logger } from '@nestjs/common';
import { registerAs } from '@nestjs/config';
import { createKeyv } from '@keyv/redis';
import { z } from 'zod';

export type CacheConfig = CacheOptions;

const logger = new Logger('CacheConfig');

/**
 * A single Redis cache shared by every app instance: they all read from it, and
 * every write lands on that one instance.
 *
 * The error listener is required: Keyv throws on an unhandled `error` event, so
 * a dropped Redis connection would crash the app instead of failing the cache
 * call.
 */
const redisStore = (url: string, namespace: string) => {
  const store = createKeyv(url, { namespace });
  store.on('error', (error: Error) => {
    logger.error(`Redis cache error: ${error.message}`, error.stack);
  });
  return store;
};

/**
 * Defaults for the cache.
 *
 * With `CACHE_REDIS_URL`, the in-memory store is replaced by Redis so several
 * app instances share one cache; without it, each instance keeps its own
 * in-memory store. A TTL of `0` keeps entries until they are removed or the
 * store restarts.
 *
 * @see https://docs.nestjs.com/data/caching
 */
export const cacheConfig = registerAs<CacheConfig>('cache', () => {
  // Namespace every key the cache store receives.
  const namespace = process.env.CACHE_NAMESPACE || 'cache';
  const redisUrl = z
    .url()
    .optional()
    .parse(process.env.CACHE_REDIS_URL || undefined);

  return {
    namespace,
    // Default time to live, in milliseconds.
    ttl: z.coerce
      .number()
      .int()
      .min(0)
      .default(60_000)
      .parse(process.env.CACHE_TTL_MS),
    ...(redisUrl && { stores: [redisStore(redisUrl, namespace)] }),
  };
});
