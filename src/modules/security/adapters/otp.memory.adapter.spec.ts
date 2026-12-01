import { describe, expect, it } from 'vitest';
import { OtpMemoryAdapter } from './otp.memory.adapter.js';
import { OtpPurpose } from '../domain/value-objects/otp-challenge.vo.js';

describe('OtpMemoryAdapter', () => {
  it('instantiates', () => {
    expect(new OtpMemoryAdapter()).toBeDefined();
  });

  it('skips null and undefined constructor args', () => {
    expect(new OtpMemoryAdapter(null, undefined)).toBeDefined();
  });

  it('ignores unknown constructor arg types', () => {
    expect(new OtpMemoryAdapter('foo' as any, true as any)).toBeDefined();
  });

  it('sets ttlMs from a number greater than 1000', () => {
    const adapter = new OtpMemoryAdapter(2000) as any;
    expect(adapter.ttlMs).toBe(2000);
  });

  it('sets maxAttempts from a number not greater than 1000', () => {
    const adapter = new OtpMemoryAdapter(3) as any;
    expect(adapter.maxAttempts).toBe(3);
  });

  it('parses two numbers in order', () => {
    const a = new OtpMemoryAdapter(2000, 3) as any;
    expect(a.ttlMs).toBe(2000);
    expect(a.maxAttempts).toBe(3);

    const b = new OtpMemoryAdapter(3, 2000) as any;
    // first sets maxAttempts, second sets ttlMs (ttlMs still default)
    expect(b.maxAttempts).toBe(3);
    expect(b.ttlMs).toBe(2000);
  });

  it('parses object options including ttl and clock', () => {
    let now = 5000;
    const clock = { now: () => now };
    const adapter = new OtpMemoryAdapter({
      ttlMs: 1234,
      maxAttempts: 7,
      clock,
    }) as any;
    expect(adapter.ttlMs).toBe(1234);
    expect(adapter.maxAttempts).toBe(7);

    const adapter2 = new OtpMemoryAdapter({ ttl: 4321, maxAttempts: 2 }) as any;
    expect(adapter2.ttlMs).toBe(4321);
    expect(adapter2.maxAttempts).toBe(2);
  });

  it('uses an object with a now function as clock', () => {
    let now = 1000;
    const adapter = new OtpMemoryAdapter({ now: () => now }) as any;
    expect(adapter.clock).toBeDefined();
    now = 2000;
    expect(adapter.now()).toBe(2000);
  });

  it('uses a nested clock object', () => {
    const clock = { now: () => 42 };
    const adapter = new OtpMemoryAdapter({ clock }) as any;
    expect(adapter.now()).toBe(42);
  });

  it('handles a clock returning a Date', async () => {
    const date = new Date(1_000_000);
    const adapter = new OtpMemoryAdapter({ clock: { now: () => date } });
    const code = await adapter.issue('u', OtpPurpose.Login);
    expect(typeof code).toBe('string');
    const ok = await adapter.verify(code, 'u', OtpPurpose.Login);
    expect(ok).toBe(true);
  });

  it('issues a 6 digit code', async () => {
    const adapter = new OtpMemoryAdapter();
    const code = await adapter.issue('user@example.test', OtpPurpose.Login);
    expect(code).toMatch(/^\d{6}$/);
  });

  it('verifies the issued code', async () => {
    const adapter = new OtpMemoryAdapter();
    const code = await adapter.issue('user@example.test', OtpPurpose.Login);
    expect(
      await adapter.verify(code, 'user@example.test', OtpPurpose.Login),
    ).toBe(true);
  });

  it('rejects an invalid code', async () => {
    const adapter = new OtpMemoryAdapter();
    await adapter.issue('user@example.test', OtpPurpose.Login);
    expect(
      await adapter.verify('000000', 'user@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('returns false when no entry exists', async () => {
    const adapter = new OtpMemoryAdapter();
    expect(
      await adapter.verify('123456', 'nobody@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('invalidates prior codes on re-issue', async () => {
    const adapter = new OtpMemoryAdapter();
    const first = await adapter.issue('user2@example.test', OtpPurpose.Login);
    await adapter.issue('user2@example.test', OtpPurpose.Login);
    expect(
      await adapter.verify(first, 'user2@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('expires entries based on clock', async () => {
    let now = 1000;
    const adapter = new OtpMemoryAdapter({
      ttlMs: 10,
      maxAttempts: 5,
      clock: { now: () => now },
    });
    const code = await adapter.issue('exp@example.test', OtpPurpose.Login);
    now = 1000 + 20;
    expect(
      await adapter.verify(code, 'exp@example.test', OtpPurpose.Login),
    ).toBe(false);
    // expired entry removed
    expect(
      await adapter.verify(code, 'exp@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('enforces maxAttempts', async () => {
    const adapter = new OtpMemoryAdapter({ ttlMs: 100000, maxAttempts: 2 });
    await adapter.issue('ma@example.test', OtpPurpose.Login);
    await adapter.verify('000000', 'ma@example.test', OtpPurpose.Login);
    await adapter.verify('000000', 'ma@example.test', OtpPurpose.Login);
    // third attempt blocked
    expect(
      await adapter.verify('000000', 'ma@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('single-use deletes on success', async () => {
    const adapter = new OtpMemoryAdapter();
    const code = await adapter.issue('su@example.test', OtpPurpose.Login);
    expect(
      await adapter.verify(code, 'su@example.test', OtpPurpose.Login),
    ).toBe(true);
    expect(
      await adapter.verify(code, 'su@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('invalidate removes an entry', async () => {
    const adapter = new OtpMemoryAdapter();
    const code = await adapter.issue('inv@example.test', OtpPurpose.Login);
    await adapter.invalidate('inv@example.test', OtpPurpose.Login);
    expect(
      await adapter.verify(code, 'inv@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('handles subject hashing case/whitespace', async () => {
    const adapter = new OtpMemoryAdapter();
    const code = await adapter.issue('  User@Example.Test  ', OtpPurpose.Login);
    expect(
      await adapter.verify(code, 'user@example.test', OtpPurpose.Login),
    ).toBe(true);
  });
});
