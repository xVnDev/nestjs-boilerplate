/**
 * @file Unit tests for the auth controller.
 */

import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { AuthController } from './auth.controller.js';

describe('AuthController', () => {
  it('delegates to the login use case and maps the result', async () => {
    const principal = { userId: 'user-1', email: 'user@example.com' } as any;
    const result = { principal, session: 'session-1' } as any;
    const loginUseCase = { execute: vi.fn().mockResolvedValue(result) };
    const controller = new AuthController(loginUseCase as any);

    const response = await controller.login(
      { user: principal } as any,
      {} as any,
    );

    expect(loginUseCase.execute).toHaveBeenCalledWith(principal);
    expect(response).toMatchObject({ session: 'session-1' });
  });

  it('throws when refresh use case is missing', async () => {
    const loginUseCase = { execute: vi.fn() };
    const controller = new AuthController(loginUseCase as any);

    await expect(
      controller.refresh({ refreshToken: 'x' } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('delegates to the refresh use case when available', async () => {
    const loginUseCase = { execute: vi.fn() };
    const rotateUseCase = {
      execute: vi.fn().mockResolvedValue({
        tokens: {
          accessToken: 'access',
          refreshToken: 'refresh',
          expiresIn: 10,
          kid: 'kid',
        },
      }),
    };
    const controller = new AuthController(loginUseCase as any, rotateUseCase as any);

    const response = await controller.refresh({ refreshToken: 'x' } as any);

    expect(rotateUseCase.execute).toHaveBeenCalledWith('x');
    expect(response).toMatchObject({
      accessToken: 'access',
      refreshToken: 'refresh',
    });
  });
});
