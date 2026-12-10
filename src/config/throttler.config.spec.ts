import { throttlerConfig, type ThrottlerConfig } from './throttler.config.js';

const loadConfig = () => throttlerConfig() as ThrottlerConfig;

const originalEnv = process.env;

const envKeys = [
  'THROTTLE_TTL_MS',
  'THROTTLE_LIMIT',
  'THROTTLE_BLOCK_DURATION_MS',
] as const;

describe('throttlerConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('defaults', () => {
    it('allows one hundred requests per minute', () => {
      expect(loadConfig()).toEqual({
        throttlers: [
          {
            name: 'default',
            ttl: 60_000,
            limit: 100,
            blockDuration: 60_000,
          },
        ],
      });
    });
  });

  describe('overrides', () => {
    it('reads the window, limit and block duration from the environment', () => {
      process.env.THROTTLE_TTL_MS = '1000';
      process.env.THROTTLE_LIMIT = '5';
      process.env.THROTTLE_BLOCK_DURATION_MS = '30000';

      expect(loadConfig()).toEqual({
        throttlers: [
          {
            name: 'default',
            ttl: 1_000,
            limit: 5,
            blockDuration: 30_000,
          },
        ],
      });
    });

    it('keeps a zero block duration', () => {
      process.env.THROTTLE_BLOCK_DURATION_MS = '0';

      expect(loadConfig()).toMatchObject({
        throttlers: [{ blockDuration: 0 }],
      });
    });
  });

  describe('validation', () => {
    it.each(['0', '-1', 'ten'])('rejects the invalid window %s', (ttl) => {
      process.env.THROTTLE_TTL_MS = ttl;

      expect(() => loadConfig()).toThrow();
    });

    it.each(['0', '-1', 'many'])('rejects the invalid limit %s', (limit) => {
      process.env.THROTTLE_LIMIT = limit;

      expect(() => loadConfig()).toThrow();
    });

    it('rejects a negative block duration', () => {
      process.env.THROTTLE_BLOCK_DURATION_MS = '-1';

      expect(() => loadConfig()).toThrow();
    });
  });
});
