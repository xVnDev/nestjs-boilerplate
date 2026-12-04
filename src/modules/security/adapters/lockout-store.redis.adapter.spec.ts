import { describe, expect, it, vi } from 'vitest';
import Keyv from 'keyv';
import { RedisLockoutStoreAdapter } from './lockout-store.redis.adapter.js';

function makeKeyv(
  overrides: Partial<{
    get: any;
    set: any;
    delete: any;
  }> = {},
) {
  return {
    get: overrides.get ?? vi.fn().mockResolvedValue(undefined),
    set: overrides.set ?? vi.fn().mockResolvedValue(true),
    delete: overrides.delete ?? vi.fn().mockResolvedValue(true),
  } as any;
}

describe('RedisLockoutStoreAdapter', () => {
  it('instantiates with Keyv', () => {
    expect(new RedisLockoutStoreAdapter(new Keyv())).toBeDefined();
  });

  it('ignores undefined args', () => {
    const keyv = makeKeyv();
    const adapter = new RedisLockoutStoreAdapter(undefined, keyv, 2, 10, 20);
    expect(adapter).toBeDefined();
  });

  it('instantiates with fake keyv and options', async () => {
    const keyv = makeKeyv();
    const adapter = new RedisLockoutStoreAdapter(keyv, {
      namespace: 'ns',
      maxAttempts: 2,
      window: 10,
      lock: 20,
    });
    expect(adapter).toBeDefined();
    expect(await adapter.recordFailure('u', 1000)).toBe(1);
  });

  it('accepts options with keyv property', async () => {
    const keyv = makeKeyv();
    const adapter = new RedisLockoutStoreAdapter({
      keyv,
      namespace: 'ns2',
      maxFailedAttempts: 2,
      windowSeconds: 10,
      lockSeconds: 20,
    });
    expect(await adapter.recordFailure('u', 1000)).toBe(1);
  });

  it('accepts positional numbers', async () => {
    const store = new Map<string, any>();
    const keyv = {
      get: vi.fn(async (k: string) => store.get(k)),
      set: vi.fn(async (k: string, v: any) => {
        store.set(k, v);
        return true;
      }),
      delete: vi.fn(async (k: string) => store.delete(k)),
    } as any;
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    await adapter.recordFailure('u', 1000);
    await adapter.recordFailure('u', 2000);
    expect(await adapter.isLocked('u', 2000)).toBe(true);
  });

  it('accepts a fourth positional number as permanentAfterCycles', async () => {
    const store = new Map<string, any>();
    const keyv = {
      get: vi.fn(async (k: string) => store.get(k)),
      set: vi.fn(async (k: string, v: any) => {
        store.set(k, v);
        return true;
      }),
      delete: vi.fn(async (k: string) => store.delete(k)),
    } as any;
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20, 2);
    await adapter.recordFailure('u', 1000);
    await adapter.recordFailure('u', 2000);
    expect(await adapter.isLocked('u', 2000)).toBe(true);
  });

  it('accepts string namespace', async () => {
    const keyv = makeKeyv();
    const adapter = new RedisLockoutStoreAdapter(keyv, 'myns');
    expect(adapter).toBeDefined();
  });

  it('accepts redis url string (creates Keyv)', () => {
    const adapter = new RedisLockoutStoreAdapter('redis://localhost:6379');
    expect(adapter).toBeDefined();
  });

  it('accepts redis url via options with redisUrl', () => {
    const adapter = new RedisLockoutStoreAdapter({
      redisUrl: 'redis://localhost:6379',
    });
    expect(adapter).toBeDefined();
  });

  it('increments within window and resets outside window', async () => {
    const keyv = makeKeyv();
    const adapter = new RedisLockoutStoreAdapter(keyv, 3, 10, 20);
    // store existing manually by recordFailure sequence
    expect(await adapter.recordFailure('u', 1000)).toBe(1);
    // simulate existing by calling again within window
    keyv.get.mockResolvedValue({ failures: 1, firstFailureAt: 1000 });
    expect(await adapter.recordFailure('u', 2000)).toBe(2);
    // outside window
    keyv.get.mockResolvedValue({ failures: 2, firstFailureAt: 1000 });
    expect(await adapter.recordFailure('u', 20_000)).toBe(1);
  });

  it('isLocked false for unknown', async () => {
    const keyv = makeKeyv({ get: vi.fn().mockResolvedValue(undefined) });
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    expect(await adapter.isLocked('missing', 1000)).toBe(false);
  });

  it('isLocked true when locked', async () => {
    const keyv = makeKeyv({
      get: vi.fn().mockResolvedValue({ failures: 2, firstFailureAt: 1000 }),
    });
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    expect(await adapter.isLocked('u', 2000)).toBe(true);
  });

  it('returns lockout state via getState', async () => {
    const keyv = makeKeyv({ get: vi.fn().mockResolvedValue(undefined) });
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    expect(await adapter.getState('missing', 1000)).toBeNull();
    keyv.get.mockResolvedValue({ failures: 1, firstFailureAt: 1000 });
    const state = await adapter.getState('u', 1000);
    expect(state?.failedAttempts).toBe(1);
    expect(state?.firstFailedAt).toBe(1000);
  });

  it('reset calls delete', async () => {
    const keyv = makeKeyv();
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    await adapter.reset('u');
    expect(keyv.delete).toHaveBeenCalled();
  });

  it('reset ignores delete errors', async () => {
    const keyv = makeKeyv({
      delete: vi.fn().mockRejectedValue(new Error('boom')),
    });
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    await expect(adapter.reset('u')).resolves.toBeUndefined();
  });

  it('recordFailure ignores get/set errors', async () => {
    const keyv = makeKeyv({
      get: vi.fn().mockRejectedValue(new Error('get boom')),
      set: vi.fn().mockRejectedValue(new Error('set boom')),
    });
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    expect(await adapter.recordFailure('u', 1000)).toBe(1);
  });

  it('isLocked ignores get errors', async () => {
    const keyv = makeKeyv({
      get: vi.fn().mockRejectedValue(new Error('boom')),
    });
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    expect(await adapter.isLocked('u', 1000)).toBe(false);
  });

  it('uses Date.now when now omitted', async () => {
    const keyv = makeKeyv();
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    expect(await adapter.recordFailure('u')).toBe(1);
    expect(await adapter.isLocked('u')).toBe(false);
  });

  it('toMillis handles string now', async () => {
    const keyv = makeKeyv();
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    expect(await adapter.recordFailure('u', '1000' as any)).toBe(1);
    keyv.get.mockResolvedValue({ failures: 1, firstFailureAt: 1000 });
    expect(await adapter.isLocked('u', '2000' as any)).toBe(false);
  });

  it('toMillis handles Date and number and string', async () => {
    const keyv = makeKeyv();
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    await adapter.recordFailure('u', new Date(1000));
    keyv.get.mockResolvedValue({ failures: 1, firstFailureAt: 1000 });
    expect(await adapter.isLocked('u', 2000)).toBe(false);
    // number now
    await adapter.recordFailure('u', 3000);
  });

  it('ignores non-object raw in get', async () => {
    const keyv = makeKeyv({ get: vi.fn().mockResolvedValue('string') });
    const adapter = new RedisLockoutStoreAdapter(keyv, 2, 10, 20);
    expect(await adapter.recordFailure('u', 1000)).toBe(1);
    expect(await adapter.isLocked('u', 1000)).toBe(false);
  });

  it('aliases exported', async () => {
    const mod = await import('./lockout-store.redis.adapter.js');
    expect(mod.KeyvLockoutStoreAdapter).toBeDefined();
    expect(mod.LockoutStoreRedisAdapter).toBeDefined();
  });
});
