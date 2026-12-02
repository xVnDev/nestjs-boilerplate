import { describe, expect, it, vi } from 'vitest';
import { ListDevicesUseCase } from './list-devices.use-case.js';
import type { DeviceTokenPort } from '../../domain/ports/device-token.port.js';

describe('ListDevicesUseCase', () => {
  it('lists devices for the user', async () => {
    const findByUser = vi.fn(async () => [
      { id: 'd1', userId: 'u', fingerprintHash: 'h', registeredAt: 1 },
    ]);
    const devices: DeviceTokenPort = {
      register: vi.fn(),
      findByUser,
      revoke: vi.fn(),
      isActive: vi.fn(),
    };
    const uc = new ListDevicesUseCase(devices);
    const out = await uc.execute('u');
    expect(findByUser).toHaveBeenCalledWith('u');
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe('d1');
  });
});
