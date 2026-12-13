import {
  hasRedisConnectionConfig,
  redisConnectionOptions,
  redisUrlFromConnectionOptions,
} from './redis.util.js';
import type { RedisConnectionOptions } from './redis.util.js';

const originalEnv = process.env;

const envKeys = [
  'REDIS_HOST',
  'REDIS_PORT',
  'REDIS_USERNAME',
  'REDIS_PASSWORD',
  'REDIS_DB',
  'REDIS_TLS',
] as const;

describe('hasRedisConnectionConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('is false when every Redis setting is unset', () => {
    expect(hasRedisConnectionConfig()).toBe(false);
  });

  it('is false when every Redis setting is empty', () => {
    for (const key of envKeys) process.env[key] = '';

    expect(hasRedisConnectionConfig()).toBe(false);
  });

  it('is false when the validated defaults are present', () => {
    Object.assign(process.env, {
      REDIS_HOST: '127.0.0.1',
      REDIS_PORT: '6379',
      REDIS_USERNAME: '',
      REDIS_PASSWORD: '',
      REDIS_DB: '0',
      REDIS_TLS: 'false',
    });

    expect(hasRedisConnectionConfig()).toBe(false);
  });

  it('is true as soon as one Redis setting is present', () => {
    process.env.REDIS_PORT = '6380';

    expect(hasRedisConnectionConfig()).toBe(true);
  });

  it('is true when a setting differs from its default', () => {
    process.env.REDIS_DB = '1';

    expect(hasRedisConnectionConfig()).toBe(true);
  });

  it('reads the environment passed in', () => {
    expect(hasRedisConnectionConfig({ REDIS_HOST: 'redis.internal' })).toBe(
      true,
    );
    expect(hasRedisConnectionConfig({})).toBe(false);
  });
});

describe('redisConnectionOptions', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults to local Redis without credentials', () => {
    expect(redisConnectionOptions()).toEqual({
      host: '127.0.0.1',
      port: 6379,
      username: undefined,
      password: undefined,
      db: 0,
    });
  });

  it('reads every connection setting from the environment', () => {
    process.env.REDIS_HOST = 'redis.internal';
    process.env.REDIS_PORT = '6380';
    process.env.REDIS_USERNAME = 'app';
    process.env.REDIS_PASSWORD = 'secret';
    process.env.REDIS_DB = '2';
    process.env.REDIS_TLS = 'true';

    expect(redisConnectionOptions()).toEqual({
      host: 'redis.internal',
      port: 6380,
      username: 'app',
      password: 'secret',
      db: 2,
      tls: {},
    });
  });

  it('treats empty credentials as unset', () => {
    process.env.REDIS_USERNAME = '';
    process.env.REDIS_PASSWORD = '';

    expect(redisConnectionOptions()).toMatchObject({
      username: undefined,
      password: undefined,
    });
  });

  it('rejects an invalid port', () => {
    process.env.REDIS_PORT = '70000';

    expect(() => redisConnectionOptions()).toThrow();
  });

  it('reads the environment passed in', () => {
    expect(redisConnectionOptions({ REDIS_HOST: 'redis.internal' })).toEqual({
      host: 'redis.internal',
      port: 6379,
      username: undefined,
      password: undefined,
      db: 0,
    });
  });
});

describe('redisUrlFromConnectionOptions', () => {
  const options = (
    overrides: Partial<RedisConnectionOptions> = {},
  ): RedisConnectionOptions => ({
    host: '127.0.0.1',
    port: 6379,
    db: 0,
    ...overrides,
  });

  it('builds a plain Redis URL', () => {
    expect(redisUrlFromConnectionOptions(options())).toBe(
      'redis://127.0.0.1:6379/0',
    );
  });

  it('uses the rediss scheme with TLS', () => {
    expect(redisUrlFromConnectionOptions(options({ tls: {} }))).toBe(
      'rediss://127.0.0.1:6379/0',
    );
  });

  it('includes URL-encoded credentials', () => {
    expect(
      redisUrlFromConnectionOptions(
        options({ username: 'app', password: 'p@ss:word' }),
      ),
    ).toBe('redis://app:p%40ss%3Aword@127.0.0.1:6379/0');
  });

  it('keeps an empty username when only a password is set', () => {
    expect(redisUrlFromConnectionOptions(options({ password: 'secret' }))).toBe(
      'redis://:secret@127.0.0.1:6379/0',
    );
  });

  it('brackets an IPv6 host', () => {
    expect(redisUrlFromConnectionOptions(options({ host: '::1', db: 2 }))).toBe(
      'redis://[::1]:6379/2',
    );
  });

  it('leaves an already bracketed IPv6 host alone', () => {
    expect(redisUrlFromConnectionOptions(options({ host: '[::1]' }))).toBe(
      'redis://[::1]:6379/0',
    );
  });
});
