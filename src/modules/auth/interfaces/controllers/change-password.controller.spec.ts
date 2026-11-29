/**
 * @file Unit tests for the change-password controller.
 */

import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { ChangePasswordController } from './change-password.controller.js';

describe('ChangePasswordController', () => {
  it('returns success on changed', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'changed' }),
    } as any;
    const controller = new ChangePasswordController(useCase);
    const req = { user: { userId: 'u-1' } } as any;
    const dto = { currentPassword: 'old', newPassword: 'newnewnew' } as any;
    const res = await controller.changePassword(req, dto);
    expect(res).toMatchObject({ success: true });
    expect(useCase.execute).toHaveBeenCalledWith({
      userId: 'u-1',
      currentPassword: 'old',
      newPassword: 'newnewnew',
    });
  });

  it('throws 400 on invalid current password', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'invalidCurrentPassword' }),
    } as any;
    const controller = new ChangePasswordController(useCase);
    const req = { user: { userId: 'u-1' } } as any;
    const dto = { currentPassword: 'wrong', newPassword: 'newnewnew' } as any;
    await expect(controller.changePassword(req, dto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('throws 400 when result status is invalidCurrentPassword', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ status: 'invalidCurrentPassword' }),
    } as any;
    const controller = new ChangePasswordController(useCase);
    await expect(
      controller.changePassword(
        { user: { id: 'u-2' } } as any,
        {
          currentPassword: 'x',
          newPassword: 'y',
        } as any,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('supports dto-only call form', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ type: 'changed' }),
    } as any;
    const controller = new ChangePasswordController(useCase);
    const dto = {
      userId: 'u-3',
      currentPassword: 'old',
      newPassword: 'newnewnew',
    } as any;
    const res = await controller.changePassword(dto);
    expect(res).toMatchObject({ success: true });
    expect(useCase.execute).toHaveBeenCalledWith({
      userId: 'u-3',
      currentPassword: 'old',
      newPassword: 'newnewnew',
    });
  });

  it('reads userId from body.id when no request user', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'changed' }),
    } as any;
    const controller = new ChangePasswordController(useCase);
    const dto = {
      id: 'u-4',
      currentPassword: 'old',
      newPassword: 'newnewnew',
    } as any;
    await controller.changePassword(undefined as any, dto);
    expect(useCase.execute).toHaveBeenCalledWith({
      userId: 'u-4',
      currentPassword: 'old',
      newPassword: 'newnewnew',
    });
  });

  it('reads userId from request.user.id', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'changed' }),
    } as any;
    const controller = new ChangePasswordController(useCase);
    const req = { user: { id: 'u-5' } } as any;
    const dto = { currentPassword: 'old', newPassword: 'newnewnew' } as any;
    await controller.changePassword(req, dto);
    expect(useCase.execute).toHaveBeenCalledWith({
      userId: 'u-5',
      currentPassword: 'old',
      newPassword: 'newnewnew',
    });
  });

  it('reads userId from body.userId in dto-only-ish with request', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'changed' }),
    } as any;
    const controller = new ChangePasswordController(useCase);
    const req = {} as any;
    const dto = {
      userId: 'u-6',
      currentPassword: 'old',
      newPassword: 'newnewnew',
    } as any;
    await controller.changePassword(req, dto);
    expect(useCase.execute).toHaveBeenCalledWith({
      userId: 'u-6',
      currentPassword: 'old',
      newPassword: 'newnewnew',
    });
  });

  it('handles missing body gracefully', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'changed' }),
    } as any;
    const controller = new ChangePasswordController(useCase);
    const req = { user: { userId: 'u-7' } } as any;
    await controller.changePassword(req, undefined as any);
    expect(useCase.execute).toHaveBeenCalledWith({
      userId: 'u-7',
      currentPassword: undefined,
      newPassword: undefined,
    });
  });
});
