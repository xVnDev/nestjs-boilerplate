/**
 * @file In-memory {@link RateLimitStore} adapter.
 *
 * Production-shaped fallback backed by the pure sliding-window counter.
 */

import type { Clock } from '../ports/clock.port.js';
import { SlidingWindowCounter } from '../domain/sliding-window-counter.js';
import type { RateLimitStore } from '../ports/rate-limit-store.port.js';

export class RateLimitMemoryAdapter implements RateLimitStore {
  private readonly counters = new Map<string, SlidingWindowCounter>();

  public constructor(private readonly clock: Clock) {}

  public async increment(
    key: string,
    windowMs: number,
    now: number,
  ): Promise<number> {
    const counter = this.getCounter(windowMs);
    counter.record(key, now);
    return counter.count(key, now);
  }

  public async reset(key: string): Promise<void> {
    for (const counter of this.counters.values()) {
      counter.reset(key);
    }
  }

  private getCounter(windowMs: number): SlidingWindowCounter {
    const counterKey = String(windowMs);
    let counter = this.counters.get(counterKey);
    if (!counter) {
      counter = new SlidingWindowCounter(this.clock, windowMs);
      this.counters.set(counterKey, counter);
    }
    return counter;
  }
}
