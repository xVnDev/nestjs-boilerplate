/**
 * @file List devices use case.
 */

import { Inject, Injectable } from '@nestjs/common';
import {
  DEVICE_TOKEN,
  type DeviceTokenPort,
  type RegisteredDevice,
} from '../../domain/ports/device-token.port.js';

/** Lists devices for the current user; hashed-only output. */
@Injectable()
export class ListDevicesUseCase {
  public constructor(
    @Inject(DEVICE_TOKEN) private readonly devices: DeviceTokenPort,
  ) {}

  public async execute(userId: string): Promise<readonly RegisteredDevice[]> {
    return this.devices.findByUser(String(userId));
  }
}
