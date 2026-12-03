/**
 * @file Unit tests for the Redis/Keyv rate-limit store adapter.
 */

import { describe, expect, it, vi } from 'vitest';
import { RateLimitRedisAdapter } from './rate-limit-redis.adapter.js';

function createKeyvMock() {
  const store = new Map<string, unknown>();
  return {
    get: vi.fn(async (key: string) => store.get(key)),
    set: vi.fn(async (key: string, value: unknown, _ttl?: number) => {
      store.set(key, value);
    }),
    delete: vi.fn(async (key: string) => store.delete(key)),
    has: vi.fn(async (key: string) => store.has(key)),
  };
}

describe('RateLimitRedisAdapter', () => {
  it('uses a distinct namespace prefix', async () => {
    const keyv = createKeyvMock();
    const adapter = new RateLimitRedisAdapter({ keyv, namespace: 'ns-a' });

    await adapter.increment('user:1', 1_000, 100);

    expect(keyv.set).toHaveBeenCalled();
    const [key] = keyv.set.mock.calls[0] as [string, unknown, number];
    expect(key.startsWith('ns-a:')).toBe(true);
  });

  it('delegates reads and deletes through Keyv methods', async () => {
    const keyv = createKeyvMock();
    const adapter = new RateLimitRedisAdapter({ keyv, namespace: 'ns-b' });

    await adapter.increment('user:1', 1_000, 100);
    await adapter.reset('user:1');

    expect(keyv.get).toHaveBeenCalled();
    expect(keyv.delete).toHaveBeenCalled();
  });

  it('treats corrupt stored state as empty', async () => {
    const keyv = createKeyvMock();
    keyv.get.mockResolvedValueOnce('{not-json');
    const adapter = new RateLimitRedisAdapter({ keyv, namespace: 'ns-c' });

    await expect(adapter.increment('user:1', 1_000, 100)).resolves.toBe(1);
  });

  it('recovers the key queue after a failed operation', async () => {
    const keyv = createKeyvMock();
    const adapter = new RateLimitRedisAdapter({ keyv, namespace: 'ns-d' });
    keyv.get.mockRejectedValueOnce(new Error('keyv down'));

    await expect(adapter.increment('user:1', 1_000, 100)).rejects.toThrow(
      'keyv down',
    );
    await expect(adapter.increment('user:1', 1_000, 100)).resolves.toBe(1);
  });
});
