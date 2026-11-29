/**
 * @file Unit tests for the reset-password controller.
 */

import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { ResetPasswordController } from './reset-password.controller.js';

describe('ResetPasswordController', () => {
  it('returns 200 on success', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'success' }),
    } as any;
    const controller = new ResetPasswordController(useCase);
    const res = await controller.resetPassword({
      token: 't',
      newPassword: 'Password123!',
    } as any);
    expect(res).toMatchObject({ success: true });
  });

  it('throws 400 on invalid token', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'invalidOrExpiredToken' }),
    } as any;
    const controller = new ResetPasswordController(useCase);
    await expect(
      controller.resetPassword({
        token: 't',
        newPassword: 'Password123!',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
