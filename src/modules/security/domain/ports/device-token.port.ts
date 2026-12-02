/**
 * @file Device token port.
 *
 * Narrow contract for registered-device persistence. Only hashed fingerprint
 * data and stable identifiers are stored; raw IP addresses, user-agent
 * strings or other PII never cross this port. Implementations must be
 * swappable behind the {@link DEVICE_TOKEN} token.
 */

import type { DeviceFingerprint } from '../value-objects/device-fingerprint.vo.js';

/** A registered (and possibly revoked) device bound to a user. */
export interface RegisteredDevice {
  /** Stable device id (the `did` claim embedded in issued tokens). */
  readonly id: string;
  /** Owning user id. */
  readonly userId: string;
  /** One-way hashed fingerprint; never raw IP / user-agent. */
  readonly fingerprintHash: string;
  /** Registration time (epoch milliseconds). */
  readonly registeredAt: number;
  /** Last-seen time (epoch milliseconds), if tracked. */
  readonly lastSeenAt?: number;
  /** Revocation time (epoch milliseconds); `null` while active. */
  readonly revokedAt?: number | null;
}

/** Input for registering a device. */
export interface DeviceRegistrationInput {
  /** Owning user id. */
  readonly userId: string;
  /** Stable device id; generated upstream via `ID_GENERATOR`. */
  readonly deviceId: string;
  /** Hashed device fingerprint value object. */
  readonly fingerprint: DeviceFingerprint;
}

/** Narrow device-token port. */
export interface DeviceTokenPort {
  /** Registers a device for a user; returns the persisted record. */
  register(input: DeviceRegistrationInput): Promise<RegisteredDevice>;
  /** Lists all devices (active + revoked) registered for a user. */
  findByUser(userId: string): Promise<readonly RegisteredDevice[]>;
  /** Revokes a device permanently; returns `false` if it was not found. */
  revoke(userId: string, deviceId: string): Promise<boolean>;
  /** Returns `true` only if the device exists and is not revoked. */
  isActive(userId: string, deviceId: string): Promise<boolean>;
}

/** Backwards-compatible alias. */
export type DeviceToken = DeviceTokenPort;

/** DI token for the device-token port. */
export const DEVICE_TOKEN: symbol & { readonly __port: DeviceTokenPort } =
  Symbol.for('DEVICE_TOKEN') as symbol & { readonly __port: DeviceTokenPort };
