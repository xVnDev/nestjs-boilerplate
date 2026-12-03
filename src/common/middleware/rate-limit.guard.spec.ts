/**
 * @file Unit tests for {@link SlidingWindowRateLimitGuard}.
 */

import { describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import { SlidingWindowRateLimitGuard } from './rate-limit.guard.js';

function contextFor(request: Record<string, unknown> = {}) {
  const headers: Record<string, string> = {};
  const response = {
    setHeader: vi.fn((k: string, v: string) => {
      headers[k] = v;
    }),
  };
  return {
    ctx: {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as never,
    response,
    headers,
  };
}

const cfg = {
  ip: { windowSeconds: 60, limit: 10 },
  account: { windowSeconds: 60, limit: 10 },
  slidingWindow: {
    windowMs: 1_000,
    max: 2,
    keyPrefix: 'sw',
    enabled: true,
  },
};

describe('SlidingWindowRateLimitGuard', () => {
  it('allows requests under the limit', async () => {
    const store = { increment: vi.fn(async () => 1), reset: vi.fn() };
    const guard = new SlidingWindowRateLimitGuard(store, cfg as never);
    const { ctx } = contextFor({ ip: '127.0.0.1' });

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(store.increment).toHaveBeenCalled();
  });

  it('rejects over-limit requests with 429 and Retry-After', async () => {
    const store = { increment: vi.fn(async () => 3), reset: vi.fn() };
    const guard = new SlidingWindowRateLimitGuard(store, cfg as never);
    const { ctx, response } = contextFor({ ip: '127.0.0.1' });

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(HttpException);
    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '1');
  });

  it('uses account key when identity is present', async () => {
    const store = { increment: vi.fn(async () => 1), reset: vi.fn() };
    const guard = new SlidingWindowRateLimitGuard(store, cfg as never);
    const { ctx } = contextFor({ user: { id: 'user-1' } });

    await guard.canActivate(ctx);

    const key = (store.increment.mock.calls as unknown[][])[0]?.[0];
    expect(String(key ?? '')).toContain(':account:');
  });
});
