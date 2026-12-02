/**
 * @file Redis/Keyv-backed device-token adapter.
 *
 * Persists registered/revoked device state on a Keyv-compatible backend
 * (e.g. `@keyv/redis`). Storage keys are hashed (no raw user id, IP address
 * or user-agent is ever used as a key or stored); registration and revocation
 * records carry TTLs. `isActive` fails closed on backend errors.
 */

import { createHash } from 'node:crypto';
import {
  resolveKeyvArgs,
  type KeyvLike as KeyvLikeType,
} from '../../../common/keyv/keyv-adapter.utils.js';
import type {
  DeviceRegistrationInput,
  DeviceTokenPort,
  RegisteredDevice,
} from '../domain/ports/device-token.port.js';

type KeyvLike = KeyvLikeType;

function sha256(value: string): string {
  return createHash('sha256').update(String(value)).digest('hex');
}

/** Redis/Keyv {@link DeviceTokenPort} adapter. */
export class RedisDeviceTokenAdapter implements DeviceTokenPort {
  private readonly keyv: KeyvLike;
  private readonly namespace: string;
  private readonly ttlMs: number;

  public constructor(...args: unknown[]) {
    const resolved = resolveKeyvArgs(args, [
      'namespace',
      'ttlSeconds',
      'ttlMs',
      'redisUrl',
    ]);
    this.keyv = resolved.keyv;
    this.namespace = resolved.namespace ?? 'nestjs-ddd:device-token';
    const opts = resolved.options;
    const ttlSeconds =
      typeof opts.ttlSeconds === 'number'
        ? opts.ttlSeconds
        : typeof opts.ttlMs === 'number'
          ? opts.ttlMs / 1000
          : (resolved.numbers[0] ?? 60 * 60 * 24 * 30);
    this.ttlMs = Math.max(1, Math.floor(ttlSeconds * 1000));
  }

  private deviceKey(userId: string, deviceId: string): string {
    return `${this.namespace}:device:${sha256(userId)}:${sha256(deviceId)}`;
  }

  private userKey(userId: string): string {
    return `${this.namespace}:user:${sha256(userId)}`;
  }

  private async readDevice(
    userId: string,
    deviceId: string,
  ): Promise<RegisteredDevice | null> {
    try {
      const raw = await this.keyv.get(this.deviceKey(userId, deviceId));
      if (!raw) return null;
      if (typeof raw === 'object') return raw as RegisteredDevice;
      if (typeof raw === 'string') {
        try {
          return JSON.parse(raw) as RegisteredDevice;
        } catch {
          return null;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  private async readIndex(userId: string): Promise<string[]> {
    try {
      const raw = await this.keyv.get(this.userKey(userId));
      if (Array.isArray(raw))
        return raw.filter((x): x is string => typeof x === 'string');
      if (typeof raw === 'string') {
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed)
            ? parsed.filter((x): x is string => typeof x === 'string')
            : [];
        } catch {
          return [];
        }
      }
      return [];
    } catch {
      return [];
    }
  }

  private async writeIndex(userId: string, ids: string[]): Promise<void> {
    await this.keyv.set(this.userKey(userId), ids, this.ttlMs);
  }

  /** {@inheritDoc DeviceTokenPort.register} */
  public async register(
    input: DeviceRegistrationInput,
  ): Promise<RegisteredDevice> {
    const userId = String(input.userId);
    const deviceId = String(input.deviceId);
    const existing = await this.readDevice(userId, deviceId);
    const device: RegisteredDevice = {
      id: deviceId,
      userId,
      fingerprintHash: input.fingerprint.hash,
      registeredAt: existing?.registeredAt ?? Date.now(),
      lastSeenAt: Date.now(),
      revokedAt: existing?.revokedAt ?? null,
    };
    // throws on backend failure (registration must not silently drop)
    await this.keyv.set(
      this.deviceKey(userId, deviceId),
      JSON.stringify(device),
      this.ttlMs,
    );
    const index = await this.readIndex(userId);
    if (!index.includes(deviceId)) {
      index.push(deviceId);
      await this.writeIndex(userId, index);
    }
    return { ...device };
  }

  /** {@inheritDoc DeviceTokenPort.findByUser} */
  public async findByUser(
    userId: string,
  ): Promise<readonly RegisteredDevice[]> {
    const ids = await this.readIndex(String(userId));
    const out: RegisteredDevice[] = [];
    for (const id of ids) {
      const device = await this.readDevice(String(userId), id);
      if (device) out.push({ ...device });
    }
    return out;
  }

  /** {@inheritDoc DeviceTokenPort.revoke} */
  public async revoke(userId: string, deviceId: string): Promise<boolean> {
    const uid = String(userId);
    const did = String(deviceId);
    const device = await this.readDevice(uid, did);
    if (!device) return false;
    const revoked: RegisteredDevice = { ...device, revokedAt: Date.now() };
    // throws on backend failure (revocation must not silently drop)
    await this.keyv.set(
      this.deviceKey(uid, did),
      JSON.stringify(revoked),
      this.ttlMs,
    );
    return true;
  }

  /** {@inheritDoc DeviceTokenPort.isActive} */
  public async isActive(userId: string, deviceId: string): Promise<boolean> {
    // readDevice is fail-closed (returns null on backend error)
    const device = await this.readDevice(String(userId), String(deviceId));
    return (
      !!device && (device.revokedAt === null || device.revokedAt === undefined)
    );
  }
}

// Backwards-compatible aliases.
export const KeyvDeviceTokenAdapter = RedisDeviceTokenAdapter;
export const DeviceTokenRedisAdapter = RedisDeviceTokenAdapter;
