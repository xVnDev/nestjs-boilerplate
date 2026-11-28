import { describe, expect, it, vi } from 'vitest';
import { KeyvTokenBlacklistAdapter } from './keyv-token-blacklist.adapter.js';

describe('KeyvTokenBlacklistAdapter', () => {
  it('prefixes keys, derives TTL from expiresAt and delegates has/delete', async () => {
    const keyv = {
      get: vi.fn(async () => 'v'),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
      has: vi.fn(async () => true),
    };
    const adapter = new KeyvTokenBlacklistAdapter(keyv as never);
    const expiresAt = new Date(Date.now() + 5000);

    await adapter.add('jti-1', expiresAt);
    expect(keyv.set).toHaveBeenCalledWith(
      'nestjs-ddd:blacklist:jti-1',
      true,
      expect.any(Number),
    );
    const ttl = (
      keyv.set.mock.calls[0] as unknown as [unknown, unknown, number]
    )[2];
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(5000);

    expect(await adapter.has('jti-1')).toBe(true);
    expect(keyv.has).toHaveBeenCalledWith('nestjs-ddd:blacklist:jti-1');

    await adapter.delete('jti-1');
    expect(keyv.delete).toHaveBeenCalledWith('nestjs-ddd:blacklist:jti-1');
  });

  it('falls back to get for has when keyv has no has method', async () => {
    const keyv = {
      get: vi.fn(async () => undefined),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new KeyvTokenBlacklistAdapter(keyv as never);
    expect(await adapter.has('missing')).toBe(false);
  });

  it('supports options construction', async () => {
    const keyv = {
      get: vi.fn(async () => null),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new KeyvTokenBlacklistAdapter({
      keyv,
      namespace: 'ns:blacklist',
    });
    await adapter.add('k', new Date(Date.now() + 1000));
    expect(keyv.set).toHaveBeenCalledWith(
      'ns:blacklist:k',
      true,
      expect.any(Number),
    );
  });
  it('constructs from redisUrl option', () => {
    const adapter = new KeyvTokenBlacklistAdapter({
      redisUrl: 'redis://localhost:6379',
    });
    expect(adapter).toBeInstanceOf(KeyvTokenBlacklistAdapter);
  });

  it('constructs with defaults when no keyv or redisUrl is provided', () => {
    const adapter = new KeyvTokenBlacklistAdapter();
    expect(adapter).toBeInstanceOf(KeyvTokenBlacklistAdapter);
  });

  it('constructs with a namespace positional argument', () => {
    const keyv = {
      get: vi.fn(async () => null),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new KeyvTokenBlacklistAdapter(
      keyv as never,
      'positional:ns',
    );
    expect(adapter).toBeInstanceOf(KeyvTokenBlacklistAdapter);
  });
  it('constructs from null options', () => {
    const adapter = new KeyvTokenBlacklistAdapter(null as never);
    expect(adapter).toBeInstanceOf(KeyvTokenBlacklistAdapter);
  });

  it('falls back to get returning a present value', async () => {
    const keyv = {
      get: vi.fn(async () => 'present'),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new KeyvTokenBlacklistAdapter(keyv as never);
    expect(await adapter.has('jti')).toBe(true);
  });

  it('falls back to get returning null', async () => {
    const keyv = {
      get: vi.fn(async () => null),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new KeyvTokenBlacklistAdapter(keyv as never);
    expect(await adapter.has('jti')).toBe(false);
  });
});
