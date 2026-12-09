import { cacheConfig } from './cache.config.js';
import type { CacheConfig } from './cache.config.js';

const loadConfig = () => cacheConfig() as CacheConfig;

const originalEnv = process.env;

const envKeys = ['CACHE_NAMESPACE', 'CACHE_TTL_MS'] as const;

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

  it('rejects a negative TTL', () => {
    process.env.CACHE_TTL_MS = '-1';

    expect(() => loadConfig()).toThrow();
  });
});
