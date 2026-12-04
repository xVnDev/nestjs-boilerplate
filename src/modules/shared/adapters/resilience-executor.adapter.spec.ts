/**
 * @file Tests for {@link ResilienceExecutorAdapter}.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  ResilienceExecutorAdapter,
  type ResilienceFallback,
} from './resilience-executor.adapter.js';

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

    await expect(adapter.execute(operation, 'svc')).resolves.toEqual({
      ok: true,
    });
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
    await expect(adapter.execute(async () => 'x', 'svc')).rejects.toThrow(
      'boom',
    );
  });

  it('emits structured state-change events without PII', async () => {
    const states: Array<'CLOSED' | 'OPEN' | 'HALF_OPEN'> = ['CLOSED', 'OPEN'];
    const breaker = {
      execute: vi.fn(async () => {
        throw new Error('Circuit breaker is OPEN');
      }),
      state: vi.fn(() => states[Math.min(states.length - 1, 1)]),
    };
    const onStateChange = vi.fn();
    const adapter = new ResilienceExecutorAdapter(breaker, config, undefined, {
      onStateChange,
      now: () => new Date('2026-01-01T00:00:00.000Z'),
    });

    await expect(adapter.execute(async () => 'x', 'svc:key')).rejects.toThrow();

    expect(onStateChange).toHaveBeenCalledWith({
      key: 'svc:key',
      previous: 'CLOSED',
      current: 'OPEN',
      at: '2026-01-01T00:00:00.000Z',
    });
    expect(JSON.stringify(onStateChange.mock.calls)).not.toMatch(
      /password|email|token/i,
    );
  });

  it('uses the current time when no clock is provided', async () => {
    const breaker = {
      execute: vi.fn(async () => {
        throw new Error('Circuit breaker is OPEN');
      }),
      state: vi.fn(() => 'OPEN' as const),
    };
    const onStateChange = vi.fn();
    const adapter = new ResilienceExecutorAdapter(breaker, config, undefined, {
      onStateChange,
    });

    await expect(adapter.execute(async () => 'x', 'svc:key')).rejects.toThrow();

    expect(onStateChange).toHaveBeenCalledTimes(1);
    const event = onStateChange.mock.calls[0][0] as { at: string };
    expect(new Date(event.at).toISOString()).toBe(event.at);
  });
});
