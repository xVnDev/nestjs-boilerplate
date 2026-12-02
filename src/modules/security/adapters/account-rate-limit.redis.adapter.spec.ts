/**
 * @file Redis/Keyv account rate-limit adapter conformance + unit tests.
 */

import { describe, expect, it, vi } from 'vitest';
import Keyv from 'keyv';
import { defineAccountRateLimitConformance } from '../../../../test/conformance/account-rate-limit.conformance.js';
import { RedisAccountRateLimitAdapter } from './account-rate-limit.redis.adapter.js';

defineAccountRateLimitConformance(
  [
    {
      name: 'Redis',
      create: () =>
        new RedisAccountRateLimitAdapter(new Keyv(), {
          windowSeconds: 60,
          limit: 2,
        }),
    },
  ],
  60,
  2,
);

describe('RedisAccountRateLimitAdapter', () => {
  it('atomic increment: single set with count+1 + TTL per consume', async () => {
    const store = new Map<string, unknown>();
    const keyv = {
      get: vi.fn(async (k: string) => store.get(k) ?? null),
      set: vi.fn(async (k: string, v: unknown, _ttl?: number) => {
        store.set(k, v);
      }),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisAccountRateLimitAdapter(keyv, {
      windowSeconds: 60,
      limit: 5,
    });
    await adapter.consume('acct');
    expect(keyv.set).toHaveBeenCalledTimes(1);
    const [, value, ttl] = keyv.set.mock.calls[0];
    expect(JSON.parse(value as string).count).toBe(1);
    expect(ttl).toBe(60_000);

    await adapter.consume('acct');
    expect(keyv.set).toHaveBeenCalledTimes(2);
    expect(JSON.parse(keyv.set.mock.calls[1][1] as string).count).toBe(2);
  });

  it('hashed keys only (no raw account)', async () => {
    const keys: string[] = [];
    const keyv = {
      get: vi.fn(async () => null),
      set: vi.fn(async (k: string) => {
        keys.push(k);
      }),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisAccountRateLimitAdapter(keyv);
    await adapter.consume('user@example.com');
    expect(keys[0]).not.toContain('user@example.com');
  });

  it('concurrent calls cannot bypass the limit', async () => {
    const adapter = new RedisAccountRateLimitAdapter(new Keyv(), {
      windowSeconds: 60,
      limit: 3,
    });
    const results = await Promise.all([
      adapter.consume('acct'),
      adapter.consume('acct'),
      adapter.consume('acct'),
      adapter.consume('acct'),
      adapter.consume('acct'),
    ]);
    expect(results.filter((r) => r.allowed)).toHaveLength(3);
    expect(results.filter((r) => !r.allowed)).toHaveLength(2);
  });

  it('TTL resets the window', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const adapter = new RedisAccountRateLimitAdapter(new Keyv(), {
      windowSeconds: 1,
      limit: 1,
    });
    expect((await adapter.consume('acct')).allowed).toBe(true);
    expect((await adapter.consume('acct')).allowed).toBe(false);
    vi.advanceTimersByTime(1000);
    expect((await adapter.consume('acct')).allowed).toBe(true);
    vi.useRealTimers();
  });
});

describe('RedisAccountRateLimitAdapter robustness', () => {
  it('treats malformed stored state as fresh window', async () => {
    const keyv = {
      get: vi.fn(async () => ({ garbage: true })),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisAccountRateLimitAdapter(keyv, { limit: 1 });
    expect((await adapter.consume('k')).allowed).toBe(true);
  });

  it('treats invalid JSON string as fresh window', async () => {
    const keyv = {
      get: vi.fn(async () => 'not-json'),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisAccountRateLimitAdapter(keyv, { limit: 1 });
    expect((await adapter.consume('k')).allowed).toBe(true);
  });

  it('reads JSON-string window state', async () => {
    const keyv = {
      get: vi.fn(async () =>
        JSON.stringify({ count: 1, windowStartMs: Date.now() }),
      ),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisAccountRateLimitAdapter(keyv, { limit: 1 });
    expect((await adapter.consume('k')).allowed).toBe(false);
  });

  it('backend read error fails open to fresh window', async () => {
    const keyv = {
      get: vi.fn(async () => {
        throw new Error('read fail');
      }),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisAccountRateLimitAdapter(keyv, { limit: 1 });
    expect((await adapter.consume('k')).allowed).toBe(true);
  });

  it('backend write error does not reject', async () => {
    const keyv = {
      get: vi.fn(async () => null),
      set: vi.fn(async () => {
        throw new Error('write fail');
      }),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisAccountRateLimitAdapter(keyv, { limit: 1 });
    expect((await adapter.consume('k')).allowed).toBe(true);
  });
});
