/**
 * @file Magic link token port conformance spec.
 */

import { expect, it, vi } from 'vitest';
import { definePortConformance } from '../../shared/testing/conformance.js';
import type { PortAdapterEntry } from '../../shared/testing/conformance.js';
import type { MagicLinkTokenPort } from '../domain/ports/magic-link-token.port.js';
import { MagicLinkPurpose } from '../domain/value-objects/magic-link-token.vo.js';
import { MagicLinkTokenMemoryAdapter } from './magic-link-token.memory.adapter.js';
import { MagicLinkTokenRedisAdapter } from './magic-link-token.redis.adapter.js';
import Keyv from 'keyv';

export function defineMagicLinkTokenConformance(
  adapters: ReadonlyArray<PortAdapterEntry<MagicLinkTokenPort>>,
): void {
  definePortConformance<MagicLinkTokenPort>(
    'MagicLinkToken',
    adapters,
    (getAdapter) => {
      it('issues an opaque token', async () => {
        const adapter = getAdapter();
        const token = await adapter.issue(
          'user@example.test',
          MagicLinkPurpose.Login,
        );
        expect(typeof token).toBe('string');
        expect(token.length).toBeGreaterThan(16);
      });

      it('finds issued token', async () => {
        const adapter = getAdapter();
        const token = await adapter.issue(
          'user@example.test',
          MagicLinkPurpose.Login,
        );
        const found = await adapter.find(token);
        expect(found).not.toBeNull();
        expect(found?.subject).toBe('user@example.test');
      });

      it('consumes single-use and rejects replay', async () => {
        const adapter = getAdapter();
        const token = await adapter.issue(
          'user2@example.test',
          MagicLinkPurpose.Login,
        );
        const first = await adapter.consume(token);
        expect(first).not.toBeNull();
        const second = await adapter.consume(token);
        expect(second).toBeNull();
      });

      it('expires via fake timers', async () => {
        vi.useFakeTimers();
        const adapter = getAdapter();
        const token = await adapter.issue(
          'user3@example.test',
          MagicLinkPurpose.Login,
        );
        vi.advanceTimersByTime(20 * 60 * 1000);
        expect(await adapter.find(token)).toBeNull();
        expect(await adapter.consume(token)).toBeNull();
        vi.useRealTimers();
      });

      it('rejects malformed token', async () => {
        const adapter = getAdapter();
        expect(await adapter.find('nope')).toBeNull();
        expect(await adapter.consume('nope')).toBeNull();
      });
    },
  );
}

export const defineMagicLinkTokenPortConformance =
  defineMagicLinkTokenConformance;
export const runMagicLinkTokenConformance = defineMagicLinkTokenConformance;

defineMagicLinkTokenConformance([
  {
    name: 'Memory',
    create: () => new MagicLinkTokenMemoryAdapter(),
  },
  {
    name: 'Redis',
    create: () => new MagicLinkTokenRedisAdapter(new Keyv()),
  },
]);
