/**
 * @file Unit tests for DeviceController.
 */

import { describe, expect, it, vi } from 'vitest';
import { DeviceController } from './device.controller.js';
import type { RegisterDeviceUseCase } from '../../application/use-cases/register-device.use-case.js';
import type { ListDevicesUseCase } from '../../application/use-cases/list-devices.use-case.js';
import type { RevokeDeviceUseCase } from '../../application/use-cases/revoke-device.use-case.js';

function setup() {
  const register = vi.fn(async (_input: any) => ({
    id: 'd',
    userId: 'u',
    fingerprintHash: 'h',
    registeredAt: 1,
  }));
  const list = vi.fn(async () => []);
  const revoke = vi.fn(async () => true);
  const controller = new DeviceController(
    { execute: register } as unknown as RegisterDeviceUseCase,
    { execute: list } as unknown as ListDevicesUseCase,
    { execute: revoke } as unknown as RevokeDeviceUseCase,
  );
  return { controller, register, list, revoke };
}

describe('DeviceController', () => {
  it('register resolves user id, user-agent header, ip; no raw PII out', async () => {
    const { controller, register } = setup();
    await controller.register(
      {
        user: { userId: 'u1' },
        headers: { 'user-agent': 'MyAgent' },
        ip: '203.0.113.1',
      },
      {},
    );
    expect(register).toHaveBeenCalledWith({
      userId: 'u1',
      userAgent: 'MyAgent',
      ip: '203.0.113.1',
      deviceId: undefined,
    });
  });

  it('register: dto overrides header; user-id fallbacks id/sub; missing user → empty', async () => {
    const { controller, register } = setup();
    await controller.register(
      { user: { id: 'u2' }, headers: {}, ip: '1.1.1.1' },
      { userAgent: 'DtoAgent', ip: '2.2.2.2', deviceId: 'dev' },
    );
    expect(register).toHaveBeenCalledWith({
      userId: 'u2',
      userAgent: 'DtoAgent',
      ip: '2.2.2.2',
      deviceId: 'dev',
    });

    await controller.register({ user: { sub: 'u3' }, headers: {} }, {});
    expect((register.mock.calls[1]?.[0] as any).userId).toBe('u3');
    expect((register.mock.calls[1]?.[0] as any).userAgent).toBeNull();
    expect((register.mock.calls[1]?.[0] as any).ip).toBeNull();

    await controller.register({ headers: {} }, {});
    expect((register.mock.calls[2]?.[0] as any).userId).toBe('');
  });

  it('list uses current user id', async () => {
    const { controller, list } = setup();
    await controller.list({ user: { userId: 'u1' } });
    expect(list).toHaveBeenCalledWith('u1');
    await controller.list({});
    expect(list).toHaveBeenCalledWith('');
  });

  it('revoke uses current user id + param id', async () => {
    const { controller, revoke } = setup();
    const out = await controller.revoke({ user: { userId: 'u1' } }, 'device-9');
    expect(revoke).toHaveBeenCalledWith('u1', 'device-9');
    expect(out).toEqual({ success: true });
  });
});
