import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { UnlockController } from './unlock.controller.js';

describe('UnlockController', () => {
  it('throws UnauthorizedException when token missing', async () => {
    const useCase = { execute: vi.fn() } as any;
    const controller = new UnlockController(useCase);
    await expect(controller.unlock({} as any)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(controller.unlock(null as any)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('throws BadRequestException for invalid/expired token', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'invalidOrExpiredToken' }),
    } as any;
    const controller = new UnlockController(useCase);
    await expect(
      controller.unlock({ token: 't' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns success for valid unlock', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'unlocked' }),
    } as any;
    const controller = new UnlockController(useCase);
    const res = await controller.unlock({ token: 't' } as any);
    expect(res).toEqual({ success: true });
    expect(useCase.execute).toHaveBeenCalledWith({ token: 't' });
  });

  it('checks status/type fallback', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ status: 'invalidOrExpiredToken' }),
    } as any;
    const controller = new UnlockController(useCase);
    await expect(
      controller.unlock({ token: 't' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
