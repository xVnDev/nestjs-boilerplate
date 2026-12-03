/**
 * @file Tests for {@link ResilienceExecutorAdapter}.
 */

import { describe, expect, it, vi } from 'vitest';
import { ResilienceExecutorAdapter, type ResilienceFallback } from './resilience-executor.adapter.js';

describe('ResilienceExecutorAdapter', () => {
  const config = {
    failureThreshold: 2,
    resetTimeoutMs: 1000,
    halfOpenMaxCalls: 1,
    enabled: true,
  };

  it('returns fallback value when breaker is OPEN', async () => {
    const breaker = {
      execute: vi.fn(async () => {
        throw new Error('Circuit breaker is OPEN');
      }),
      state: vi.fn(() => 'OPEN' as const),
    };
    const fallback = {
      get: vi.fn(async () => ({ ok: true })),
    } as unknown as ResilienceFallback;
    const operation = vi.fn(async () => ({ ok: false }));
    const adapter = new ResilienceExecutorAdapter(breaker, config, fallback);

    await expect(adapter.execute(operation, 'svc')).resolves.toEqual({ ok: true });
    expect(breaker.execute).toHaveBeenCalledTimes(1);
    expect(operation).not.toHaveBeenCalled();
    expect(fallback.get).toHaveBeenCalledWith('svc');
  });

  it('bypasses breaker when disabled', async () => {
    const breaker = { execute: vi.fn(), state: vi.fn(() => 'CLOSED' as const) };
    const operation = vi.fn(async () => 'ok');
    const adapter = new ResilienceExecutorAdapter(breaker, {
      ...config,
      enabled: false,
    });

    await expect(adapter.execute(operation, 'svc')).resolves.toBe('ok');
    expect(breaker.execute).not.toHaveBeenCalled();
  });

  it('rethrows non-open errors', async () => {
    const breaker = {
      execute: vi.fn(async () => {
        throw new Error('boom');
      }),
      state: vi.fn(() => 'CLOSED' as const),
    };
    const adapter = new ResilienceExecutorAdapter(breaker, config);
    await expect(adapter.execute(async () => 'x', 'svc')).rejects.toThrow('boom');
  });
});
