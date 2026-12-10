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
] as const;

const onlyStore = (config: CacheConfig) => {
  expect(Array.isArray(config.stores)).toBe(true);
  if (!Array.isArray(config.stores)) throw new Error('expected an array');
  expect(config.stores).toHaveLength(1);
  return config.stores[0] as Keyv;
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

  it('spreads reads over the replicas when CACHE_REDIS_READ_URLS is set', () => {
    process.env.CACHE_REDIS_URL = 'redis://primary:6379';
    process.env.CACHE_REDIS_READ_URLS =
      ' redis://replica-1:6379 , redis://replica-2:6379 ';

    const store = onlyStore(loadConfig());

    expect(store.store).toBeInstanceOf(ReadWriteRedisStore);
  });

  it('rejects read replicas without a primary to write to', () => {
    process.env.CACHE_REDIS_READ_URLS = 'redis://replica-1:6379';

    expect(() => loadConfig()).toThrow(/CACHE_REDIS_URL/);
  });

  it('rejects an invalid read replica URL', () => {
    process.env.CACHE_REDIS_URL = 'redis://primary:6379';
    process.env.CACHE_REDIS_READ_URLS = 'redis://replica-1:6379,not-a-url';

    expect(() => loadConfig()).toThrow();
  });

  it('keeps the in-memory store when CACHE_REDIS_URL is empty', () => {
    process.env.CACHE_REDIS_URL = '';

    expect(loadConfig()).not.toHaveProperty('stores');
  });

  it('rejects a negative TTL', () => {
    process.env.CACHE_TTL_MS = '-1';

    expect(() => loadConfig()).toThrow();
  });

  it('rejects an invalid Redis URL', () => {
    process.env.CACHE_REDIS_URL = 'not-a-url';

    expect(() => loadConfig()).toThrow();
  });
});
