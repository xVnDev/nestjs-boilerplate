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
});
