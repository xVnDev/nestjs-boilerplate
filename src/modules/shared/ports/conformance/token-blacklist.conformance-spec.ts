import { vi } from 'vitest';
import { definePortConformance } from '../../testing/conformance.js';
import type { TokenBlacklist } from '../../ports/token-blacklist.port.js';
import { MemoryTokenBlacklistAdapter } from '../../../auth/adapters/memory-token-blacklist.adapter.js';
import { KeyvTokenBlacklistAdapter } from '../../../auth/adapters/keyv-token-blacklist.adapter.js';

const memoryAdapter = {
  name: 'memory',
  create: () => new MemoryTokenBlacklistAdapter(10_000),
};

function createKeyvMock() {
  const store = new Map<string, number>();
  const keyv = {
    get: vi.fn(async (key: string) => store.get(key)),
    set: vi.fn(async (key: string, _value: unknown, ttl?: number) => {
      store.set(key, Date.now() + (ttl ?? 0));
      return true;
    }),
    delete: vi.fn(async (key: string) => store.delete(key)),
    has: vi.fn(async (key: string) => {
      const expiresAt = store.get(key);
      if (expiresAt === undefined) return false;
      if (expiresAt <= Date.now()) {
        store.delete(key);
        return false;
      }
      return true;
    }),
  };
  return keyv;
}

const redisAdapter = {
  name: 'redis',
  create: () => new KeyvTokenBlacklistAdapter(createKeyvMock() as never),
};

definePortConformance<TokenBlacklist>(
  'TokenBlacklist',
  [memoryAdapter, redisAdapter],
  (getAdapter) => {
    it('an added jti is has-true', async () => {
      const adapter = getAdapter();
      await adapter.add('jti-1', new Date(Date.now() + 60_000));
      expect(await adapter.has('jti-1')).toBe(true);
    });

    it('delete makes it false', async () => {
      const adapter = getAdapter();
      await adapter.add('jti-2', new Date(Date.now() + 60_000));
      await adapter.delete('jti-2');
      expect(await adapter.has('jti-2')).toBe(false);
    });

    it('a non-existent jti is false', async () => {
      const adapter = getAdapter();
      expect(await adapter.has('missing')).toBe(false);
    });

    it('an entry past expiresAt is no longer present', async () => {
      const adapter = getAdapter();
      await adapter.add('jti-3', new Date(Date.now() - 1000));
      expect(await adapter.has('jti-3')).toBe(false);
    });
  },
);

