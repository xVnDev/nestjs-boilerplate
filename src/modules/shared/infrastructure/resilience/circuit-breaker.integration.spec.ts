/**
 * @file Integration: circuit breaker state transitions via resilience executor.
 */

import { describe, expect, it, vi } from 'vitest';
import { InProcessCircuitBreakerAdapter } from './in-process-circuit-breaker.adapter.js';
import { ResilienceExecutorAdapter } from '../../adapters/resilience-executor.adapter.js';

describe('circuit breaker integration', () => {
  it('moves CLOSED -> OPEN -> HALF_OPEN -> CLOSED and emits state changes', async () => {
    let now = 0;
    const clock = { now: () => new Date(now) };
    const events: Array<{ previous: string; current: string; key: string }> =
      [];
    const breaker = new InProcessCircuitBreakerAdapter({
      failureThreshold: 2,
      resetTimeoutMs: 100,
      halfOpenMaxCalls: 1,
      clock,
    });
    const executor = new ResilienceExecutorAdapter(
      breaker,
      {
        failureThreshold: 2,
        resetTimeoutMs: 100,
        halfOpenMaxCalls: 1,
        enabled: true,
      },
      undefined,
      {
        onStateChange: (event) => {
          events.push({
            previous: event.previous,
            current: event.current,
            key: event.key,
          });
        },
        now: () => new Date(now),
      },
    );

    const failing = vi.fn(async () => {
      throw new Error('upstream down');
    });
    const healthy = vi.fn(async () => ({ ok: true, value: 42 }));

    await expect(executor.execute(failing, 'svc')).rejects.toThrow(
      'upstream down',
    );
    await expect(executor.execute(failing, 'svc')).rejects.toThrow(
      'upstream down',
    );
    expect(breaker.state('svc')).toBe('OPEN');

    await expect(executor.execute(healthy, 'svc')).rejects.toThrow(
      'Circuit breaker is OPEN',
    );
    expect(healthy).not.toHaveBeenCalled();

    now = 101;
    await expect(executor.execute(healthy, 'svc')).resolves.toEqual({
      ok: true,
      value: 42,
    });
    expect(breaker.state('svc')).toBe('CLOSED');

    expect(events).toEqual(
      expect.arrayContaining([
        { key: 'svc', previous: 'CLOSED', current: 'OPEN' },
        { key: 'svc', previous: 'OPEN', current: 'HALF_OPEN' },
        { key: 'svc', previous: 'HALF_OPEN', current: 'CLOSED' },
      ]),
    );
    expect(JSON.stringify(events)).not.toMatch(/password|email|secret|token/i);
  });
});
