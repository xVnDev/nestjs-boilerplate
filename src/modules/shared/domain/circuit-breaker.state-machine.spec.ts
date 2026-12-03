/**
 * @file Tests for {@link CircuitBreaker}.
 */

import { describe, expect, it, vi } from 'vitest';
import { CircuitBreaker } from './circuit-breaker.js';

function clockAt(times: number[]) {
  let index = 0;
  return {
    now: vi.fn(() => new Date(times[Math.min(index++, times.length - 1)] ?? 0)),
  };
}

describe('CircuitBreaker', () => {
  it('transitions CLOSED -> OPEN at threshold', () => {
    const clock = { now: vi.fn(() => new Date(0)) };
    const breaker = new CircuitBreaker(clock, {
      failureThreshold: 2,
      resetTimeoutMs: 100,
    });

    breaker.onFailure(0);
    expect(breaker.state(0)).toBe('CLOSED');
    breaker.onFailure(1);
    expect(breaker.state(1)).toBe('OPEN');
    expect(breaker.canExecute(1)).toBe(false);
  });

  it('transitions OPEN -> HALF_OPEN after timeout', () => {
    const clock = { now: vi.fn(() => new Date(0)) };
    const breaker = new CircuitBreaker(clock, {
      failureThreshold: 1,
      resetTimeoutMs: 100,
    });

    breaker.onFailure(0);
    expect(breaker.state(99)).toBe('OPEN');
    expect(breaker.state(100)).toBe('HALF_OPEN');
  });

  it('transitions HALF_OPEN -> OPEN on failed probe', () => {
    const clock = { now: vi.fn(() => new Date(0)) };
    const breaker = new CircuitBreaker(clock, {
      failureThreshold: 1,
      resetTimeoutMs: 100,
      halfOpenMaxCalls: 1,
    });

    breaker.onFailure(0);
    expect(breaker.state(100)).toBe('HALF_OPEN');
    expect(breaker.canExecute(100)).toBe(true);
    breaker.onFailure(101);
    expect(breaker.state(101)).toBe('OPEN');
  });

  it('transitions HALF_OPEN -> CLOSED on success and resets failures', () => {
    const clock = { now: vi.fn(() => new Date(0)) };
    const breaker = new CircuitBreaker(clock, {
      failureThreshold: 2,
      resetTimeoutMs: 100,
      halfOpenMaxCalls: 1,
    });

    breaker.onFailure(0);
    breaker.onFailure(1);
    expect(breaker.state(101)).toBe('HALF_OPEN');
    expect(breaker.canExecute(101)).toBe(true);
    breaker.onSuccess();
    expect(breaker.state(102)).toBe('CLOSED');

    breaker.onFailure(103);
    expect(breaker.state(103)).toBe('CLOSED');
  });

  it('denies extra probes once the half-open budget is spent', () => {
    const clock = { now: vi.fn(() => new Date(0)) };
    const breaker = new CircuitBreaker(clock, {
      failureThreshold: 1,
      resetTimeoutMs: 100,
      halfOpenMaxCalls: 1,
    });

    breaker.onFailure(0);
    expect(breaker.state(100)).toBe('HALF_OPEN');
    expect(breaker.canExecute(100)).toBe(true);
    expect(breaker.canExecute(100)).toBe(false);
  });

  it('uses injected clock for default time', () => {
    const clock = clockAt([10, 20, 120]);
    const breaker = new CircuitBreaker(clock, {
      failureThreshold: 1,
      resetTimeoutMs: 100,
    });

    breaker.onFailure();
    expect(breaker.state()).toBe('OPEN');
    expect(breaker.state()).toBe('HALF_OPEN');
    expect(clock.now).toHaveBeenCalled();
  });
});
