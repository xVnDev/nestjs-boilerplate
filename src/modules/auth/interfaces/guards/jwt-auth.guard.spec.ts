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
  it('uses jti as blacklist key when present', async () => {
    const tokenIssuer = {
      verify: vi.fn().mockResolvedValue({
        userId: 'user-1',
        sub: 'sub-1',
        email: 'u@example.com',
        jti: 'jti-1',
      }),
    };
    const blacklist = { has: vi.fn().mockResolvedValue(false) };
    const guard = new JwtAuthGuard(tokenIssuer as any, blacklist as any);
    const request = {
      headers: { authorization: 'Bearer token-1' },
      user: undefined,
    } as any;
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as any;

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(blacklist.has).toHaveBeenCalledWith('jti-1');
  });

  it('falls back to token as key when jti is empty', async () => {
    const tokenIssuer = {
      verify: vi.fn().mockResolvedValue({
        userId: 'user-1',
        sub: 'sub-1',
        email: 'u@example.com',
        jti: '',
      }),
    };
    const blacklist = { has: vi.fn().mockResolvedValue(false) };
    const guard = new JwtAuthGuard(tokenIssuer as any, blacklist as any);
    const request = {
      headers: { authorization: 'Bearer token-1' },
      user: undefined,
    } as any;
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as any;

    await guard.canActivate(context);
    expect(blacklist.has).toHaveBeenCalledWith('token-1');
  });

  it('rejects a blacklisted token', async () => {
    const tokenIssuer = {
      verify: vi.fn().mockResolvedValue({
        userId: 'user-1',
        sub: 'sub-1',
        email: 'u@example.com',
        jti: 'jti-1',
      }),
    };
    const blacklist = { has: vi.fn().mockResolvedValue(true) };
    const guard = new JwtAuthGuard(tokenIssuer as any, blacklist as any);
    const request = {
      headers: { authorization: 'Bearer token-1' },
      user: undefined,
    } as any;
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as any;

    await expect(guard.canActivate(context)).rejects.toThrow();
  });

  it('handles non-string email and sid/sessionId fields', async () => {
    const tokenIssuer = {
      verify: vi.fn().mockResolvedValue({
        userId: 'user-1',
        sub: 'sub-1',
        email: 123,
        sid: 'session-1',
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

    await guard.canActivate(context);
    expect(request.user.email).toBe('');
    expect(request.user.sessionId).toBe('session-1');
  });

  it('handles sessionId field', async () => {
    const tokenIssuer = {
      verify: vi.fn().mockResolvedValue({
        userId: 'user-1',
        sub: 'sub-1',
        email: 'u@example.com',
        sessionId: 'session-2',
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

    await guard.canActivate(context);
    expect(request.user.sessionId).toBe('session-2');
  });

  it('handles non-string jti', async () => {
    const tokenIssuer = {
      verify: vi.fn().mockResolvedValue({
        userId: 'user-1',
        sub: 'sub-1',
        email: 'u@example.com',
        jti: 123,
      }),
    };
    const blacklist = { has: vi.fn().mockResolvedValue(false) };
    const guard = new JwtAuthGuard(tokenIssuer as any, blacklist as any);
    const request = {
      headers: { authorization: 'Bearer token-1' },
      user: undefined,
    } as any;
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as any;

    await guard.canActivate(context);
    expect(blacklist.has).toHaveBeenCalledWith('token-1');
  });
});

