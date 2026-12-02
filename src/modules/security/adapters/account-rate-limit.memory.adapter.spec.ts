/**
 * @file In-memory account rate-limit adapter conformance + unit tests.
 */

import { describe, expect, it, vi } from 'vitest';
import { defineAccountRateLimitConformance } from '../../../../test/conformance/account-rate-limit.conformance.js';
import { InMemoryAccountRateLimitAdapter } from './account-rate-limit.memory.adapter.js';

defineAccountRateLimitConformance(
  [
    {
      name: 'InMemory',
      create: () =>
        new InMemoryAccountRateLimitAdapter({ windowSeconds: 60, limit: 2 }),
    },
  ],
  60,
  2,
);

describe('InMemoryAccountRateLimitAdapter', () => {
  it('keys are hashed (no raw key stored)', async () => {
    const adapter = new InMemoryAccountRateLimitAdapter({ limit: 1 });
    await adapter.consume('user@example.com');
    const dump = JSON.stringify([...(adapter as any).store.keys()]);
    expect(dump).not.toContain('user@example.com');
  });

  it('retryAfter counts down to window reset', async () => {
    let t = 0;
    const adapter = new InMemoryAccountRateLimitAdapter({
      windowSeconds: 10,
      limit: 1,
      clock: { now: () => t },
    });
    expect((await adapter.consume('k')).allowed).toBe(true);
    t = 4000;
    const blocked = await adapter.consume('k');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfter).toBe(6); // 10s window, 4s elapsed
    t = 10_000;
    expect((await adapter.consume('k')).allowed).toBe(true);
  });

  it('accepts a custom clock', async () => {
    const adapter = new InMemoryAccountRateLimitAdapter({
      clock: { now: vi.fn(() => 12345) },
      limit: 1,
    });
    expect((await adapter.consume('k')).allowed).toBe(true);
  });
});
