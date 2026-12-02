/**
 * @file Redis/Keyv device-token adapter conformance + unit tests.
 */

import { describe, expect, it, vi } from 'vitest';
import Keyv from 'keyv';
import { defineDeviceTokenConformance } from '../../../../test/conformance/device-token.conformance.js';
import { RedisDeviceTokenAdapter } from './device-token.redis.adapter.js';
import { DeviceFingerprint } from '../domain/value-objects/device-fingerprint.vo.js';

defineDeviceTokenConformance([
  { name: 'Redis', create: () => new RedisDeviceTokenAdapter(new Keyv()) },
]);

describe('RedisDeviceTokenAdapter', () => {
  it('persists revocation via TTL-backed record', async () => {
    const set = vi.fn();
    const store = new Map<string, unknown>();
    const keyv = {
      get: vi.fn(async (k: string) => store.get(k) ?? null),
      set: vi.fn(async (k: string, v: unknown, ttl?: number) => {
        set(k, v, ttl);
        store.set(k, v);
      }),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisDeviceTokenAdapter(keyv, { ttlSeconds: 60 });
    await adapter.register({
      userId: 'u',
      deviceId: 'd',
      fingerprint: DeviceFingerprint.create({ deviceId: 'd' }),
    });
    expect(await adapter.isActive('u', 'd')).toBe(true);
    await adapter.revoke('u', 'd');
    expect(await adapter.isActive('u', 'd')).toBe(false);
    // every write carries a TTL
    for (const call of keyv.set.mock.calls) {
      expect(call[2]).toBe(60_000);
    }
    // hashed keys only: no raw user id / device id in any key
    for (const call of keyv.set.mock.calls) {
      expect(String(call[0])).not.toContain('u:d');
    }
  });

  it('never stores raw IP or user-agent', async () => {
    const writes: unknown[] = [];
    const store = new Map<string, unknown>();
    const keyv = {
      get: vi.fn(async (k: string) => store.get(k) ?? null),
      set: vi.fn(async (k: string, v: unknown) => {
        writes.push({ k, v });
        store.set(k, v);
      }),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisDeviceTokenAdapter(keyv);
    await adapter.register({
      userId: 'secret-user',
      deviceId: 'secret-device',
      fingerprint: DeviceFingerprint.create({
        userAgent: 'RawAgent',
        ip: '203.0.113.9',
        deviceId: 'secret-device',
      }),
    });
    const dump = JSON.stringify(writes);
    expect(dump).not.toContain('RawAgent');
    expect(dump).not.toContain('203.0.113.9');
    // storage keys hashed; raw secrets not present in keys
    for (const w of writes as Array<{ k: string }>) {
      expect(w.k).not.toContain('secret-user');
      expect(w.k).not.toContain('secret-device');
    }
  });

  it('fails closed (isActive=false) on backend error', async () => {
    const keyv = {
      get: vi.fn(async () => {
        throw new Error('backend down');
      }),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisDeviceTokenAdapter(keyv);
    expect(await adapter.isActive('u', 'd')).toBe(false);
    expect(await adapter.findByUser('u')).toEqual([]);
  });

  it('register propagates backend error', async () => {
    const keyv = {
      get: vi.fn(async () => null),
      set: vi.fn(async () => {
        throw new Error('write failed');
      }),
      delete: vi.fn(async () => true),
    };
    const adapter = new RedisDeviceTokenAdapter(keyv);
    await expect(
      adapter.register({
        userId: 'u',
        deviceId: 'd',
        fingerprint: DeviceFingerprint.create({ deviceId: 'd' }),
      }),
    ).rejects.toThrow('write failed');
  });
});
