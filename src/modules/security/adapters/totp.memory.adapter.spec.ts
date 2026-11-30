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
    const code1 = (await import('otplib')).generateSync({
      secret,
      epoch: Math.floor(clock.now() / 1000),
    });
    expect(await a.verify(code1, secret)).toBe(true);
    expect(await b.verify(code1, secret)).toBe(true);
  });
});