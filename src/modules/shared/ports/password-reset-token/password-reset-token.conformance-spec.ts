/**
 * @file Password reset token port conformance spec.
 */

import { expect, it, vi } from 'vitest';
import { definePortConformance } from '../../testing/conformance.js';
import type { PortAdapterEntry } from '../../testing/conformance.js';
import type { PasswordResetTokenPort } from './password-reset-token.port.js';
import { InMemoryPasswordResetTokenAdapter } from './in-memory-password-reset-token.adapter.js';
import { RedisPasswordResetTokenAdapter } from './redis-password-reset-token.adapter.js';
import Keyv from 'keyv';

export function definePasswordResetTokenConformance(
  adapters: ReadonlyArray<PortAdapterEntry<PasswordResetTokenPort>>,
): void {
  definePortConformance<PasswordResetTokenPort>(
    'PasswordResetToken',
    adapters,
    (getAdapter) => {
      it('issue returns a non-empty random token', async () => {
        const adapter = getAdapter();
        const token = await adapter.issue('user-1', 60);
        expect(typeof token).toBe('string');
        expect(token.length).toBeGreaterThan(0);
      });

      it('consume returns the user id exactly once', async () => {
        const adapter = getAdapter();
        const token = await adapter.issue('user-1', 60);
        expect(await adapter.consume(token)).toBe('user-1');
        expect(await adapter.consume(token)).toBeNull();
      });

      it('invalid token returns null', async () => {
        const adapter = getAdapter();
        expect(await adapter.consume('not-a-token')).toBeNull();
      });

      it('expires after TTL', async () => {
        vi.useFakeTimers();
        const adapter = getAdapter();
        const token = await adapter.issue('user-1', 1);
        vi.advanceTimersByTime(1500);
        expect(await adapter.consume(token)).toBeNull();
        vi.useRealTimers();
      });
    },
  );
}

// Wire the suite to both adapters for unit execution.
definePasswordResetTokenConformance([
  {
    name: 'InMemory',
    create: () => new InMemoryPasswordResetTokenAdapter(),
  },
  {
    name: 'Redis',
    create: () => new RedisPasswordResetTokenAdapter(new Keyv()),
  },
]);
