/**
 * @file Typed device configuration slice registered via registerAs.
 */

import { registerAs } from '@nestjs/config';

/** Typed shape of the device configuration slice. */
export interface DeviceConfig {
  /**
   * Migration grace window in milliseconds. Legacy tokens without a `did`
   * device-id claim remain valid only while `iat + bindingGraceMs > now`.
   * Defaults to an effectively-open window.
   */
  bindingGraceMs: number;
}

/** Effectively-open default grace window. */
export const DEVICE_BINDING_GRACE_DEFAULT = Number.MAX_SAFE_INTEGER;

/**
 * Typed device configuration slice.
 *
 * @returns The device config values derived from the environment.
 */
export const deviceConfig = registerAs<DeviceConfig>('device', () => {
  const raw = process.env.DEVICE_BINDING_GRACE_MS;
  const parsed = Number(raw);
  const bindingGraceMs =
    raw !== undefined &&
    raw.trim().length > 0 &&
    Number.isFinite(parsed) &&
    parsed >= 0
      ? parsed
      : DEVICE_BINDING_GRACE_DEFAULT;
  return { bindingGraceMs };
});

/** DI token under which the device config slice is registered. */
export const DEVICE_CONFIG = deviceConfig.KEY;
