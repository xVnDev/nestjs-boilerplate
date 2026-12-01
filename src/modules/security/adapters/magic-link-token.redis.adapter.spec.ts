import { describe, expect, it, vi } from 'vitest';
import { MagicLinkTokenRedisAdapter } from './magic-link-token.redis.adapter.js';
import { MagicLinkPurpose } from '../domain/value-objects/magic-link-token.vo.js';

class FakeKeyv {
  public store = new Map<string, unknown>();
  public throwOn = new Set<string>();

  public async get(key: string): Promise<unknown> {
    if (this.throwOn.has('get')) throw new Error('get');
    return this.store.get(key);
  }

  public async set(
    key: string,
    value: unknown,
    _ttl?: number,
  ): Promise<boolean> {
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

describe('MagicLinkTokenRedisAdapter', () => {
  it('instantiates', () => {
    expect(new MagicLinkTokenRedisAdapter()).toBeDefined();
  });

  it('skips undefined constructor args', () => {
    expect(new MagicLinkTokenRedisAdapter(undefined)).toBeDefined();
  });

  it('accepts a Keyv-like instance', () => {
    expect(new MagicLinkTokenRedisAdapter(new FakeKeyv() as any)).toBeDefined();
  });

  it('accepts options with keyv/namespace/ttlMs', () => {
    const keyv = new FakeKeyv();
    const adapter = new MagicLinkTokenRedisAdapter({
      keyv: keyv as any,
      namespace: 'ns',
      ttlMs: 1234,
    }) as any;
    expect(adapter.namespace).toBe('ns');
    expect(adapter.ttlMs).toBe(1234);
  });

  it('creates a Keyv when redisUrl provided without keyv', () => {
    const adapter = new MagicLinkTokenRedisAdapter({
      redisUrl: 'redis://localhost',
    } as any);
    expect(adapter).toBeDefined();
  });

  it('accepts positional ttl', () => {
    const adapter = new MagicLinkTokenRedisAdapter(
      new FakeKeyv() as any,
      4321,
    ) as any;
    expect(adapter.ttlMs).toBe(4321);
  });

  it('accepts a namespace string', () => {
    const adapter = new MagicLinkTokenRedisAdapter(
      new FakeKeyv() as any,
      'myns',
    ) as any;
    expect(adapter.namespace).toBe('myns');
  });

  it('accepts a redis url string', () => {
    const adapter = new MagicLinkTokenRedisAdapter('redis://localhost');
    expect(adapter).toBeDefined();
  });

  it('issues an opaque token', async () => {
    const adapter = new MagicLinkTokenRedisAdapter(new FakeKeyv() as any);
    const token = await adapter.issue(
      'user@example.test',
      MagicLinkPurpose.Login,
    );
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(16);
  });

  it('finds issued token', async () => {
    const adapter = new MagicLinkTokenRedisAdapter(new FakeKeyv() as any);
    const token = await adapter.issue(
      'user@example.test',
      MagicLinkPurpose.Login,
    );
    const found = await adapter.find(token);
    expect(found).not.toBeNull();
    expect(found?.subject).toBe('user@example.test');
    expect(found?.purpose).toBe(MagicLinkPurpose.Login);
    expect(found?.consumed).toBe(false);
  });

  it('consumes single-use and rejects replay', async () => {
    const adapter = new MagicLinkTokenRedisAdapter(new FakeKeyv() as any);
    const token = await adapter.issue(
      'user2@example.test',
      MagicLinkPurpose.Login,
    );
    const first = await adapter.consume(token);
    expect(first).not.toBeNull();
    expect(first?.consumed).toBe(true);
    const second = await adapter.consume(token);
    expect(second).toBeNull();
  });

  it('find returns null after consume', async () => {
    const adapter = new MagicLinkTokenRedisAdapter(new FakeKeyv() as any);
    const token = await adapter.issue('u@example.test', MagicLinkPurpose.Login);
    await adapter.consume(token);
    expect(await adapter.find(token)).toBeNull();
  });

  it('expires entries', async () => {
    vi.useFakeTimers();
    const adapter = new MagicLinkTokenRedisAdapter(new FakeKeyv() as any, {
      ttlMs: 10,
    });
    const token = await adapter.issue(
      'exp@example.test',
      MagicLinkPurpose.Login,
    );
    vi.advanceTimersByTime(20);
    expect(await adapter.find(token)).toBeNull();
    expect(await adapter.consume(token)).toBeNull();
    vi.useRealTimers();
  });

  it('rejects malformed token', async () => {
    const adapter = new MagicLinkTokenRedisAdapter(new FakeKeyv() as any);
    expect(await adapter.find('nope')).toBeNull();
    expect(await adapter.consume('nope')).toBeNull();
  });

  it('returns null when entry already consumed', async () => {
    const keyv = new FakeKeyv();
    const adapter = new MagicLinkTokenRedisAdapter(keyv as any);
    const token = await adapter.issue('c@example.test', MagicLinkPurpose.Login);
    const raw = (await keyv.get(`nestjs-ddd:magic-link:${token}`)) as any;
    raw.consumed = true;
    await keyv.set(`nestjs-ddd:magic-link:${token}`, raw);
    expect(await adapter.find(token)).toBeNull();
    expect(await adapter.consume(token)).toBeNull();
  });

  it('issue ignores set errors', async () => {
    const keyv = new FakeKeyv();
    keyv.throwOn.add('set');
    const adapter = new MagicLinkTokenRedisAdapter(keyv as any);
    const token = await adapter.issue(
      'err@example.test',
      MagicLinkPurpose.Login,
    );
    expect(typeof token).toBe('string');
  });

  it('find returns null when get throws', async () => {
    const keyv = new FakeKeyv();
    const adapter = new MagicLinkTokenRedisAdapter(keyv as any);
    keyv.throwOn.add('get');
    expect(await adapter.find('any')).toBeNull();
  });

  it('consume returns null when get throws', async () => {
    const keyv = new FakeKeyv();
    const adapter = new MagicLinkTokenRedisAdapter(keyv as any);
    keyv.throwOn.add('get');
    expect(await adapter.consume('any')).toBeNull();
  });

  it('consume ignores delete errors', async () => {
    const keyv = new FakeKeyv();
    const adapter = new MagicLinkTokenRedisAdapter(keyv as any);
    const token = await adapter.issue(
      'del@example.test',
      MagicLinkPurpose.Login,
    );
    keyv.throwOn.add('delete');
    const res = await adapter.consume(token);
    expect(res).not.toBeNull();
  });

  it('find ignores expired entries (no delete)', async () => {
    vi.useFakeTimers();
    const keyv = new FakeKeyv();
    const adapter = new MagicLinkTokenRedisAdapter(keyv as any, { ttlMs: 10 });
    const token = await adapter.issue(
      'exp2@example.test',
      MagicLinkPurpose.Login,
    );
    vi.advanceTimersByTime(20);
    expect(await adapter.find(token)).toBeNull();
    vi.useRealTimers();
  });

  it('supports VerifyEmail purpose', async () => {
    const adapter = new MagicLinkTokenRedisAdapter(new FakeKeyv() as any);
    const token = await adapter.issue(
      've@example.test',
      MagicLinkPurpose.VerifyEmail,
    );
    const found = await adapter.find(token);
    expect(found?.purpose).toBe(MagicLinkPurpose.VerifyEmail);
  });

  it('exports aliases', async () => {
    const mod = await import('./magic-link-token.redis.adapter.js');
    expect(mod.KeyvMagicLinkTokenAdapter).toBeDefined();
    expect(mod.MagicLinkTokenKeyvAdapter).toBeDefined();
  });
});
