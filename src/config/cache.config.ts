import type { CacheOptions } from '@nestjs/cache-manager';
import { Logger } from '@nestjs/common';
import { registerAs } from '@nestjs/config';
import KeyvRedis from '@keyv/redis';
import { Keyv } from 'keyv';
import { z } from 'zod';
import { ReadWriteRedisStore } from '../common/cache/read-write-redis-store.js';
import {
  hasRedisConnectionConfig,
  redisConnectionOptions,
  redisUrlFromConnectionOptions,
} from '../common/utils/redis.util.js';

export type CacheConfig = CacheOptions;

const logger = new Logger('CacheConfig');

/**
 * One Redis connection. Reads on a replica-facing URL, everything else on the
 * primary URL.
 */
const redisConnection = (url: string, namespace: string) =>
  new KeyvRedis(url, { namespace });

/**
 * A single Redis cache shared by every app instance: all writes land on
 * `CACHE_REDIS_URL`, on `REDIS_URL` when it is empty, or on the Redis
 * connection built from the shared `REDIS_*` settings, while reads are spread
 * round-robin over the read-only replicas in `CACHE_REDIS_READ_URLS` and fall
 * back to the primary on a miss. Without read URLs, reads use the primary.
 *
 * The error listener is required: a dropped Redis connection emits `error`,
 * and without a listener it would crash the app. With this listener a failed
 * read is logged and served as a cache miss instead.
 */
const redisStore = (url: string, readUrls: string[], namespace: string) => {
  const primary = redisConnection(url, namespace);
  const store =
    readUrls.length === 0
      ? primary
      : new ReadWriteRedisStore(
          primary,
          readUrls.map((readUrl) => redisConnection(readUrl, namespace)),
        );

  const keyv = new Keyv(store, { namespace, useKeyPrefix: false });
  keyv.on('error', (error: Error) => {
    logger.error(`Redis cache error: ${error.message}`, error.stack);
  });
  return keyv;
};

const parseUrl = (value: string | undefined) =>
  z
    .url()
    .optional()
    .parse(value || undefined);

const parseUrlList = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((url) => url.trim())
    .filter((url) => url.length > 0)
    .map((url) => z.url().parse(url));

/**
 * A `redis://` URL built from the shared `REDIS_*` settings, used when neither
 * `CACHE_REDIS_URL` nor `REDIS_URL` is set. Returns undefined until one of the
 * settings is present, so the cache stays in memory by default.
 */
const redisUrlFromEnv = (): string | undefined =>
  hasRedisConnectionConfig()
    ? redisUrlFromConnectionOptions(redisConnectionOptions())
    : undefined;

/**
 * Defaults for the cache.
 *
 * With `CACHE_REDIS_URL`, `REDIS_URL` or the shared `REDIS_*` settings, the
 * in-memory store is replaced by Redis so several app instances share one
 * cache; without them, each instance keeps its own in-memory store. Read URLs
 * are optional: without them, reads use the primary as well. A TTL of `0`
 * keeps entries until they are removed or the store restarts.
 *
 * @see https://docs.nestjs.com/data/caching
 */
export const cacheConfig = registerAs<CacheConfig>('cache', () => {
  // Namespace every key the cache store receives.
  const namespace = process.env.CACHE_NAMESPACE || 'cache';
  // The primary receives every write and serves reads on its own when no read
  // replica is configured. An explicit cache URL wins over the shared one,
  // which wins over the shared Redis settings.
  const primaryUrl =
    parseUrl(process.env.CACHE_REDIS_URL) ??
    parseUrl(process.env.REDIS_URL) ??
    redisUrlFromEnv();
  const readUrls = parseUrlList(process.env.CACHE_REDIS_READ_URLS);

  if (readUrls.length > 0 && !primaryUrl) {
    throw new Error(
      'CACHE_REDIS_READ_URLS requires CACHE_REDIS_URL, REDIS_URL or REDIS_* connection settings to route writes.',
    );
  }

  return {
    namespace,
    // Default time to live, in milliseconds.
    ttl: z.coerce
      .number()
      .int()
      .min(0)
      .default(60_000)
      .parse(process.env.CACHE_TTL_MS),
    ...(primaryUrl && {
      stores: [redisStore(primaryUrl, readUrls, namespace)],
    }),
  };
});
