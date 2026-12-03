/**
 * @file Pure sliding-window counter domain service.
 *
 * Tracks timestamps per key within a rolling window and evicts expired entries
 * on every read. Framework-free: no Nest, Redis, HTTP or timers.
 */

/**
 * Minimal clock contract used by the counter.
 *
 * Declared locally so the domain layer stays free of port imports.
 */
export interface SlidingWindowClock {
  now(): Date;
}

/**
 * Counts events within a rolling time window for arbitrary keys.
 *
 * Timestamps exactly at the window boundary (`now - windowMs`) are excluded.
 */
export class SlidingWindowCounter {
  private readonly events = new Map<string, number[]>();

  /**
   * @param clock - Clock used to obtain timestamps for recording.
   * @param windowMs - Rolling window size in milliseconds.
   */
  public constructor(
    private readonly clock: SlidingWindowClock,
    private readonly windowMs: number,
  ) {}

  /**
   * Records an event for `key` at the supplied time (defaults to clock now).
   *
   * @param key - Bucket key.
   * @param now - Optional timestamp override in milliseconds.
   */
  public record(key: string, now: number = this.nowMs()): void {
    const timestamps = this.events.get(key) ?? [];
    timestamps.push(now);
    this.events.set(key, this.prune(timestamps, now));
  }

  /**
   * Counts events for `key` inside the rolling window ending at `now`.
   *
   * @param key - Bucket key.
   * @param now - Current timestamp in milliseconds.
   * @returns Number of events strictly inside the window.
   */
  public count(key: string, now: number = this.nowMs()): number {
    const timestamps = this.events.get(key);
    if (!timestamps) return 0;
    const active = this.prune(timestamps, now);
    if (active.length === 0) {
      this.events.delete(key);
      return 0;
    }
    this.events.set(key, active);
    return active.length;
  }

  /**
   * Clears all recorded events for `key`.
   *
   * @param key - Bucket key.
   */
  public reset(key: string): void {
    this.events.delete(key);
  }

  private nowMs(): number {
    return this.clock.now().getTime();
  }

  private prune(timestamps: number[], now: number): number[] {
    const threshold = now - this.windowMs;
    return timestamps.filter((timestamp) => timestamp > threshold);
  }
}
