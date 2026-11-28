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
    const controller = new AuthController(
      loginUseCase as any,
      rotateUseCase as any,
    );

    const response = await controller.refresh({ refreshToken: 'x' } as any);

    expect(rotateUseCase.execute).toHaveBeenCalledWith('x');
    expect(response).toMatchObject({
      accessToken: 'access',
      refreshToken: 'refresh',
    });
  });
  it('revokes tokens on logout when session and use case are present', async () => {
    const loginUseCase = { execute: vi.fn() };
    const revokeTokensUseCase = { execute: vi.fn().mockResolvedValue([]) };
    const controller = new AuthController(
      loginUseCase as any,
      undefined,
      revokeTokensUseCase as any,
    );

    const response = await controller.logout(
      {
        headers: { authorization: 'Bearer access-token' },
        user: { sessionId: 'session-1' },
      } as any,
      {} as any,
    );

    expect(revokeTokensUseCase.execute).toHaveBeenCalled();
    expect(response).toMatchObject({ success: true });
  });

  it('skips revocation on logout when no use case or session', async () => {
    const loginUseCase = { execute: vi.fn() };
    const controller = new AuthController(loginUseCase as any);

    const response = await controller.logout(
      {
        headers: {},
        user: {},
      } as any,
      {} as any,
    );

    expect(response).toMatchObject({ success: true });
  });

  it('handles logout without a bearer token', async () => {
    const loginUseCase = { execute: vi.fn() };
    const revokeTokensUseCase = { execute: vi.fn().mockResolvedValue([]) };
    const controller = new AuthController(
      loginUseCase as any,
      undefined,
      revokeTokensUseCase as any,
    );

    await controller.logout(
      {
        headers: { authorization: 'Basic abc' },
        user: { sessionId: 'session-1' },
      } as any,
      {} as any,
    );

    const call = revokeTokensUseCase.execute.mock.calls[0];
    expect(call[1]).toBe('');
  });
});
