/**
 * @file Unit tests for the in-memory password reset token adapter.
 */

import { describe, expect, it, vi, afterEach } from 'vitest';
import { InMemoryPasswordResetTokenAdapter } from './in-memory-password-reset-token.adapter.js';

describe('InMemoryPasswordResetTokenAdapter', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('issues and consumes a token once', async () => {
    const adapter = new InMemoryPasswordResetTokenAdapter();
    const token = await adapter.issue('user-1', 60);
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(0);
    expect(await adapter.consume(token)).toBe('user-1');
    expect(await adapter.consume(token)).toBeNull();
  });

  it('returns null for unknown token', async () => {
    const adapter = new InMemoryPasswordResetTokenAdapter();
    expect(await adapter.consume('nope')).toBeNull();
  });

  it('expires after TTL (injected clock)', async () => {
    let now = 1000;
    const clock = { now: () => now };
    const adapter = new InMemoryPasswordResetTokenAdapter(clock);
    const token = await adapter.issue('user-1', 1);
    now += 1500;
    expect(await adapter.consume(token)).toBeNull();
  });

  it('expires using Date clock', async () => {
    let now = new Date('2020-01-01T00:00:00.000Z');
    const clock = { now: () => now };
    const adapter = new InMemoryPasswordResetTokenAdapter({ clock });
    const token = await adapter.issue('user-1', 1);
    now = new Date('2020-01-01T00:00:02.000Z');
    expect(await adapter.consume(token)).toBeNull();
  });

  it('treats non-finite ttl as zero', async () => {
    vi.useFakeTimers();
    const adapter = new InMemoryPasswordResetTokenAdapter();
    const token = await adapter.issue('user-1', NaN);
    vi.advanceTimersByTime(1);
    expect(await adapter.consume(token)).toBeNull();
    vi.useRealTimers();
  });

  it('supports namespace passed as string', async () => {
    const a = new InMemoryPasswordResetTokenAdapter('ns-a');
    const b = new InMemoryPasswordResetTokenAdapter('ns-b');
    const t = await a.issue('user-1', 60);
    // different namespace => not found
    expect(await b.consume(t)).toBeNull();
    expect(await a.consume(t)).toBe('user-1');
  });

  it('supports options object with namespace and clock', async () => {
    const clock = { now: () => new Date() };
    const adapter = new InMemoryPasswordResetTokenAdapter({
      clock,
      namespace: 'ns:opt',
    });
    const token = await adapter.issue('user-1', 60);
    expect(await adapter.consume(token)).toBe('user-1');
  });

  it('supports clock passed as first arg with namespace string later', async () => {
    const clock = { now: () => Date.now() };
    const adapter = new InMemoryPasswordResetTokenAdapter(clock, 'ns:pos');
    const token = await adapter.issue('user-1', 60);
    expect(await adapter.consume(token)).toBe('user-1');
  });

  it('supports options without clock', async () => {
    const adapter = new InMemoryPasswordResetTokenAdapter({
      namespace: 'ns:no-clock',
    });
    const token = await adapter.issue('user-1', 60);
    expect(await adapter.consume(token)).toBe('user-1');
  });

  it('ignores null and non-object constructor args', async () => {
    const adapter = new InMemoryPasswordResetTokenAdapter(
      null as never,
      true as never,
      undefined,
    );
    const token = await adapter.issue('user-1', 60);
    expect(await adapter.consume(token)).toBe('user-1');
  });

  it('handles options passed after a clock and undefined args', async () => {
    const clock = { now: () => new Date('2021-01-01T00:00:00.000Z') };
    const adapter = new InMemoryPasswordResetTokenAdapter(
      undefined,
      clock,
      { namespace: 'ns:mixed' },
    );
    const token = await adapter.issue('user-1', 60);
    expect(await adapter.consume(token)).toBe('user-1');
  });

  it('constructor with no args', async () => {
    const adapter = new InMemoryPasswordResetTokenAdapter();
    expect(adapter).toBeDefined();
  });

  it('atomic single-use removes before validity check', async () => {
    let now = 1000;
    const clock = { now: () => now };
    const adapter = new InMemoryPasswordResetTokenAdapter(clock);
    const token = await adapter.issue('user-1', 10);
    now += 100000; // expired
    // first consume returns null due to expiry, but removed
    expect(await adapter.consume(token)).toBeNull();
    expect(await adapter.consume(token)).toBeNull();
  });

  it('clock returning number via options', async () => {
    const clock = { now: () => Date.now() };
    const adapter = new InMemoryPasswordResetTokenAdapter({ clock });
    const token = await adapter.issue('user-1', 60);
    expect(await adapter.consume(token)).toBe('user-1');
  });

  it('default clock path with fake timers', async () => {
    vi.useFakeTimers();
    const adapter = new InMemoryPasswordResetTokenAdapter();
    const token = await adapter.issue('user-1', 1);
    vi.advanceTimersByTime(1500);
    expect(await adapter.consume(token)).toBeNull();
    vi.useRealTimers();
  });
});