/**
 * @file Self-service device management controller.
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/interfaces/guards/jwt-auth.guard.js';
import { RegisterDeviceUseCase } from '../../application/use-cases/register-device.use-case.js';
import { ListDevicesUseCase } from '../../application/use-cases/list-devices.use-case.js';
import { RevokeDeviceUseCase } from '../../application/use-cases/revoke-device.use-case.js';
import { RegisterDeviceDto } from '../dto/register-device.dto.js';
import type { RegisteredDevice } from '../../domain/ports/device-token.port.js';

function currentUserId(req: { user?: Record<string, unknown> }): string {
  const user = req?.user ?? {};
  const id = user.userId ?? user.id ?? user.sub;
  return id === undefined || id === null ? '' : String(id);
}

/** Self-service device registration / listing / revocation. */
@ApiTags('devices')
@Controller('me/devices')
@UseGuards(JwtAuthGuard)
export class DeviceController {
  public constructor(
    private readonly registerDevice: RegisterDeviceUseCase,
    private readonly listDevices: ListDevicesUseCase,
    private readonly revokeDevice: RevokeDeviceUseCase,
  ) {}

  /** Register a device for the current user. Responses contain no raw PII. */
  @Post()
  @HttpCode(201)
  public async register(
    @Req()
    req: {
      user?: Record<string, unknown>;
      headers?: Record<string, unknown>;
      ip?: string;
    },
    @Body() dto: RegisterDeviceDto = {},
  ): Promise<RegisteredDevice> {
    const headerUserAgent = req?.headers?.['user-agent'];
    const userAgent =
      dto.userAgent ??
      (typeof headerUserAgent === 'string' ? headerUserAgent : null);
    return this.registerDevice.execute({
      userId: currentUserId(req),
      userAgent,
      ip: dto.ip ?? req?.ip ?? null,
      deviceId: dto.deviceId,
    });
  }

  /** List the current user's devices (hashed fingerprints + ids only). */
  @Get()
  public async list(
    @Req() req: { user?: Record<string, unknown> },
  ): Promise<readonly RegisteredDevice[]> {
    return this.listDevices.execute(currentUserId(req));
  }

  /** Revoke one of the current user's devices. */
  @Delete(':id')
  @HttpCode(200)
  public async revoke(
    @Req() req: { user?: Record<string, unknown> },
    @Param('id') id: string,
  ): Promise<{ success: true }> {
    await this.revokeDevice.execute(currentUserId(req), id);
    return { success: true };
  }
}
