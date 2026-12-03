/**
 * @file Conformance spec for {@link RateLimitStore}.
 *
 * Runs unchanged against memory and Redis/Keyv adapters.
 */

import { expect, it, vi } from 'vitest';
import { definePortConformance } from '../testing/conformance.js';
import { clockMemoryAdapter } from '../testing/fixtures/memory-adapters.js';
import type { RateLimitStore } from '../ports/rate-limit-store.port.js';
import { RateLimitMemoryAdapter } from './rate-limit-memory.adapter.js';
import { RateLimitRedisAdapter } from './rate-limit-redis.adapter.js';

function createKeyvMock() {
  const store = new Map<string, unknown>();
  const set = vi.fn(async (key: string, value: unknown, _ttl?: number) => {
    store.set(key, value);
  });
  const get = vi.fn(async (key: string) => store.get(key));
  const del = vi.fn(async (key: string) => store.delete(key));
  return { get, set, delete: del };
}

export function registerRateLimitStoreConformance(): void {
  definePortConformance<RateLimitStore>(
    'RateLimitStore',
    [
      {
        name: 'memory',
        create: () => new RateLimitMemoryAdapter(clockMemoryAdapter.create()),
      },
      {
        name: 'redis-keyv',
        create: () =>
          new RateLimitRedisAdapter({
            keyv: createKeyvMock(),
            namespace: 'test:rate-limit',
          }),
      },
    ],
    (getAdapter) => {
      it('increments and counts within a rolling window', async () => {
        const adapter = getAdapter();
        expect(await adapter.increment('k1', 1_000, 100)).toBe(1);
        expect(await adapter.increment('k1', 1_000, 200)).toBe(2);
        expect(await adapter.increment('k1', 1_000, 900)).toBe(3);
      });

      it('excludes entries at or before the window boundary', async () => {
        const adapter = getAdapter();
        await adapter.increment('k2', 1_000, 0);
        await adapter.increment('k2', 1_000, 1);
        expect(await adapter.increment('k2', 1_000, 1_000)).toBe(2);
      });

      it('reset clears only the target key', async () => {
        const adapter = getAdapter();
        await adapter.increment('a', 1_000, 100);
        await adapter.increment('b', 1_000, 100);
        await adapter.reset('a');
        expect(await adapter.increment('a', 1_000, 101)).toBe(1);
        expect(await adapter.increment('b', 1_000, 101)).toBe(2);
      });

      it('supports namespace isolation via distinct key prefixes', async () => {
        const adapter = getAdapter();
        await adapter.increment('ns:one', 1_000, 100);
        expect(await adapter.increment('ns:two', 1_000, 100)).toBe(1);
      });
    },
  );
}

registerRateLimitStoreConformance();
