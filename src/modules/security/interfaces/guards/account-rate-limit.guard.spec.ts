/**
 * @file Unit tests for AccountRateLimitGuard.
 */

import { describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { AccountRateLimitGuard } from './account-rate-limit.guard.js';
import type { AccountRateLimitPort } from '../../domain/ports/account-rate-limit.port.js';

function contextWith(req: { user?: any; body?: any }): {
  ctx: ExecutionContext;
  setHeader: ReturnType<typeof vi.fn>;
} {
  const setHeader = vi.fn();
  const ctx = {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => ({ setHeader }),
    }),
  } as unknown as ExecutionContext;
  return { ctx, setHeader };
}

function makeLimiter(
  allowed: boolean,
  retryAfter = 0,
): AccountRateLimitPort & { consume: ReturnType<typeof vi.fn> } {
  return { consume: vi.fn(async () => ({ allowed, retryAfter })) };
}

describe('AccountRateLimitGuard', () => {
  it('passes allowed traffic', async () => {
    const limiter = makeLimiter(true);
    const guard = new AccountRateLimitGuard(limiter);
    const { ctx } = contextWith({ body: { email: 'a@example.com' } });
    expect(await guard.canActivate(ctx)).toBe(true);
    expect(limiter.consume).toHaveBeenCalledTimes(1);
  });

  it('keys by hashed account, never raw email', async () => {
    const limiter = makeLimiter(true);
    const guard = new AccountRateLimitGuard(limiter);
    const { ctx } = contextWith({ body: { email: 'A@Example.com' } });
    await guard.canActivate(ctx);
    const key = limiter.consume.mock.calls[0][0];
    expect(key).not.toContain('A@Example.com');
    expect(key).not.toContain('a@example.com');
    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });

  it('prefers authenticated userId over attempted body account', async () => {
    const limiter = makeLimiter(true);
    const guard = new AccountRateLimitGuard(limiter);
    const { ctx } = contextWith({
      user: { userId: 'real-user' },
      body: { email: 'attempt@example.com' },
    });
    await guard.canActivate(ctx);
    const key = limiter.consume.mock.calls[0][0];
    expect(key).not.toContain('real-user');
    expect(key).not.toContain('attempt@example.com');
  });

  it('returns 429 + Retry-After when account budget exceeded', async () => {
    const limiter = makeLimiter(false, 12);
    const guard = new AccountRateLimitGuard(limiter);
    const { ctx, setHeader } = contextWith({
      body: { email: 'a@example.com' },
    });
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({
      status: 429,
    });
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '12');
  });

  it('Retry-After is at least 1 second', async () => {
    const limiter = makeLimiter(false, 0);
    const guard = new AccountRateLimitGuard(limiter);
    const { ctx, setHeader } = contextWith({
      body: { email: 'a@example.com' },
    });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(HttpException);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '1');
  });

  it('no resolvable account → passes (IP dimension still applies)', async () => {
    const limiter = makeLimiter(false);
    const guard = new AccountRateLimitGuard(limiter);
    const { ctx } = contextWith({ body: {} });
    expect(await guard.canActivate(ctx)).toBe(true);
    expect(limiter.consume).not.toHaveBeenCalled();
  });
});

describe('AccountRateLimitGuard header fallback', () => {
  it('uses response.header() when setHeader is unavailable', async () => {
    const limiter = {
      consume: vi.fn(async () => ({ allowed: false, retryAfter: 5 })),
    };
    const guard = new AccountRateLimitGuard(limiter as any);
    const header = vi.fn();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ body: { email: 'a@example.com' } }),
        getResponse: () => ({ header }),
      }),
    } as any;
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ status: 429 });
    expect(header).toHaveBeenCalledWith('Retry-After', '5');
  });
});
