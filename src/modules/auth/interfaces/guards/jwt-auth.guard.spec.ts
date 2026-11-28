/**
 * @file Unit tests for the JWT auth guard.
 */

import { describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from './jwt-auth.guard.js';

describe('JwtAuthGuard', () => {
  it('allows a valid token', async () => {
    const tokenIssuer = {
      verify: vi.fn().mockResolvedValue({
        userId: 'user-1',
        sub: 'sub-1',
        email: 'u@example.com',
      }),
    };
    const guard = new JwtAuthGuard(tokenIssuer as any);
    const request = {
      headers: { authorization: 'Bearer token-1' },
      user: undefined,
    } as any;
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as any;

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toMatchObject({ userId: 'user-1' });
  });

  it('rejects a missing token', async () => {
    const tokenIssuer = { verify: vi.fn() };
    const guard = new JwtAuthGuard(tokenIssuer as any);
    const request = { headers: {}, user: undefined } as any;
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as any;

    await expect(guard.canActivate(context)).rejects.toThrow();
  });

  it('rejects an invalid token', async () => {
    const tokenIssuer = { verify: vi.fn().mockRejectedValue(new Error('bad')) };
    const guard = new JwtAuthGuard(tokenIssuer as any);
    const request = {
      headers: { authorization: 'Bearer bad-token' },
      user: undefined,
    } as any;
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as any;

    await expect(guard.canActivate(context)).rejects.toThrow();
  });
});
