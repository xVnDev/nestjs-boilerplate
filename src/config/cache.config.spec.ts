import KeyvRedis from '@keyv/redis';
import { Logger } from '@nestjs/common';
import { Keyv } from 'keyv';
import { ReadWriteRedisStore } from '../common/cache/read-write-redis-store.js';
import { cacheConfig } from './cache.config.js';
import type { CacheConfig } from './cache.config.js';

const loadConfig = () => cacheConfig() as CacheConfig;

const originalEnv = process.env;

const envKeys = [
  'CACHE_NAMESPACE',
  'CACHE_TTL_MS',
  'CACHE_REDIS_URL',
  'CACHE_REDIS_READ_URLS',
  'REDIS_URL',
  'REDIS_HOST',
  'REDIS_PORT',
  'REDIS_USERNAME',
  'REDIS_PASSWORD',
  'REDIS_DB',
  'REDIS_TLS',
] as const;

const onlyStore = (config: CacheConfig) => {
  expect(Array.isArray(config.stores)).toBe(true);
  if (!Array.isArray(config.stores)) throw new Error('expected an array');
  expect(config.stores).toHaveLength(1);
  return config.stores[0] as Keyv;
};

/** The URL of the single primary adapter used when there are no replicas. */
const primaryUrl = (config: CacheConfig) => {
  const { store } = onlyStore(config);
  expect(store).toBeInstanceOf(KeyvRedis);
  return (store as KeyvRedis<unknown>).opts.url;
};

describe('cacheConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults to a namespaced cache with a one-minute TTL', () => {
    expect(loadConfig()).toEqual({
      namespace: 'cache',
      ttl: 60_000,
    });
  });

  it('reads the namespace and TTL from the environment', () => {
    process.env.CACHE_NAMESPACE = 'sessions';
    process.env.CACHE_TTL_MS = '3600000';

    expect(loadConfig()).toEqual({
      namespace: 'sessions',
      ttl: 3_600_000,
    });
  });

  it('treats an empty namespace as unset', () => {
    process.env.CACHE_NAMESPACE = '';

    expect(loadConfig()).toMatchObject({ namespace: 'cache' });
  });

  it('keeps entries forever when the TTL is zero', () => {
    process.env.CACHE_TTL_MS = '0';

    expect(loadConfig()).toMatchObject({ ttl: 0 });
  });

  it('uses one shared Redis store when CACHE_REDIS_URL is set', () => {
    process.env.CACHE_REDIS_URL = 'redis://localhost:6379';
    process.env.CACHE_NAMESPACE = 'sessions';

    const store = onlyStore(loadConfig());

    expect(store).toBeInstanceOf(Keyv);
    expect(store.namespace).toBe('sessions');
    expect(store.store).not.toBeInstanceOf(ReadWriteRedisStore);
  });

  it('logs Redis errors instead of letting them crash the app', () => {
    const loggerError = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    try {
      process.env.CACHE_REDIS_URL = 'redis://localhost:6379';
      const store = onlyStore(loadConfig());
      const error = new Error('connection lost');

      store.emit('error', error);

      expect(loggerError).toHaveBeenCalledWith(
        'Redis cache error: connection lost',
        error.stack,
      );
    } finally {
      loggerError.mockRestore();
    }
  });

  it('falls back to REDIS_URL when CACHE_REDIS_URL is empty', () => {
    process.env.CACHE_REDIS_URL = '';
    process.env.REDIS_URL = 'redis://shared:6379';

    expect(primaryUrl(loadConfig())).toBe('redis://shared:6379');
  });

  it('prefers CACHE_REDIS_URL over REDIS_URL', () => {
    process.env.CACHE_REDIS_URL = 'redis://cache:6379';
    process.env.REDIS_URL = 'redis://shared:6379';

    expect(primaryUrl(loadConfig())).toBe('redis://cache:6379');
  });

  it('builds the primary URL from the shared settings', () => {
    process.env.REDIS_HOST = 'redis.internal';
    process.env.REDIS_PORT = '6380';
    process.env.REDIS_DB = '2';

    expect(primaryUrl(loadConfig())).toBe('redis://redis.internal:6380/2');
  });

  it('prefers REDIS_URL over the shared settings', () => {
    process.env.REDIS_URL = 'redis://shared:6379';
    process.env.REDIS_HOST = 'redis.internal';

    expect(primaryUrl(loadConfig())).toBe('redis://shared:6379');
  });

  it('reads from the primary when CACHE_REDIS_READ_URLS is unset', () => {
    process.env.CACHE_REDIS_URL = 'redis://primary:6379';

    expect(onlyStore(loadConfig()).store).not.toBeInstanceOf(
      ReadWriteRedisStore,
    );
  });

  it('spreads reads over the replicas when CACHE_REDIS_READ_URLS is set', () => {
    process.env.CACHE_REDIS_URL = 'redis://primary:6379';
    process.env.CACHE_REDIS_READ_URLS =
      ' redis://replica-1:6379 , redis://replica-2:6379 ';

    const store = onlyStore(loadConfig());

    expect(store.store).toBeInstanceOf(ReadWriteRedisStore);
  });

  it('accepts read replicas with REDIS_URL as the primary', () => {
    process.env.REDIS_URL = 'redis://primary:6379';
    process.env.CACHE_REDIS_READ_URLS = 'redis://replica-1:6379';

    expect(onlyStore(loadConfig()).store).toBeInstanceOf(ReadWriteRedisStore);
  });

  it('uses the shared settings as the primary for read replicas', () => {
    process.env.REDIS_HOST = 'redis.internal';
    process.env.CACHE_REDIS_READ_URLS = 'redis://replica-1:6379';

    expect(onlyStore(loadConfig()).store).toBeInstanceOf(ReadWriteRedisStore);
  });

  it('rejects read replicas without any primary Redis setting', () => {
    process.env.CACHE_REDIS_READ_URLS = 'redis://replica-1:6379';

    expect(() => loadConfig()).toThrow(
      /CACHE_REDIS_URL, REDIS_URL or REDIS_\* connection settings/,
    );
  });

  it('rejects an invalid read replica URL', () => {
    process.env.CACHE_REDIS_URL = 'redis://primary:6379';
    process.env.CACHE_REDIS_READ_URLS = 'redis://replica-1:6379,not-a-url';

    expect(() => loadConfig()).toThrow();
  });

  it('keeps the in-memory store when no Redis setting is present', () => {
    process.env.CACHE_REDIS_URL = '';
    process.env.REDIS_URL = '';

    expect(loadConfig()).not.toHaveProperty('stores');
  });

  it('keeps the in-memory store when the shared settings are at their defaults', () => {
    // What `@nestjs/config` leaves in `process.env` when the app runs without
    // a `.env` file: the settings exist, but nothing was configured.
    Object.assign(process.env, {
      REDIS_HOST: '127.0.0.1',
      REDIS_PORT: '6379',
      REDIS_USERNAME: '',
      REDIS_PASSWORD: '',
      REDIS_DB: '0',
      REDIS_TLS: 'false',
    });

    expect(loadConfig()).not.toHaveProperty('stores');
  });

  it('rejects a negative TTL', () => {
    process.env.CACHE_TTL_MS = '-1';

    expect(() => loadConfig()).toThrow();
  });

  it('rejects an invalid CACHE_REDIS_URL', () => {
    process.env.CACHE_REDIS_URL = 'not-a-url';

    expect(() => loadConfig()).toThrow();
  });

  it('rejects an invalid REDIS_URL fallback', () => {
    process.env.REDIS_URL = 'not-a-url';

    expect(() => loadConfig()).toThrow();
  });
});
