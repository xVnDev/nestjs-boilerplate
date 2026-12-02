/**
 * @file In-memory device-token adapter.
 *
 * Production-shaped fallback tracking registered and revoked device ids per
 * user. Only hashed fingerprint data and stable identifiers are stored; no
 * raw IP address or user-agent ever enters the store. Revocation is permanent
 * within the store's lifetime.
 */

import type {
  DeviceRegistrationInput,
  DeviceTokenPort,
  RegisteredDevice,
} from '../domain/ports/device-token.port.js';

interface MemoryClock {
  now(): Date | number;
}

function toMillis(now: Date | number): number {
  return now instanceof Date ? now.getTime() : Number(now);
}

/** Production-shaped in-memory {@link DeviceTokenPort} fallback. */
export class InMemoryDeviceTokenAdapter implements DeviceTokenPort {
  /** userId -> deviceId -> device record. */
  private readonly byUser = new Map<string, Map<string, RegisteredDevice>>();
  private readonly clock: MemoryClock;

  public constructor(...args: unknown[]) {
    let clock: MemoryClock | undefined;
    for (const arg of args) {
      if (
        arg &&
        typeof arg === 'object' &&
        typeof (arg as MemoryClock).now === 'function'
      ) {
        clock = arg as MemoryClock;
      } else if (arg && typeof arg === 'object') {
        const o = arg as { clock?: MemoryClock };
        if (o.clock && typeof o.clock.now === 'function') clock = o.clock;
      }
    }
    this.clock = clock ?? { now: () => Date.now() };
  }

  private now(): number {
    return toMillis(this.clock.now());
  }

  /** {@inheritDoc DeviceTokenPort.register} */
  public async register(
    input: DeviceRegistrationInput,
  ): Promise<RegisteredDevice> {
    const userId = String(input.userId);
    const deviceId = String(input.deviceId);
    let devices = this.byUser.get(userId);
    if (!devices) {
      devices = new Map<string, RegisteredDevice>();
      this.byUser.set(userId, devices);
    }
    const existing = devices.get(deviceId);
    const device: RegisteredDevice = {
      id: deviceId,
      userId,
      fingerprintHash: input.fingerprint.hash,
      registeredAt: existing?.registeredAt ?? this.now(),
      lastSeenAt: this.now(),
      revokedAt: existing?.revokedAt ?? null,
    };
    devices.set(deviceId, device);
    return { ...device };
  }

  /** {@inheritDoc DeviceTokenPort.findByUser} */
  public async findByUser(
    userId: string,
  ): Promise<readonly RegisteredDevice[]> {
    const devices = this.byUser.get(String(userId));
    if (!devices) return [];
    return [...devices.values()].map((d) => ({ ...d }));
  }

  /** {@inheritDoc DeviceTokenPort.revoke} */
  public async revoke(userId: string, deviceId: string): Promise<boolean> {
    const devices = this.byUser.get(String(userId));
    const device = devices?.get(String(deviceId));
    if (!devices || !device) return false;
    // permanent revocation within store lifetime
    devices.set(String(deviceId), {
      ...device,
      revokedAt: this.now(),
    });
    return true;
  }

  /** {@inheritDoc DeviceTokenPort.isActive} */
  public async isActive(userId: string, deviceId: string): Promise<boolean> {
    const device = this.byUser.get(String(userId))?.get(String(deviceId));
    return (
      !!device && (device.revokedAt === null || device.revokedAt === undefined)
    );
  }
}

// Backwards-compatible aliases.
export const DeviceTokenMemoryAdapter = InMemoryDeviceTokenAdapter;
export const MemoryDeviceTokenAdapter = InMemoryDeviceTokenAdapter;
