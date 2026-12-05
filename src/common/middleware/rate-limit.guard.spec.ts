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

  it('falls back to response.header when setHeader is unavailable', async () => {
    const store = { increment: vi.fn(async () => 3), reset: vi.fn() };
    const guard = new SlidingWindowRateLimitGuard(store, cfg as never);
    const header = vi.fn();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ ip: '127.0.0.1' }),
        getResponse: () => ({ header }),
      }),
    } as never;

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(HttpException);
    expect(header).toHaveBeenCalledWith('Retry-After', '1');
  });

  it('bypasses the store when the guard is disabled', async () => {
    const store = { increment: vi.fn(async () => 99), reset: vi.fn() };
    const guard = new SlidingWindowRateLimitGuard(store, {
      ...cfg,
      slidingWindow: { ...cfg.slidingWindow, enabled: false },
    } as never);
    const { ctx } = contextFor({ ip: '127.0.0.1' });

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(store.increment).not.toHaveBeenCalled();
  });

  it('prefers the first x-forwarded-for hop for the IP key', async () => {
    const store = { increment: vi.fn(async () => 1), reset: vi.fn() };
    const guard = new SlidingWindowRateLimitGuard(store, cfg as never);
    const { ctx } = contextFor({
      headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' },
    });

    await guard.canActivate(ctx);

    const key = (store.increment.mock.calls as unknown[][])[0]?.[0];
    expect(String(key ?? '')).toContain('203.0.113.7');
  });

  it('uses account key when identity is present', async () => {
    const store = { increment: vi.fn(async () => 1), reset: vi.fn() };
    const guard = new SlidingWindowRateLimitGuard(store, cfg as never);
    const { ctx } = contextFor({ user: { id: 'user-1' } });

    await guard.canActivate(ctx);

    const key = (store.increment.mock.calls as unknown[][])[0]?.[0];
    expect(String(key ?? '')).toContain(':account:');
  });

  it('records rejection metric with route template when blocked', async () => {
    const store = { increment: vi.fn(async () => 3), reset: vi.fn() };
    const metrics = { recordRateLimitRejection: vi.fn() } as any;
    const guard = new SlidingWindowRateLimitGuard(store, cfg as never, metrics);
    const { ctx } = contextFor({
      ip: '127.0.0.1',
      route: { path: '/:id' },
      baseUrl: '/users',
    });

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(HttpException);
    expect(metrics.recordRateLimitRejection).toHaveBeenCalledWith('/users/:id');
  });

  it('falls back to request path when route template is missing', async () => {
    const store = { increment: vi.fn(async () => 3), reset: vi.fn() };
    const metrics = { recordRateLimitRejection: vi.fn() } as any;
    const guard = new SlidingWindowRateLimitGuard(store, cfg as never, metrics);
    const { ctx } = contextFor({ ip: '127.0.0.1', path: '/raw/path' });

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(HttpException);
    expect(metrics.recordRateLimitRejection).toHaveBeenCalledWith('/raw/path');
  });

  it('uses unmatched route when no path is available', async () => {
    const store = { increment: vi.fn(async () => 3), reset: vi.fn() };
    const metrics = { recordRateLimitRejection: vi.fn() } as any;
    const guard = new SlidingWindowRateLimitGuard(store, cfg as never, metrics);
    const { ctx } = contextFor({ ip: '127.0.0.1' });

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(HttpException);
    expect(metrics.recordRateLimitRejection).toHaveBeenCalledWith('unmatched');
  });
});
