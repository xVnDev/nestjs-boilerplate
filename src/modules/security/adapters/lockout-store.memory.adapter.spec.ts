import { describe, expect, it, vi } from 'vitest';
import { InMemoryLockoutStoreAdapter } from './lockout-store.memory.adapter.js';

describe('InMemoryLockoutStoreAdapter', () => {
  it('instantiates', () => {
    expect(new InMemoryLockoutStoreAdapter()).toBeDefined();
  });

  it('accepts options object with aliases and clock', async () => {
    const clock = { now: vi.fn().mockReturnValue(1000) };
    const adapter = new InMemoryLockoutStoreAdapter({
      maxAttempts: 2,
      window: 10,
      lock: 20,
      clock,
      namespace: 'ns',
    });
    expect(adapter).toBeDefined();
    await adapter.recordFailure('u', 1000);
    await adapter.recordFailure('u', 2000);
    expect(await adapter.isLocked('u', 2000)).toBe(true);
  });

  it('accepts clock as positional arg', async () => {
    const clock = { now: () => new Date(5000) };
    const adapter = new InMemoryLockoutStoreAdapter(clock, 2, 10, 20);
    expect(await adapter.recordFailure('u')).toBe(1);
  });

  it('accepts positional numbers and string namespace', async () => {
    const adapter = new InMemoryLockoutStoreAdapter(2, 10, 20, 'ns2');
    expect(adapter).toBeDefined();
    const n = await adapter.recordFailure('u');
    expect(n).toBe(1);
  });

  it('accepts a fourth positional number as permanentAfterCycles', async () => {
    const adapter = new InMemoryLockoutStoreAdapter(2, 10, 20, 2);
    await adapter.recordFailure('u', 1000);
    await adapter.recordFailure('u', 2000);
    expect(await adapter.isLocked('u', 2000)).toBe(true);
  });

  it('returns lockout state via getState', async () => {
    const adapter = new InMemoryLockoutStoreAdapter(2, 10, 20);
    expect(await adapter.getState('missing')).toBeNull();
    await adapter.recordFailure('u', 1000);
    const state = await adapter.getState('u', 1000);
    expect(state?.failedAttempts).toBe(1);
    expect(state?.firstFailedAt).toBe(1000);
  });

  it('accepts maxFailedAttempts/windowSeconds/lockSeconds options', async () => {
    const adapter = new InMemoryLockoutStoreAdapter({
      maxFailedAttempts: 2,
      windowSeconds: 10,
      lockSeconds: 20,
    });
    await adapter.recordFailure('u', 1000);
    await adapter.recordFailure('u', 2000);
    expect(await adapter.isLocked('u', 2000)).toBe(true);
  });

  it('increments within window and resets outside window', async () => {
    const adapter = new InMemoryLockoutStoreAdapter(3, 10, 20);
    // within window
    expect(await adapter.recordFailure('u', 1000)).toBe(1);
    expect(await adapter.recordFailure('u', 2000)).toBe(2);
    // outside window -> reset to 1
    expect(await adapter.recordFailure('u', 20_000)).toBe(1);
  });

  it('isLocked false for unknown and after reset', async () => {
    const adapter = new InMemoryLockoutStoreAdapter(2, 10, 20);
    expect(await adapter.isLocked('missing')).toBe(false);
    await adapter.recordFailure('u', 1000);
    await adapter.recordFailure('u', 2000);
    expect(await adapter.isLocked('u', 2000)).toBe(true);
    await adapter.reset('u');
    expect(await adapter.isLocked('u', 2000)).toBe(false);
  });

  it('isLocked false after lock expiry', async () => {
    const adapter = new InMemoryLockoutStoreAdapter(2, 10, 5);
    await adapter.recordFailure('u', 1000);
    await adapter.recordFailure('u', 2000);
    expect(await adapter.isLocked('u', 7000)).toBe(false);
  });

  it('uses clock.now when now omitted (Date and number)', async () => {
    const adapterDate = new InMemoryLockoutStoreAdapter({
      maxFailedAttempts: 2,
      windowSeconds: 10,
      lockSeconds: 20,
      clock: { now: () => new Date(1000) },
    });
    expect(await adapterDate.recordFailure('u')).toBe(1);

    const adapterNum = new InMemoryLockoutStoreAdapter({
      maxFailedAttempts: 2,
      windowSeconds: 10,
      lockSeconds: 20,
      clock: { now: () => 2000 },
    });
    expect(await adapterNum.recordFailure('u')).toBe(1);
  });

  it('recordFailure accepts Date now param', async () => {
    const adapter = new InMemoryLockoutStoreAdapter(2, 10, 20);
    expect(await adapter.recordFailure('u', new Date(1000))).toBe(1);
    expect(await adapter.isLocked('u', new Date(2000))).toBe(false);
  });

  it('ignores undefined args and non-matching', async () => {
    const adapter = new InMemoryLockoutStoreAdapter(
      undefined,
      2,
      undefined,
      10,
      20,
    );
    expect(adapter).toBeDefined();
  });

  it('MemoryLockoutStoreAdapter alias', async () => {
    const { MemoryLockoutStoreAdapter } =
      await import('./lockout-store.memory.adapter.js');
    expect(new MemoryLockoutStoreAdapter()).toBeDefined();
  });
});
