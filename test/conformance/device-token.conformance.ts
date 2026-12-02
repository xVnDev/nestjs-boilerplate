/**
 * @file Device-token port conformance suite.
 *
 * A single shared spec body executed unchanged against every adapter
 * (in-memory fallback and Redis-backed alike). Mirrors the
 * `definePortConformance` harness used across the codebase.
 */

import { expect, it } from 'vitest';
import { definePortConformance } from '../../src/modules/shared/testing/conformance.js';
import type { PortAdapterEntry } from '../../src/modules/shared/testing/conformance.js';
import type { DeviceTokenPort } from '../../src/modules/security/domain/ports/device-token.port.js';
import { DeviceFingerprint } from '../../src/modules/security/domain/value-objects/device-fingerprint.vo.js';

function fingerprintFor(deviceId: string): DeviceFingerprint {
  return DeviceFingerprint.create({
    userAgent: 'conformance-agent',
    ip: '203.0.113.7',
    deviceId,
  });
}

/**
 * Registers the shared conformance suite for a list of adapters.
 *
 * @param adapters - Named adapter factories producing fresh instances.
 */
export function defineDeviceTokenConformance(
  adapters: ReadonlyArray<PortAdapterEntry<DeviceTokenPort>>,
): void {
  definePortConformance<DeviceTokenPort>(
    'DeviceToken',
    adapters,
    (getAdapter) => {
      it('register → active → revoke → inactive lifecycle', async () => {
        const adapter = getAdapter();
        const registered = await adapter.register({
          userId: 'user-1',
          deviceId: 'device-1',
          fingerprint: fingerprintFor('device-1'),
        });
        expect(registered.id).toBe('device-1');
        expect(registered.userId).toBe('user-1');
        expect(await adapter.isActive('user-1', 'device-1')).toBe(true);

        expect(await adapter.revoke('user-1', 'device-1')).toBe(true);
        expect(await adapter.isActive('user-1', 'device-1')).toBe(false);
      });

      it('revoked device stays inactive', async () => {
        const adapter = getAdapter();
        await adapter.register({
          userId: 'user-1',
          deviceId: 'device-1',
          fingerprint: fingerprintFor('device-1'),
        });
        await adapter.revoke('user-1', 'device-1');
        expect(await adapter.isActive('user-1', 'device-1')).toBe(false);
        // revoking again is a no-op that still reports not-active
        await adapter.revoke('user-1', 'device-1');
        expect(await adapter.isActive('user-1', 'device-1')).toBe(false);
      });

      it('isolates devices per user', async () => {
        const adapter = getAdapter();
        await adapter.register({
          userId: 'user-1',
          deviceId: 'shared-id',
          fingerprint: fingerprintFor('shared-id'),
        });
        expect(await adapter.isActive('user-1', 'shared-id')).toBe(true);
        expect(await adapter.isActive('user-2', 'shared-id')).toBe(false);
        expect(await adapter.revoke('user-2', 'shared-id')).toBe(false);
        expect(await adapter.isActive('user-1', 'shared-id')).toBe(true);
      });

      it('findByUser returns only that user’s devices', async () => {
        const adapter = getAdapter();
        await adapter.register({
          userId: 'user-1',
          deviceId: 'd1',
          fingerprint: fingerprintFor('d1'),
        });
        await adapter.register({
          userId: 'user-1',
          deviceId: 'd2',
          fingerprint: fingerprintFor('d2'),
        });
        await adapter.register({
          userId: 'user-2',
          deviceId: 'd3',
          fingerprint: fingerprintFor('d3'),
        });
        const user1 = await adapter.findByUser('user-1');
        expect(user1.map((d) => d.id).sort()).toEqual(['d1', 'd2']);
        expect((await adapter.findByUser('user-2')).map((d) => d.id)).toEqual([
          'd3',
        ]);
      });

      it('missing-user negative path: empty list, inactive, no revoke', async () => {
        const adapter = getAdapter();
        expect(await adapter.findByUser('nobody')).toEqual([]);
        expect(await adapter.isActive('nobody', 'device-1')).toBe(false);
        expect(await adapter.revoke('nobody', 'device-1')).toBe(false);
      });

      it('unknown device id is inactive', async () => {
        const adapter = getAdapter();
        await adapter.register({
          userId: 'user-1',
          deviceId: 'device-1',
          fingerprint: fingerprintFor('device-1'),
        });
        expect(await adapter.isActive('user-1', 'unknown')).toBe(false);
      });

      it('never exposes raw IP or user-agent', async () => {
        const adapter = getAdapter();
        const registered = await adapter.register({
          userId: 'user-1',
          deviceId: 'device-1',
          fingerprint: DeviceFingerprint.create({
            userAgent: 'SECRET-AGENT',
            ip: '198.51.100.99',
            deviceId: 'device-1',
          }),
        });
        const serialized = JSON.stringify(registered);
        expect(serialized).not.toContain('SECRET-AGENT');
        expect(serialized).not.toContain('198.51.100.99');
        const listed = await adapter.findByUser('user-1');
        const listedJson = JSON.stringify(listed);
        expect(listedJson).not.toContain('SECRET-AGENT');
        expect(listedJson).not.toContain('198.51.100.99');
      });
    },
  );
}

export const defineDeviceTokenPortConformance = defineDeviceTokenConformance;
