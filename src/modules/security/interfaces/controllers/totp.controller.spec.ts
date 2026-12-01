/**
 * @file Unit tests for the TOTP controller.
 */

import { describe, expect, it, vi } from 'vitest';
import { TotpController } from './totp.controller.js';

describe('TotpController', () => {
  it('enroll returns uri shape', async () => {
    const enrollUseCase = {
      execute: vi.fn().mockResolvedValue({
        secret: 'S',
        uri: 'otpauth://totp/x',
        otpauthUrl: 'otpauth://totp/x',
        requiresConfirmation: true,
      }),
    } as any;
    const toggleUseCase = { execute: vi.fn() } as any;
    const controller = new TotpController(enrollUseCase, toggleUseCase);
    const out = await controller.enroll({ user: { userId: 'u1' } } as any);
    expect(out.secret).toBe('S');
    expect(out.uri).toMatch(/^otpauth:\/\//);
    expect(out.requiresConfirmation).toBe(true);
    expect(enrollUseCase.execute).toHaveBeenCalled();
  });

  it('enroll accepts body userId', async () => {
    const enrollUseCase = {
      execute: vi.fn().mockResolvedValue({
        secret: 'S',
        uri: 'otpauth://totp/x',
        otpauthUrl: 'otpauth://totp/x',
        requiresConfirmation: true,
      }),
    } as any;
    const toggleUseCase = { execute: vi.fn() } as any;
    const controller = new TotpController(enrollUseCase, toggleUseCase);
    await controller.enroll(undefined as any, { userId: 'u2' } as any);
    expect(enrollUseCase.execute).toHaveBeenCalled();
  });

  it('toggle returns success on toggled', async () => {
    const enrollUseCase = { execute: vi.fn() } as any;
    const toggleUseCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'toggled', enabled: true }),
    } as any;
    const controller = new TotpController(enrollUseCase, toggleUseCase);
    const out = await controller.toggle(
      { user: { userId: 'u1' } } as any,
      { token: '123456' } as any,
    );
    expect(out).toMatchObject({ success: true, enabled: true });
  });

  it('toggle throws on invalid code', async () => {
    const enrollUseCase = { execute: vi.fn() } as any;
    const toggleUseCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'invalidCode' }),
    } as any;
    const controller = new TotpController(enrollUseCase, toggleUseCase);
    await expect(
      controller.toggle(
        { user: { userId: 'u1' } } as any,
        { token: '000000' } as any,
      ),
    ).rejects.toThrow();
  });

  it('toggle throws on not enrolled', async () => {
    const enrollUseCase = { execute: vi.fn() } as any;
    const toggleUseCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'notEnrolled' }),
    } as any;
    const controller = new TotpController(enrollUseCase, toggleUseCase);
    await expect(
      controller.toggle(
        { user: { userId: 'u1' } } as any,
        { token: '123456' } as any,
      ),
    ).rejects.toThrow();
  });

  it('enroll handles request carrying userId without user', async () => {
    const enrollUseCase = {
      execute: vi.fn().mockResolvedValue({
        secret: 'S',
        uri: 'otpauth://totp/x',
        otpauthUrl: 'otpauth://totp/x',
        requiresConfirmation: true,
      }),
    } as any;
    const toggleUseCase = { execute: vi.fn() } as any;
    const controller = new TotpController(enrollUseCase, toggleUseCase);
    const out = await controller.enroll({ userId: 'u3' } as any);
    expect(out.secret).toBe('S');
    expect(enrollUseCase.execute).toHaveBeenCalled();
  });

  it('toggle handles request carrying token without body', async () => {
    const enrollUseCase = { execute: vi.fn() } as any;
    const toggleUseCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'toggled', enabled: true }),
    } as any;
    const controller = new TotpController(enrollUseCase, toggleUseCase);
    const out = await controller.toggle({ token: 'abc' } as any);
    expect(out).toMatchObject({ success: true, enabled: true });
  });
});
