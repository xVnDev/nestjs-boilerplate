import type { ExecutionContext } from '@nestjs/common';
import type { ThrottlerOptions } from '@nestjs/throttler';
import { throttlerConfig } from './throttler.config.js';

const loadConfig = () =>
  throttlerConfig() as { throttlers: ThrottlerOptions[] };

const account = () => loadConfig().throttlers[1];

const contextOf = (body: unknown, ip?: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ body, ip }) }),
  }) as unknown as ExecutionContext;

const originalEnv = process.env;

const envKeys = [
  'THROTTLE_TTL_MS',
  'THROTTLE_LIMIT',
  'THROTTLE_BLOCK_DURATION_MS',
  'THROTTLE_ACCOUNT_TTL_MS',
  'THROTTLE_ACCOUNT_LIMIT',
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
      const def = loadConfig().throttlers[0] as ThrottlerOptions;

      expect(def.name).toBe('default');
      expect(def.ttl).toBe(60_000);
      expect(def.limit).toBe(100);
      expect(def.blockDuration).toBe(60_000);
      expect(def.skipIf).toEqual(expect.any(Function));
    });

    it('counts five attempts per account every fifteen minutes', () => {
      expect(account()).toMatchObject({
        name: 'account',
        ttl: 900_000,
        limit: 5,
        blockDuration: 0,
      });
    });

    it('skips throttling for docs and reference paths', () => {
      const def = loadConfig().throttlers[0] as ThrottlerOptions;
      const skipIf = def.skipIf as (context: ExecutionContext) => boolean;

      expect(skipIf(contextOf({}, '1.2.3.4'))).toBe(false);
      expect(
        skipIf({
          switchToHttp: () => ({ getRequest: () => ({ path: '/docs/user' }) }),
        } as unknown as ExecutionContext),
      ).toBe(true);
      expect(
        skipIf({
          switchToHttp: () => ({
            getRequest: () => ({ path: '/api/docs/user-json' }),
          }),
        } as unknown as ExecutionContext),
      ).toBe(true);
    });
  });

  describe('overrides', () => {
    it('reads the window, limit and block duration from the environment', () => {
      process.env.THROTTLE_TTL_MS = '1000';
      process.env.THROTTLE_LIMIT = '5';
      process.env.THROTTLE_BLOCK_DURATION_MS = '30000';

      const def = loadConfig().throttlers[0] as ThrottlerOptions;

      expect(def).toMatchObject({
        name: 'default',
        ttl: 1_000,
        limit: 5,
        blockDuration: 30_000,
      });
      expect(def.skipIf).toEqual(expect.any(Function));
    });

    it('keeps a zero block duration', () => {
      process.env.THROTTLE_BLOCK_DURATION_MS = '0';

      expect(loadConfig().throttlers[0]).toMatchObject({ blockDuration: 0 });
    });

    it('reads the account window and limit from the environment', () => {
      process.env.THROTTLE_ACCOUNT_TTL_MS = '60000';
      process.env.THROTTLE_ACCOUNT_LIMIT = '3';

      expect(account()).toMatchObject({ ttl: 60_000, limit: 3 });
    });
  });

  describe('account window', () => {
    it('skips requests that carry no email in the body', () => {
      expect(account().skipIf!(contextOf({}))).toBe(true);
      expect(account().skipIf!(contextOf(undefined))).toBe(true);
      expect(account().skipIf!(contextOf({ email: 'ada@example.com' }))).toBe(
        false,
      );
    });

    it('tracks the normalized address with the client address', () => {
      expect(
        account().getTracker!(
          { body: { email: ' Ada@Example.com ' }, ip: '1.2.3.4' },
          contextOf({}),
        ),
      ).toBe('ada@example.com|1.2.3.4');
    });

    it('normalizes IPv6 addresses to their subnet', () => {
      expect(
        account().getTracker!(
          { body: { email: 'ada@example.com' }, ip: '2001:db8::1' },
          contextOf({}),
        ),
      ).toBe('ada@example.com|2001:db8::/64');
    });

    it('falls back to the client address without an email', () => {
      expect(account().getTracker!({ ip: '1.2.3.4' }, contextOf({}))).toBe(
        '1.2.3.4',
      );
      expect(account().getTracker!({}, contextOf({}))).toBe('');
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

    it('rejects an invalid account limit', () => {
      process.env.THROTTLE_ACCOUNT_LIMIT = '0';

      expect(() => loadConfig()).toThrow();
    });

    it('rejects an invalid account window', () => {
      process.env.THROTTLE_ACCOUNT_TTL_MS = 'later';

      expect(() => loadConfig()).toThrow();
    });
  });
});
