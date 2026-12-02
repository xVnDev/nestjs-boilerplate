/**
 * @file Device fingerprint value object.
 *
 * Binds a device to a stable, one-way hashed fingerprint derived from the
 * user-agent, client IP and a generated device id. No raw IP address or
 * user-agent string is ever retained inside the value object, persisted, or
 * exposed through equality — only the SHA-256 hash survives.
 */

import { createHash } from 'node:crypto';
import { ValueObject } from '../../../shared/domain/value-object.base.js';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';

/** Raw inputs used to derive a device fingerprint. */
export interface DeviceFingerprintInput {
  /** Raw `User-Agent` header value; hashed, never retained. */
  readonly userAgent?: string | null;
  /** Raw client IP address; hashed, never retained. */
  readonly ip?: string | null;
  /** Generated, stable device id; required. */
  readonly deviceId: string;
}

/** Immutable props held by {@link DeviceFingerprint}. */
interface DeviceFingerprintProps {
  /** SHA-256 hex hash of `userAgent + ip + deviceId`. */
  readonly hash: string;
}

function normalize(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

/** One-way SHA-256 fingerprint of user-agent + IP + device id. */
export class DeviceFingerprint extends ValueObject<DeviceFingerprintProps> {
  private constructor(props: DeviceFingerprintProps) {
    super(props);
    Object.freeze(this);
  }

  /**
   * Builds a fingerprint from raw device signals. Raw user-agent and IP are
   * used only as hash inputs and are not retained.
   */
  public static create(input: DeviceFingerprintInput): DeviceFingerprint {
    if (input === null || typeof input !== 'object') {
      throw new ValidationDomainError('DeviceFingerprint requires input');
    }
    const deviceId = (input.deviceId ?? '').trim();
    if (deviceId.length === 0) {
      throw new ValidationDomainError('DeviceFingerprint requires a deviceId');
    }
    const userAgent = normalize(input.userAgent);
    const ip = normalize(input.ip);
    const hash = createHash('sha256')
      .update(`${userAgent}|${ip}|${deviceId}`, 'utf8')
      .digest('hex');
    return new DeviceFingerprint({ hash });
  }

  /** Rehydrates a fingerprint from a previously computed hash. */
  public static fromHash(hash: string): DeviceFingerprint {
    const value = (hash ?? '').trim();
    if (value.length === 0) {
      throw new ValidationDomainError(
        'DeviceFingerprint.fromHash requires a non-empty hash',
      );
    }
    return new DeviceFingerprint({ hash: value });
  }

  /** The one-way SHA-256 hex hash. */
  public get hash(): string {
    return this.props.hash;
  }

  /** Alias for {@link hash}. */
  public get value(): string {
    return this.props.hash;
  }

  public toString(): string {
    return this.props.hash;
  }

  /** Serialises to the hash only; never exposes raw inputs. */
  public toJSON(): { hash: string } {
    return { hash: this.props.hash };
  }
}
