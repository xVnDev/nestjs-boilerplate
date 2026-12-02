/**
 * @file In-memory device-token adapter conformance + unit tests.
 */

import { describe, expect, it } from 'vitest';
import { defineDeviceTokenConformance } from '../../../../test/conformance/device-token.conformance.js';
import { InMemoryDeviceTokenAdapter } from './device-token.memory.adapter.js';
import { DeviceFingerprint } from '../domain/value-objects/device-fingerprint.vo.js';

defineDeviceTokenConformance([
  { name: 'InMemory', create: () => new InMemoryDeviceTokenAdapter() },
]);

describe('InMemoryDeviceTokenAdapter', () => {
  it('stores no raw IP or user-agent', async () => {
    const adapter = new InMemoryDeviceTokenAdapter();
    await adapter.register({
      userId: 'u',
      deviceId: 'd',
      fingerprint: DeviceFingerprint.create({
        userAgent: 'RawAgent',
        ip: '203.0.113.5',
        deviceId: 'd',
      }),
    });
    const dump = JSON.stringify(await adapter.findByUser('u'));
    expect(dump).not.toContain('RawAgent');
    expect(dump).not.toContain('203.0.113.5');
  });

  it('revocation is permanent within store lifetime', async () => {
    const adapter = new InMemoryDeviceTokenAdapter();
    await adapter.register({
      userId: 'u',
      deviceId: 'd',
      fingerprint: DeviceFingerprint.create({ deviceId: 'd' }),
    });
    await adapter.revoke('u', 'd');
    // re-registering a revoked device id does not silently reactivate it
    await adapter.register({
      userId: 'u',
      deviceId: 'd',
      fingerprint: DeviceFingerprint.create({ deviceId: 'd' }),
    });
    expect(await adapter.isActive('u', 'd')).toBe(false);
  });

  it('supports an injected clock', async () => {
    let t = 1000;
    const adapter = new InMemoryDeviceTokenAdapter({ now: () => t });
    await adapter.register({
      userId: 'u',
      deviceId: 'd',
      fingerprint: DeviceFingerprint.create({ deviceId: 'd' }),
    });
    expect((await adapter.findByUser('u'))[0].registeredAt).toBe(1000);
    t = 2000;
    await adapter.revoke('u', 'd');
    expect((await adapter.findByUser('u'))[0].revokedAt).toBe(2000);
  });
});

describe('InMemoryDeviceTokenAdapter constructor', () => {
  it('accepts clock as nested option or direct object', async () => {
    const a = new InMemoryDeviceTokenAdapter({ clock: { now: () => 5 } });
    await a.register({
      userId: 'u',
      deviceId: 'd',
      fingerprint: DeviceFingerprint.create({ deviceId: 'd' }),
    });
    expect((await a.findByUser('u'))[0].registeredAt).toBe(5);
    const b = new InMemoryDeviceTokenAdapter({ now: () => 7 });
    await b.register({
      userId: 'u',
      deviceId: 'd',
      fingerprint: DeviceFingerprint.create({ deviceId: 'd' }),
    });
    expect((await b.findByUser('u'))[0].registeredAt).toBe(7);
    // object without clock is ignored
    const c = new InMemoryDeviceTokenAdapter({} as any);
    expect(c).toBeDefined();
  });
});
