/**
 * @file Unit tests for the Redis password reset token adapter.
 */

import { describe, expect, it, vi } from 'vitest';
import Keyv from 'keyv';
import { RedisPasswordResetTokenAdapter } from './redis-password-reset-token.adapter.js';

describe('RedisPasswordResetTokenAdapter', () => {
  it('constructs from a keyv instance and namespace positional', async () => {
    const keyv = {
      get: vi.fn(async () => 'user-1'),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
      has: vi.fn(async () => true),
    };
    const adapter = new RedisPasswordResetTokenAdapter(keyv as never, 'ns:pos');
    const token = await adapter.issue('user-1', 60);
    expect(keyv.set).toHaveBeenCalledWith(
      expect.stringMatching(/^ns:pos:/),
      'user-1',
      60000,
    );
    expect(await adapter.consume(token)).toBe('user-1');
  });

  it('constructs from options with keyv', async () => {
    const keyv = {
      get: vi.fn(async () => 'user-1'),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisPasswordResetTokenAdapter({
      keyv: keyv as never,
      namespace: 'ns:opt',
    });
    await adapter.issue('user-1', 10);
    expect(keyv.set).toHaveBeenCalledWith(
      expect.stringMatching(/^ns:opt:/),
      'user-1',
      10000,
    );
  });

  it('constructs from redisUrl option', () => {
    const adapter = new RedisPasswordResetTokenAdapter({
      redisUrl: 'redis://localhost:6379',
    });
    expect(adapter).toBeInstanceOf(RedisPasswordResetTokenAdapter);
  });

  it('constructs with defaults when no args', () => {
    const adapter = new RedisPasswordResetTokenAdapter();
    expect(adapter).toBeInstanceOf(RedisPasswordResetTokenAdapter);
  });

  it('constructs from null options', () => {
    const adapter = new RedisPasswordResetTokenAdapter(null as never);
    expect(adapter).toBeInstanceOf(RedisPasswordResetTokenAdapter);
  });

  it('constructs with default Keyv when no keyv/redisUrl', () => {
    const adapter = new RedisPasswordResetTokenAdapter({});
    expect(adapter).toBeInstanceOf(RedisPasswordResetTokenAdapter);
  });

  it('issues with finite ttl', async () => {
    const keyv = {
      get: vi.fn(async () => undefined),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisPasswordResetTokenAdapter(keyv as never);
    const token = await adapter.issue('user-1', 5);
    expect(token.length).toBeGreaterThan(0);
    const ttl = (
      keyv.set.mock.calls[0] as unknown as [unknown, unknown, number]
    )[2];
    expect(ttl).toBe(5000);
  });

  it('issues with non-finite ttl as zero', async () => {
    const keyv = {
      get: vi.fn(async () => undefined),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisPasswordResetTokenAdapter(keyv as never);
    await adapter.issue('user-1', NaN);
    const ttl = (
      keyv.set.mock.calls[0] as unknown as [unknown, unknown, number]
    )[2];
    expect(ttl).toBe(0);
  });

  it('issues with negative ttl clamps to zero', async () => {
    const keyv = {
      get: vi.fn(async () => undefined),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisPasswordResetTokenAdapter(keyv as never);
    await adapter.issue('user-1', -5);
    const ttl = (
      keyv.set.mock.calls[0] as unknown as [unknown, unknown, number]
    )[2];
    expect(ttl).toBe(0);
  });

  it('consume returns null when has returns false and get undefined', async () => {
    const keyv = {
      get: vi.fn(async () => undefined),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
      has: vi.fn(async () => false),
    };
    const adapter = new RedisPasswordResetTokenAdapter(keyv as never);
    expect(await adapter.consume('tok')).toBeNull();
    expect(keyv.delete).not.toHaveBeenCalled();
  });

  it('consume returns value when has returns false but get present', async () => {
    const keyv = {
      get: vi.fn(async () => 'user-1'),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
      has: vi.fn(async () => false),
    };
    const adapter = new RedisPasswordResetTokenAdapter(keyv as never);
    expect(await adapter.consume('tok')).toBe('user-1');
    expect(keyv.delete).toHaveBeenCalled();
  });

  it('consume uses has true path', async () => {
    const keyv = {
      get: vi.fn(async () => 'user-2'),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
      has: vi.fn(async () => true),
    };
    const adapter = new RedisPasswordResetTokenAdapter(keyv as never);
    expect(await adapter.consume('tok')).toBe('user-2');
  });

  it('consume without has method', async () => {
    const keyv = {
      get: vi.fn(async () => 'user-3'),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisPasswordResetTokenAdapter(keyv as never);
    expect(await adapter.consume('tok')).toBe('user-3');
  });

  it('consume returns null for null/undefined value', async () => {
    const keyv = {
      get: vi.fn(async () => null),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisPasswordResetTokenAdapter(keyv as never);
    expect(await adapter.consume('tok')).toBeNull();
    expect(keyv.delete).not.toHaveBeenCalled();

    const keyv2 = {
      get: vi.fn(async () => undefined),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter2 = new RedisPasswordResetTokenAdapter(keyv2 as never);
    expect(await adapter2.consume('tok')).toBeNull();
  });

  it('consume converts non-string value', async () => {
    const keyv = {
      get: vi.fn(async () => 42),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisPasswordResetTokenAdapter(keyv as never);
    expect(await adapter.consume('tok')).toBe('42');
  });

  it('consume deletes key on success', async () => {
    const keyv = {
      get: vi.fn(async () => 'user-1'),
      set: vi.fn(async () => true),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisPasswordResetTokenAdapter(keyv as never);
    await adapter.consume('tok');
    expect(keyv.delete).toHaveBeenCalledWith(expect.stringContaining('tok'));
  });

  it('works with real Keyv instance', async () => {
    const adapter = new RedisPasswordResetTokenAdapter(new Keyv());
    const token = await adapter.issue('user-1', 60);
    expect(await adapter.consume(token)).toBe('user-1');
    expect(await adapter.consume(token)).toBeNull();
  });

  it('alias export works', async () => {
    const { KeyvPasswordResetTokenAdapter } =
      await import('./redis-password-reset-token.adapter.js');
    expect(KeyvPasswordResetTokenAdapter).toBe(RedisPasswordResetTokenAdapter);
  });
});
