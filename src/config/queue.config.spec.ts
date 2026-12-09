import { queueConfig } from './queue.config.js';
import type { QueueConfig } from './queue.config.js';

const loadConfig = () => queueConfig() as QueueConfig;

const originalEnv = process.env;

const envKeys = [
  'QUEUE_ENABLED',
  'QUEUE_PREFIX',
  'REDIS_HOST',
  'REDIS_PORT',
  'REDIS_USERNAME',
  'REDIS_PASSWORD',
  'REDIS_DB',
  'REDIS_TLS',
  'QUEUE_JOB_ATTEMPTS',
  'QUEUE_JOB_BACKOFF_DELAY',
  'QUEUE_REMOVE_ON_COMPLETE',
  'QUEUE_REMOVE_ON_FAIL',
] as const;

describe('queueConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults to a disabled queue pointed at local Redis', () => {
    expect(loadConfig()).toEqual({
      enabled: false,
      prefix: 'queue',
      connection: {
        host: '127.0.0.1',
        port: 6379,
        username: undefined,
        password: undefined,
        db: 0,
      },
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1_000 },
        removeOnComplete: { count: 1_000 },
        removeOnFail: { count: 5_000 },
      },
    });
  });

  it('reads the connection, retry policy and history limits from the environment', () => {
    process.env.QUEUE_ENABLED = 'true';
    process.env.QUEUE_PREFIX = 'jobs';
    process.env.REDIS_HOST = 'redis.internal';
    process.env.REDIS_PORT = '6380';
    process.env.REDIS_USERNAME = 'app';
    process.env.REDIS_PASSWORD = 'secret';
    process.env.REDIS_DB = '2';
    process.env.REDIS_TLS = 'true';
    process.env.QUEUE_JOB_ATTEMPTS = '5';
    process.env.QUEUE_JOB_BACKOFF_DELAY = '2000';
    process.env.QUEUE_REMOVE_ON_COMPLETE = '10';
    process.env.QUEUE_REMOVE_ON_FAIL = '20';

    expect(loadConfig()).toEqual({
      enabled: true,
      prefix: 'jobs',
      connection: {
        host: 'redis.internal',
        port: 6380,
        username: 'app',
        password: 'secret',
        db: 2,
        tls: {},
      },
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2_000 },
        removeOnComplete: { count: 10 },
        removeOnFail: { count: 20 },
      },
    });
  });

  it('treats empty credentials and prefix as unset', () => {
    process.env.QUEUE_PREFIX = '';
    process.env.REDIS_USERNAME = '';
    process.env.REDIS_PASSWORD = '';

    expect(loadConfig()).toMatchObject({
      prefix: 'queue',
      connection: { username: undefined, password: undefined },
    });
  });

  it('rejects an invalid Redis port', () => {
    process.env.REDIS_PORT = '70000';
    expect(() => loadConfig()).toThrow();
  });

  it('rejects a retry limit below one', () => {
    process.env.QUEUE_JOB_ATTEMPTS = '0';
    expect(() => loadConfig()).toThrow();
  });
});
