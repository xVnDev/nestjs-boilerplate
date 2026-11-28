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
    const ttl = keyv.set.mock.calls[0][2] as number;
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
    expect(keyv.set).toHaveBeenCalledWith('ns:blacklist:k', true, expect.any(Number));
  });
});
