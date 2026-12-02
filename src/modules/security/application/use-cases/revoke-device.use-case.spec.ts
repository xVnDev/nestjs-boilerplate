import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { RevokeDeviceUseCase } from './revoke-device.use-case.js';
import type { DeviceTokenPort } from '../../domain/ports/device-token.port.js';
import type { RevokeTokensUseCase } from '../../../auth/use-cases/revoke-tokens.use-case.js';

function makeDevices(revoked: boolean): DeviceTokenPort {
  return {
    register: vi.fn(),
    findByUser: vi.fn(),
    revoke: vi.fn(async () => revoked),
    isActive: vi.fn(),
  };
}

describe('RevokeDeviceUseCase', () => {
  it('revokes device and blacklists its tokens via device scope', async () => {
    const devices = makeDevices(true);
    const revokeTokens = {
      execute: vi.fn(async () => []),
    } as unknown as RevokeTokensUseCase;
    const uc = new RevokeDeviceUseCase(devices, revokeTokens);
    expect(await uc.execute('u', 'd')).toBe(true);
    expect(devices.revoke).toHaveBeenCalledWith('u', 'd');
    expect(revokeTokens.execute).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'device', deviceId: 'd' }),
    );
  });

  it('throws NotFound when device not found and does not blacklist', async () => {
    const devices = makeDevices(false);
    const revokeTokens = { execute: vi.fn() } as unknown as RevokeTokensUseCase;
    const uc = new RevokeDeviceUseCase(devices, revokeTokens);
    await expect(uc.execute('u', 'missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(revokeTokens.execute).not.toHaveBeenCalled();
  });

  it('works without a revocation port', async () => {
    const uc = new RevokeDeviceUseCase(makeDevices(true));
    expect(await uc.execute('u', 'd')).toBe(true);
  });
});
