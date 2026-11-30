/**
 * @file Unit tests for the login controller.
 */

import { describe, expect, it, vi } from 'vitest';
import { AuthLoginController } from './auth-login.controller.js';

describe('AuthLoginController', () => {
  it('throws on invalid credentials', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'invalidCredentials' }),
    } as any;
    const controller = new AuthLoginController(useCase);
    const res = { status: vi.fn().mockReturnThis() } as any;
    await expect(
      controller.login({ email: 'a@b.com', password: 'p' } as any, res),
    ).rejects.toThrow();
  });

  it('returns tokens on success', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({
        kind: 'tokens',
        accessToken: 'a',
        refreshToken: 'r',
        expiresIn: 10,
        kid: 'k',
      }),
    } as any;
    const controller = new AuthLoginController(useCase);
    const res = { status: vi.fn().mockReturnThis() } as any;
    const out = await controller.login(
      { email: 'a@b.com', password: 'p' } as any,
      res,
    );
    expect(out).toMatchObject({ accessToken: 'a', refreshToken: 'r' });
  });

  it('returns 202 for unverified user', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({
        kind: 'unverified',
        accessToken: 'a',
        refreshToken: 'r',
        expiresIn: 10,
        kid: 'k',
      }),
    } as any;
    const controller = new AuthLoginController(useCase);
    const res = { status: vi.fn().mockReturnThis() } as any;
    const out = await controller.login(
      { email: 'a@b.com', password: 'p' } as any,
      res,
    );
    expect(res.status).toHaveBeenCalledWith(202);
    expect(out).toMatchObject({ accessToken: 'a', refreshToken: 'r' });
  });

  it('throws on locked account', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'locked' }),
    } as any;
    const controller = new AuthLoginController(useCase);
    const res = { status: vi.fn().mockReturnThis() } as any;
    await expect(
      controller.login({ email: 'a@b.com', password: 'p' } as any, res),
    ).rejects.toThrow();
  });
});
