/**
 * @file Sliding-window rate-limit storage port.
 *
 * Narrow port used by the sliding-window guard. Keys are caller-provided
 * (already hashed/scoped) so this port stays storage-focused.
 */

export interface RateLimitStore {
  /**
   * Records one hit for `key` and returns the current count in the window.
   *
   * @param key - Storage key.
   * @param windowMs - Rolling window size in milliseconds.
   * @param now - Current timestamp in milliseconds.
   */
  increment(key: string, windowMs: number, now: number): Promise<number>;

  /**
   * Clears all recorded hits for `key`.
   *
   * @param key - Storage key.
   */
  reset(key: string): Promise<void>;
}

export type RateLimitStorePort = RateLimitStore;
