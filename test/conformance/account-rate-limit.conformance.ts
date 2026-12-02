/**
 * @file Account rate-limit port conformance suite.
 *
 * Single shared spec body executed unchanged against every adapter.
 */

import { afterEach, expect, it, vi } from 'vitest';
import { definePortConformance } from '../../src/modules/shared/testing/conformance.js';
import type { PortAdapterEntry } from '../../src/modules/shared/testing/conformance.js';
import type { AccountRateLimitPort } from '../../src/modules/security/domain/ports/account-rate-limit.port.js';

/**
 * Registers the shared conformance suite for a list of adapters.
 *
 * @param adapters - Named adapter factories producing fresh instances.
 * @param windowSeconds - Window length the adapters are constructed with.
 * @param _limit - Max per window the adapters are constructed with.
 */
export function defineAccountRateLimitConformance(
  adapters: ReadonlyArray<PortAdapterEntry<AccountRateLimitPort>>,
  windowSeconds = 60,
  _limit = 2,
): void {
  definePortConformance<AccountRateLimitPort>(
    'AccountRateLimit',
    adapters,
    (getAdapter) => {
      afterEach(() => {
        vi.useRealTimers();
      });

      it('allows requests until limit then blocks', async () => {
        const adapter = getAdapter();
        const first = await adapter.consume('acct');
        expect(first.allowed).toBe(true);
        const second = await adapter.consume('acct');
        expect(second.allowed).toBe(true);
        const third = await adapter.consume('acct');
        expect(third.allowed).toBe(false);
      });

      it('blocks on exceed with retryAfter seconds', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(0);
        const adapter = getAdapter();
        await adapter.consume('acct');
        await adapter.consume('acct');
        const blocked = await adapter.consume('acct');
        expect(blocked.allowed).toBe(false);
        expect(blocked.retryAfter).toBeGreaterThan(0);
        expect(blocked.retryAfter).toBeLessThanOrEqual(windowSeconds);
        const allowedResult = await adapter.consume('other-acct');
        expect(allowedResult.allowed).toBe(true);
        expect(allowedResult.retryAfter).toBe(0);
      });

      it('resets window after windowSeconds via fake timers', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(0);
        const adapter = getAdapter();
        await adapter.consume('acct');
        await adapter.consume('acct');
        expect((await adapter.consume('acct')).allowed).toBe(false);
        vi.advanceTimersByTime(windowSeconds * 1000);
        const afterReset = await adapter.consume('acct');
        expect(afterReset.allowed).toBe(true);
        expect(afterReset.retryAfter).toBe(0);
      });

      it('keys are isolated per account', async () => {
        const adapter = getAdapter();
        await adapter.consume('a');
        await adapter.consume('a');
        expect((await adapter.consume('a')).allowed).toBe(false);
        expect((await adapter.consume('b')).allowed).toBe(true);
      });

      it('negative path for empty key', async () => {
        const adapter = getAdapter();
        await expect(adapter.consume('')).rejects.toThrow();
        await expect(adapter.consume('   ')).rejects.toThrow();
      });
    },
  );
}

export const defineAccountRateLimitPortConformance =
  defineAccountRateLimitConformance;
