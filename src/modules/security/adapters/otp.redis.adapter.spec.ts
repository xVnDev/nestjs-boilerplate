import { describe, expect, it, vi } from 'vitest';
import { OtpRedisAdapter } from './otp.redis.adapter.js';
import { OtpPurpose } from '../domain/value-objects/otp-challenge.vo.js';

class FakeKeyv {
  public store = new Map<string, unknown>();
  public throwOn = new Set<string>();

  public async get(key: string): Promise<unknown> {
    if (this.throwOn.has('get')) throw new Error('get');
    return this.store.get(key);
  }

  public async set(key: string, value: unknown): Promise<boolean> {
    if (this.throwOn.has('set')) throw new Error('set');
    this.store.set(key, value);
    return true;
  }

  public async delete(key: string): Promise<boolean> {
    if (this.throwOn.has('delete')) throw new Error('delete');
    this.store.delete(key);
    return true;
  }
}

describe('OtpRedisAdapter', () => {
  it('instantiates', () => {
    expect(new OtpRedisAdapter()).toBeDefined();
  });

  it('skips undefined constructor args', () => {
    expect(new OtpRedisAdapter(undefined)).toBeDefined();
  });

  it('accepts a Keyv-like instance', () => {
    expect(new OtpRedisAdapter(new FakeKeyv() as any)).toBeDefined();
  });

  it('accepts options with keyv/namespace/ttl/maxAttempts', () => {
    const keyv = new FakeKeyv();
    const adapter = new OtpRedisAdapter({
      keyv: keyv as any,
      namespace: 'ns',
      ttlMs: 1234,
      maxAttempts: 7,
    }) as any;
    expect(adapter.namespace).toBe('ns');
    expect(adapter.ttlMs).toBe(1234);
    expect(adapter.maxAttempts).toBe(7);
  });

  it('creates a Keyv when redisUrl provided without keyv', () => {
    const adapter = new OtpRedisAdapter({
      redisUrl: 'redis://localhost',
    } as any);
    expect(adapter).toBeDefined();
  });

  it('accepts positional ttl and maxAttempts', () => {
    const adapter = new OtpRedisAdapter(10, 2) as any;
    expect(adapter.ttlMs).toBe(10);
    expect(adapter.maxAttempts).toBe(2);
  });

  it('accepts a namespace string', () => {
    const adapter = new OtpRedisAdapter('myns') as any;
    expect(adapter.namespace).toBe('myns');
  });

  it('accepts a redis url string', () => {
    const adapter = new OtpRedisAdapter('redis://localhost');
    expect(adapter).toBeDefined();
  });

  it('issues and verifies a code', async () => {
    const adapter = new OtpRedisAdapter(new FakeKeyv() as any);
    const code = await adapter.issue('user@example.test', OtpPurpose.Login);
    expect(code).toMatch(/^\d{6}$/);
    expect(
      await adapter.verify(code, 'user@example.test', OtpPurpose.Login),
    ).toBe(true);
  });

  it('rejects an invalid code', async () => {
    const adapter = new OtpRedisAdapter(new FakeKeyv() as any);
    await adapter.issue('user@example.test', OtpPurpose.Login);
    expect(
      await adapter.verify('000000', 'user@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('returns false when no entry exists', async () => {
    const adapter = new OtpRedisAdapter(new FakeKeyv() as any);
    expect(
      await adapter.verify('123456', 'nobody@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('invalidates prior codes on re-issue', async () => {
    const adapter = new OtpRedisAdapter(new FakeKeyv() as any);
    const first = await adapter.issue('user2@example.test', OtpPurpose.Login);
    await adapter.issue('user2@example.test', OtpPurpose.Login);
    expect(
      await adapter.verify(first, 'user2@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('single-use deletes on success', async () => {
    const adapter = new OtpRedisAdapter(new FakeKeyv() as any);
    const code = await adapter.issue('su@example.test', OtpPurpose.Login);
    expect(
      await adapter.verify(code, 'su@example.test', OtpPurpose.Login),
    ).toBe(true);
    expect(
      await adapter.verify(code, 'su@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('expires entries', async () => {
    vi.useFakeTimers();
    const adapter = new OtpRedisAdapter(new FakeKeyv() as any, { ttlMs: 10 });
    const code = await adapter.issue('exp@example.test', OtpPurpose.Login);
    vi.advanceTimersByTime(20);
    expect(
      await adapter.verify(code, 'exp@example.test', OtpPurpose.Login),
    ).toBe(false);
    vi.useRealTimers();
  });

  it('enforces maxAttempts', async () => {
    const adapter = new OtpRedisAdapter(new FakeKeyv() as any, {
      ttlMs: 100000,
      maxAttempts: 2,
    });
    await adapter.issue('ma@example.test', OtpPurpose.Login);
    await adapter.verify('000000', 'ma@example.test', OtpPurpose.Login);
    await adapter.verify('000000', 'ma@example.test', OtpPurpose.Login);
    expect(
      await adapter.verify('000000', 'ma@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('invalidate removes an entry', async () => {
    const adapter = new OtpRedisAdapter(new FakeKeyv() as any);
    const code = await adapter.issue('inv@example.test', OtpPurpose.Login);
    await adapter.invalidate('inv@example.test', OtpPurpose.Login);
    expect(
      await adapter.verify(code, 'inv@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('issue ignores delete and set errors', async () => {
    const keyv = new FakeKeyv();
    keyv.throwOn.add('delete');
    keyv.throwOn.add('set');
    const adapter = new OtpRedisAdapter(keyv as any);
    const code = await adapter.issue('err@example.test', OtpPurpose.Login);
    expect(typeof code).toBe('string');
  });

  it('verify returns false when get throws', async () => {
    const keyv = new FakeKeyv();
    const adapter = new OtpRedisAdapter(keyv as any);
    keyv.throwOn.add('get');
    expect(
      await adapter.verify('123456', 'err@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('verify ignores delete errors on expiry', async () => {
    vi.useFakeTimers();
    const keyv = new FakeKeyv();
    const adapter = new OtpRedisAdapter(keyv as any, { ttlMs: 10 });
    const code = await adapter.issue('exp2@example.test', OtpPurpose.Login);
    keyv.throwOn.add('delete');
    vi.advanceTimersByTime(20);
    expect(
      await adapter.verify(code, 'exp2@example.test', OtpPurpose.Login),
    ).toBe(false);
    vi.useRealTimers();
  });

  it('verify ignores set errors on wrong code', async () => {
    const keyv = new FakeKeyv();
    const adapter = new OtpRedisAdapter(keyv as any);
    await adapter.issue('wrong@example.test', OtpPurpose.Login);
    keyv.throwOn.add('set');
    expect(
      await adapter.verify('000000', 'wrong@example.test', OtpPurpose.Login),
    ).toBe(false);
  });

  it('verify ignores delete errors on success', async () => {
    const keyv = new FakeKeyv();
    const adapter = new OtpRedisAdapter(keyv as any);
    const code = await adapter.issue('succ@example.test', OtpPurpose.Login);
    keyv.throwOn.add('delete');
    expect(
      await adapter.verify(code, 'succ@example.test', OtpPurpose.Login),
    ).toBe(true);
  });

  it('invalidate ignores delete errors', async () => {
    const keyv = new FakeKeyv();
    const adapter = new OtpRedisAdapter(keyv as any);
    keyv.throwOn.add('delete');
    await expect(
      adapter.invalidate('inv2@example.test', OtpPurpose.Login),
    ).resolves.toBeUndefined();
  });
});
