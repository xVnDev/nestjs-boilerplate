import { describe, expect, it, vi } from 'vitest';
import { RegisterDeviceUseCase } from './register-device.use-case.js';
import type { DeviceTokenPort } from '../../domain/ports/device-token.port.js';
import { DeviceFingerprint } from '../../domain/value-objects/device-fingerprint.vo.js';

function makeDevices(): DeviceTokenPort & {
  register: ReturnType<typeof vi.fn>;
} {
  return {
    register: vi.fn(async (input: any) => ({
      id: input.deviceId,
      userId: input.userId,
      fingerprintHash: input.fingerprint.hash,
      registeredAt: 1,
      revokedAt: null,
    })),
    findByUser: vi.fn(),
    revoke: vi.fn(),
    isActive: vi.fn(),
  } as any;
}

describe('RegisterDeviceUseCase', () => {
  it('generates a device id via ID_GENERATOR when omitted', async () => {
    const devices = makeDevices();
    const idGen = { next: vi.fn(() => 'gen-id') };
    const uc = new RegisterDeviceUseCase(devices, idGen);
    await uc.execute({ userId: 'u', userAgent: 'A', ip: '1.1.1.1' });
    expect(idGen.next).toHaveBeenCalled();
    expect(devices.register).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u', deviceId: 'gen-id' }),
    );
  });

  it('uses a caller-supplied device id', async () => {
    const devices = makeDevices();
    const uc = new RegisterDeviceUseCase(devices);
    await uc.execute({ userId: 'u', deviceId: 'my-device' });
    expect(devices.register).toHaveBeenCalledWith(
      expect.objectContaining({ deviceId: 'my-device' }),
    );
  });

  it('hashes raw IP/user-agent; nothing raw reaches the port', async () => {
    const devices = makeDevices();
    const uc = new RegisterDeviceUseCase(devices);
    const result = await uc.execute({
      userId: 'u',
      deviceId: 'd',
      userAgent: 'RawAgent',
      ip: '203.0.113.4',
    });
    const arg = devices.register.mock.calls[0][0];
    expect(arg.fingerprint).toBeInstanceOf(DeviceFingerprint);
    expect(JSON.stringify(arg)).not.toContain('RawAgent');
    expect(JSON.stringify(arg)).not.toContain('203.0.113.4');
    expect(JSON.stringify(result)).not.toContain('RawAgent');
    expect(JSON.stringify(result)).not.toContain('203.0.113.4');
  });

  it('rejects empty userId', async () => {
    const uc = new RegisterDeviceUseCase(makeDevices());
    await expect(uc.execute({ userId: '' })).rejects.toThrow();
  });
});
