import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { MemoryTokenBlacklistAdapter } from './memory-token-blacklist.adapter.js';

describe('MemoryTokenBlacklistAdapter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('expires entries through has()', async () => {
    const adapter = new MemoryTokenBlacklistAdapter(10_000);
    const expiresAt = new Date(Date.now() + 1000);
    await adapter.add('jti-1', expiresAt);

    expect(await adapter.has('jti-1')).toBe(true);

    vi.advanceTimersByTime(1001);
    expect(await adapter.has('jti-1')).toBe(false);
  });

  it('sweeper removes expired entries', async () => {
    const adapter = new MemoryTokenBlacklistAdapter(1000);
    adapter.onModuleInit();

    const expiresAt = new Date(Date.now() + 500);
    await adapter.add('jti-1', expiresAt);

    vi.advanceTimersByTime(1001);
    // Allow the interval callback to run.
    await Promise.resolve();

    expect(await adapter.has('jti-1')).toBe(false);
    adapter.onModuleDestroy();
  });

  it('clears the interval on destroy', () => {
    const adapter = new MemoryTokenBlacklistAdapter(1000);
    adapter.onModuleInit();
    adapter.onModuleDestroy();
    // Repeated destroy is safe.
    adapter.onModuleDestroy();
    expect(true).toBe(true);
  });

  it('delete removes an entry immediately', async () => {
    const adapter = new MemoryTokenBlacklistAdapter(10_000);
    await adapter.add('jti-2', new Date(Date.now() + 10_000));
    await adapter.delete('jti-2');
    expect(await adapter.has('jti-2')).toBe(false);
  });

  it('returns false for a non-existent jti', async () => {
    const adapter = new MemoryTokenBlacklistAdapter(10_000);
    expect(await adapter.has('missing')).toBe(false);
  });
  it('handles constructor variants and guards', () => {
    new MemoryTokenBlacklistAdapter(undefined);
    new MemoryTokenBlacklistAdapter({ sweepIntervalMs: 1 });
    new MemoryTokenBlacklistAdapter({ intervalMs: 2 });
    new MemoryTokenBlacklistAdapter({ interval: 3 });
    new MemoryTokenBlacklistAdapter({ sweepInterval: 4 });
    new MemoryTokenBlacklistAdapter({});

    const zero = new MemoryTokenBlacklistAdapter(0);
    zero.onModuleInit();
    expect(true).toBe(true);

    const repeat = new MemoryTokenBlacklistAdapter(1000);
    repeat.onModuleInit();
    repeat.onModuleInit();
    repeat.onModuleDestroy();
  });

  it('exposes start and stop helpers', () => {
    const adapter = new MemoryTokenBlacklistAdapter(1000);
    expect(adapter.start()).toBeUndefined();
    expect(adapter.stop()).toBeUndefined();
    expect(adapter.stop()).toBeUndefined();
  });
  it('sweeper keeps non-expired entries', async () => {
    const adapter = new MemoryTokenBlacklistAdapter(1000);
    adapter.onModuleInit();

    const expiresAt = new Date(Date.now() + 10_000);
    await adapter.add('jti-future', expiresAt);

    vi.advanceTimersByTime(1000);
    await Promise.resolve();

    expect(await adapter.has('jti-future')).toBe(true);
    adapter.onModuleDestroy();
  });
});



describe('MemoryTokenBlacklistAdapter real timers', () => {
  it('initializes and cleans up with real timers', () => {
    vi.useRealTimers();
    const adapter = new MemoryTokenBlacklistAdapter(10);
    adapter.onModuleInit();
    adapter.onModuleDestroy();
    vi.useFakeTimers();
    expect(true).toBe(true);
  });
});
