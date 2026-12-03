/**
 * @file Tests for {@link SlidingWindowCounter}.
 */

import { describe, expect, it, vi } from 'vitest';
import { SlidingWindowCounter } from './sliding-window-counter.js';

describe('SlidingWindowCounter', () => {
  it('counts a burst at t=0 fully', () => {
    const clock = { now: vi.fn(() => new Date(0)) };
    const counter = new SlidingWindowCounter(clock, 1_000);

    counter.record('ip:1', 0);
    counter.record('ip:1', 1);
    counter.record('ip:1', 999);

    expect(counter.count('ip:1', 999)).toBe(3);
  });

  it('excludes timestamps exactly at the window boundary', () => {
    const clock = { now: vi.fn(() => new Date(1_000)) };
    const counter = new SlidingWindowCounter(clock, 1_000);

    counter.record('ip:1', 0);
    counter.record('ip:1', 1);

    expect(counter.count('ip:1', 1_000)).toBe(1);
  });

  it('reset clears only the given key', () => {
    const clock = { now: vi.fn(() => new Date(100)) };
    const counter = new SlidingWindowCounter(clock, 1_000);

    counter.record('a', 100);
    counter.record('b', 100);
    counter.reset('a');

    expect(counter.count('a', 100)).toBe(0);
    expect(counter.count('b', 100)).toBe(1);
  });

  it('drops a key once every timestamp leaves the window', () => {
    const clock = { now: vi.fn(() => new Date(10_000)) };
    const counter = new SlidingWindowCounter(clock, 1_000);

    counter.record('ip:1', 0);

    expect(counter.count('ip:1', 10_000)).toBe(0);
    expect(counter.count('ip:1', 10_000)).toBe(0);
  });

  it('drives timestamps through an injected clock', () => {
    const clock = { now: vi.fn(() => new Date(5_000)) };
    const counter = new SlidingWindowCounter(clock, 1_000);

    counter.record('ip:1');
    counter.record('ip:1', 4_500);

    expect(clock.now).toHaveBeenCalled();
    expect(counter.count('ip:1')).toBe(2);
  });
});
