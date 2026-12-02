/**
 * @file Register device use case.
 */

import { Inject, Injectable, Optional } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ID_GENERATOR } from '../../../shared/ports/tokens.js';
import type { IdGenerator } from '../../../shared/ports/id-generator.port.js';
import {
  DEVICE_TOKEN,
  type DeviceTokenPort,
  type RegisteredDevice,
} from '../../domain/ports/device-token.port.js';
import { DeviceFingerprint } from '../../domain/value-objects/device-fingerprint.vo.js';

/** Input for registering a device for the current user. */
export interface RegisterDeviceInput {
  readonly userId: string;
  /** Raw `User-Agent`; hashed, never persisted. */
  readonly userAgent?: string | null;
  /** Raw client IP; hashed, never persisted. */
  readonly ip?: string | null;
  /** Caller-supplied device id; generated when omitted. */
  readonly deviceId?: string;
}

/** Registers a device; returns hashed-only output. */
@Injectable()
export class RegisterDeviceUseCase {
  public constructor(
    @Inject(DEVICE_TOKEN) private readonly devices: DeviceTokenPort,
    @Optional()
    @Inject(ID_GENERATOR)
    private readonly idGenerator?: IdGenerator,
  ) {}

  public async execute(input: RegisterDeviceInput): Promise<RegisteredDevice> {
    const userId = String(input.userId ?? '').trim();
    if (userId.length === 0) {
      throw new Error('userId is required');
    }
    const provided = (input.deviceId ?? '').trim();
    const deviceId =
      provided.length > 0
        ? provided
        : (this.idGenerator?.next() ?? randomUUID()).trim();

    // Raw user-agent / IP are used only to build the one-way hash.
    const fingerprint = DeviceFingerprint.create({
      userAgent: input.userAgent ?? null,
      ip: input.ip ?? null,
      deviceId,
    });

    return this.devices.register({ userId, deviceId, fingerprint });
  }
}
