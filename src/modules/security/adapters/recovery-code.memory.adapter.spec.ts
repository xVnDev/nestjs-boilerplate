import { describe, expect, it } from 'vitest';
import { RecoveryCodeMemoryAdapter } from './recovery-code.memory.adapter.js';

describe('RecoveryCodeMemoryAdapter', () => {
  it('instantiates', () => {
    expect(new RecoveryCodeMemoryAdapter()).toBeDefined();
  });

  it('skips null and undefined constructor args', () => {
    expect(new RecoveryCodeMemoryAdapter(null, undefined)).toBeDefined();
  });

  it('falls back when given a non-hasher', () => {
    const adapter = new RecoveryCodeMemoryAdapter({} as any);
    expect(adapter).toBeDefined();
  });

  it('covers fallback hasher needsRehash', () => {
    const adapter = new RecoveryCodeMemoryAdapter() as any;
    expect(adapter.hasher.needsRehash('x')).toBe(false);
  });

  it('issues, verifies, consumes and invalidates codes', async () => {
    const adapter = new RecoveryCodeMemoryAdapter();
    const codes = await adapter.issue('u1', 2);
    expect(codes).toHaveLength(2);
    expect(await adapter.verify(codes[0], 'u1')).toBe(true);
    expect(await adapter.consume(codes[0], 'u1')).toBe(true);
    expect(await adapter.consume(codes[0], 'u1')).toBe(false);
    await adapter.invalidate('u1');
    expect(await adapter.verify(codes[1], 'u1')).toBe(false);
  });

  it('uses an injected hasher', async () => {
    const hasher = {
      hash: async (p: string) => `h:${p}`,
      verify: async (p: string, d: string) => d === `h:${p}`,
      needsRehash: () => false,
    };
    const adapter = new RecoveryCodeMemoryAdapter(hasher as any);
    const codes = await adapter.issue('u2', 1);
    expect(await adapter.verify(codes[0], 'u2')).toBe(true);
  });
});
