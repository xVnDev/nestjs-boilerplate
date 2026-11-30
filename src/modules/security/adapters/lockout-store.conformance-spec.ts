/**
 * @file Lockout store port conformance spec.
 */

import { expect, it, vi } from 'vitest';
import Keyv from 'keyv';
import { definePortConformance } from '../../shared/testing/conformance.js';
import type { PortAdapterEntry } from '../../shared/testing/conformance.js';
import type { LockoutStorePort } from '../domain/ports/lockout-store.port.js';
import { InMemoryLockoutStoreAdapter } from './lockout-store.memory.adapter.js';
import { RedisLockoutStoreAdapter } from './lockout-store.redis.adapter.js';

export function defineLockoutStoreConformance(
  adapters: ReadonlyArray<PortAdapterEntry<LockoutStorePort>>,
): void {
  definePortConformance<LockoutStorePort>(
    'LockoutStore',
    adapters,
    (getAdapter) => {
      it('unknown key is not locked', async () => {
        const adapter = getAdapter();
        expect(await adapter.isLocked('unknown-key')).toBe(false);
      });

      it('locks after threshold failures', async () => {
        const adapter = getAdapter();
        await adapter.recordFailure('user-1');
        await adapter.recordFailure('user-1');
        expect(await adapter.isLocked('user-1')).toBe(false);
        await adapter.recordFailure('user-1');
        expect(await adapter.isLocked('user-1')).toBe(true);
      });

      it('reset clears lock state', async () => {
        const adapter = getAdapter();
        await adapter.recordFailure('user-2');
        await adapter.recordFailure('user-2');
        await adapter.recordFailure('user-2');
        expect(await adapter.isLocked('user-2')).toBe(true);
        await adapter.reset('user-2');
        expect(await adapter.isLocked('user-2')).toBe(false);
      });

      it('expires after TTL', async () => {
        vi.useFakeTimers();
        const adapter = getAdapter();
        await adapter.recordFailure('user-3');
        await adapter.recordFailure('user-3');
        await adapter.recordFailure('user-3');
        expect(await adapter.isLocked('user-3')).toBe(true);
        vi.advanceTimersByTime(1500);
        expect(await adapter.isLocked('user-3')).toBe(false);
        vi.useRealTimers();
      });
    },
  );
}

export const defineLockoutStorePortConformance = defineLockoutStoreConformance;
export const runLockoutStoreConformance = defineLockoutStoreConformance;

defineLockoutStoreConformance([
  {
    name: 'InMemory',
    create: () => new InMemoryLockoutStoreAdapter(3, 1, 1),
  },
  {
    name: 'Redis',
    create: () => new RedisLockoutStoreAdapter(new Keyv(), 3, 1, 1),
  },
]);
