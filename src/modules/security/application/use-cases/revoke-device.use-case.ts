/**
 * @file Revoke device use case.
 */

import {
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { RevokeTokensUseCase } from '../../../auth/use-cases/revoke-tokens.use-case.js';
import { RevocationCommand } from '../../../auth/domain/value-objects/revocation-command.vo.js';
import {
  DEVICE_TOKEN,
  type DeviceTokenPort,
} from '../../domain/ports/device-token.port.js';
import { AuditEmitter } from '../audit.emitter.js';

/**
 * Revokes a registered device and blacklists its affected tokens via the
 * `device` revocation scope (P05-07).
 */
@Injectable()
export class RevokeDeviceUseCase {
  public constructor(
    @Inject(DEVICE_TOKEN) private readonly devices: DeviceTokenPort,
    @Optional()
    @Inject(RevokeTokensUseCase)
    private readonly revokeTokens?: RevokeTokensUseCase,
    @Optional()
    @Inject(AuditEmitter)
    private readonly audit?: AuditEmitter,
  ) {}

  public async execute(userId: string, deviceId: string): Promise<boolean> {
    const revoked = await this.devices.revoke(String(userId), String(deviceId));
    if (!revoked) {
      await this.audit?.emit({
        actorId: String(userId),
        action: 'security.device.revoke',
        target: String(deviceId),
        outcome: 'denied',
        metadata: { reason: 'notFound' },
      });
      throw new NotFoundException('device not found');
    }
    // Reuse the `device` revocation scope so affected tokens are blacklisted.
    if (this.revokeTokens) {
      await this.revokeTokens.execute(
        new RevocationCommand({ scope: 'device', deviceId: String(deviceId) }),
      );
    }
    await this.audit?.emit({
      actorId: String(userId),
      action: 'security.device.revoke',
      target: String(deviceId),
      outcome: 'success',
      metadata: {},
    });
    return true;
  }
}
