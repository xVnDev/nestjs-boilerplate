/**
 * @file Unit tests for the DeviceFingerprint value object.
 */

import { describe, expect, it } from 'vitest';
import { DeviceFingerprint } from './device-fingerprint.vo.js';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';

describe('DeviceFingerprint', () => {
  it('is a one-way hash', () => {
    const fp = DeviceFingerprint.create({
      userAgent: 'Mozilla/5.0',
      ip: '203.0.113.7',
      deviceId: 'device-1',
    });
    // SHA-256 hex = 64 lowercase hex chars
    expect(fp.hash).toMatch(/^[0-9a-f]{64}$/);
    // the hash is not reversible to raw inputs
    expect(fp.hash).not.toContain('Mozilla');
    expect(fp.hash).not.toContain('203.0.113.7');
    expect(fp.hash).not.toContain('device-1');
  });

  it('equal inputs produce equal fingerprints', () => {
    const a = DeviceFingerprint.create({
      userAgent: 'Agent',
      ip: '10.0.0.1',
      deviceId: 'd',
    });
    const b = DeviceFingerprint.create({
      userAgent: 'Agent',
      ip: '10.0.0.1',
      deviceId: 'd',
    });
    expect(a.equals(b)).toBe(true);
    expect(a.hash).toBe(b.hash);
  });

  it('different inputs produce different fingerprints', () => {
    const base = { userAgent: 'A', ip: '1.1.1.1', deviceId: 'd' };
    const a = DeviceFingerprint.create(base);
    expect(a.equals(DeviceFingerprint.create({ ...base, ip: '1.1.1.2' }))).toBe(
      false,
    );
    expect(
      a.equals(DeviceFingerprint.create({ ...base, userAgent: 'B' })),
    ).toBe(false);
    expect(a.equals(DeviceFingerprint.create({ ...base, deviceId: 'x' }))).toBe(
      false,
    );
  });

  it('does not expose raw IP or user-agent', () => {
    const fp = DeviceFingerprint.create({
      userAgent: 'SecretAgent',
      ip: '192.0.2.1',
      deviceId: 'd',
    });
    expect(JSON.stringify(fp)).not.toContain('SecretAgent');
    expect(JSON.stringify(fp)).not.toContain('192.0.2.1');
    expect(fp.toJSON()).toEqual({ hash: fp.hash });
  });

  it('rejects a missing deviceId', () => {
    expect(() =>
      DeviceFingerprint.create({ userAgent: 'A', ip: '1', deviceId: '' }),
    ).toThrow(ValidationDomainError);
    expect(() =>
      DeviceFingerprint.create({
        userAgent: 'A',
        ip: '1',
        deviceId: undefined as unknown as string,
      }),
    ).toThrow(ValidationDomainError);
  });

  it('rehydrates from a hash', () => {
    const fp = DeviceFingerprint.create({ deviceId: 'd' });
    const copy = DeviceFingerprint.fromHash(fp.hash);
    expect(copy.equals(fp)).toBe(true);
    expect(() => DeviceFingerprint.fromHash('')).toThrow(ValidationDomainError);
  });

  it('treats absent user-agent and IP as empty', () => {
    const a = DeviceFingerprint.create({ deviceId: 'd' });
    const b = DeviceFingerprint.create({
      userAgent: null,
      ip: null,
      deviceId: 'd',
    });
    expect(a.equals(b)).toBe(true);
  });
});

describe('DeviceFingerprint extras', () => {
  it('rejects null/non-object input', () => {
    expect(() =>
      DeviceFingerprint.create(null as unknown as { deviceId: string }),
    ).toThrow(ValidationDomainError);
  });

  it('exposes value alias and toString', () => {
    const fp = DeviceFingerprint.create({ deviceId: 'd' });
    expect(fp.value).toBe(fp.hash);
    expect(fp.toString()).toBe(fp.hash);
    expect(`${fp}`).toBe(fp.hash);
  });
});
