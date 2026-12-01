import { describe, expect, it } from 'vitest';
import { TotpMemoryAdapter } from './totp.memory.adapter.js';

describe('TotpMemoryAdapter', () => {
  it('instantiates', () => {
    expect(new TotpMemoryAdapter()).toBeDefined();
  });

  it('is deterministic under fixed clock', async () => {
    const clock = { now: () => 1_700_000_000_000 };
    const a = new TotpMemoryAdapter(1, clock);
    const b = new TotpMemoryAdapter(1, clock);
    const secret = a.generateSecret();
    const { generateSync } = await import('otplib');
    const code1 = generateSync({
      secret,
      epoch: Math.floor(clock.now() / 1000),
    });
    expect(await a.verify(code1, secret)).toBe(true);
    expect(await b.verify(code1, secret)).toBe(true);
  });

  it('accepts options object', () => {
    const clock = { now: () => 1_700_000_000_000 };
    const adapter = new TotpMemoryAdapter({ window: 2, clock, secret: 'ABC' });
    expect(adapter.window).toBe(2);
    expect(adapter.generateSecret()).toBe('ABC');
  });

  it('accepts object with now function', () => {
    const clockFn = () => 1_700_000_000_000;
    const adapter = new TotpMemoryAdapter({ now: clockFn, secret: 'X' });
    expect(adapter.generateSecret()).toBe('X');
  });

  it('accepts separate window and secret string', () => {
    const adapter = new TotpMemoryAdapter(0, 'MYSECRET');
    expect(adapter.window).toBe(0);
    expect(adapter.generateSecret()).toBe('MYSECRET');
  });

  it('skips null/undefined args', () => {
    const adapter = new TotpMemoryAdapter(null as any, undefined as any);
    expect(adapter).toBeDefined();
  });

  it('handles Date clock', async () => {
    const d = new Date(1_700_000_000_000);
    const adapter = new TotpMemoryAdapter({ clock: { now: () => d } });
    const secret = adapter.generateSecret();
    const { generateSync } = await import('otplib');
    const code = generateSync({
      secret,
      epoch: Math.floor(d.getTime() / 1000),
    });
    expect(await adapter.verify(code, secret)).toBe(true);
  });

  it('rejects empty token', async () => {
    const adapter = new TotpMemoryAdapter();
    const secret = adapter.generateSecret();
    expect(await adapter.verify('' as any, secret)).toBe(false);
  });

  it('handles null token', async () => {
    const adapter = new TotpMemoryAdapter();
    const secret = adapter.generateSecret();
    expect(await adapter.verify(null as any, secret)).toBe(false);
  });
});
