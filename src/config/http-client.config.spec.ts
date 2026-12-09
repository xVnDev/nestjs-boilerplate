import type { HttpClientModuleOptions } from '@nestjs/http-client';
import { httpClientConfig } from './http-client.config.js';

const loadConfig = () => httpClientConfig() as HttpClientModuleOptions;

const originalEnv = process.env;

const envKeys = [
  'HTTP_CLIENT_USER_AGENT',
  'HTTP_CLIENT_TIMEOUT_MS',
  'HTTP_CLIENT_RETRY_ENABLED',
  'HTTP_CLIENT_RETRY_ATTEMPTS',
  'HTTP_CLIENT_RETRY_DELAY_MS',
  'HTTP_CLIENT_RETRY_MAX_DELAY_MS',
] as const;

describe('httpClientConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults to a timed, retrying client', () => {
    expect(loadConfig()).toEqual({
      headers: { 'user-agent': 'nestjs-boilerplate' },
      timeout: 10_000,
      retry: {
        attempts: 3,
        backoff: { delay: 200, maxDelay: 30_000 },
      },
    });
  });

  it('reads the timeout, retry policy and user agent from the environment', () => {
    process.env.HTTP_CLIENT_USER_AGENT = 'checkout/2.0';
    process.env.HTTP_CLIENT_TIMEOUT_MS = '5000';
    process.env.HTTP_CLIENT_RETRY_ATTEMPTS = '5';
    process.env.HTTP_CLIENT_RETRY_DELAY_MS = '500';
    process.env.HTTP_CLIENT_RETRY_MAX_DELAY_MS = '10000';

    expect(loadConfig()).toEqual({
      headers: { 'user-agent': 'checkout/2.0' },
      timeout: 5_000,
      retry: {
        attempts: 5,
        backoff: { delay: 500, maxDelay: 10_000 },
      },
    });
  });

  it('turns retries off', () => {
    process.env.HTTP_CLIENT_RETRY_ENABLED = 'false';
    expect(loadConfig().retry).toBe(false);
  });

  it('falls back to the default user agent when it is empty', () => {
    process.env.HTTP_CLIENT_USER_AGENT = '';
    expect(loadConfig().headers).toEqual({
      'user-agent': 'nestjs-boilerplate',
    });
  });

  it('allows a timeout of zero to disable it', () => {
    process.env.HTTP_CLIENT_TIMEOUT_MS = '0';
    expect(loadConfig().timeout).toBe(0);
  });

  it('rejects a negative timeout', () => {
    process.env.HTTP_CLIENT_TIMEOUT_MS = '-1';
    expect(() => loadConfig()).toThrow();
  });
});
