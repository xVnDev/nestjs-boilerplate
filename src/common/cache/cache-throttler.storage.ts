import { Injectable } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { CacheService } from './cache.service.js';

/**
 * The record the guard reads back from `increment()`: how many requests the
 * client made in the current window, when that window ends and, while blocked,
 * when the block ends.
 */
type ThrottlerStorageRecord = Awaited<
  ReturnType<ThrottlerStorage['increment']>
>;

/**
 * One client's counter for one throttler window, stored as a single cache
 * entry so a read-modify-write touches the shared store once.
 */
interface Counter {
  /** Requests counted in the window, including the one that caused a block. */
  totalHits: number;
  /** Epoch milliseconds at which the window ends. */
  expiresAt: number;
  /** Epoch milliseconds at which the block ends; `0` while not blocked. */
  blockExpiresAt: number;
}

/** Prefix of the cache keys, so counters never collide with cached values. */
const KEY_PREFIX = 'throttle';

/** Whole seconds until `epoch`, never negative, as the guard expects. */
const secondsUntil = (epoch: number, now: number): number =>
  Math.max(0, Math.ceil((epoch - now) / 1000));

/**
 * Rate limit counters kept in the shared cache instead of process memory.
 *
 * `ThrottlerStorageService`, the default, counts in a `Map` per process: with
 * several app instances each one keeps its own budget, and every restart or
 * deploy resets every counter. This storage keeps each counter in
 * `CacheService`, so instances behind the same Redis count together and a
 * deploy does not hand clients a fresh budget.
 *
 * Without `CACHE_REDIS_URL`, `REDIS_URL` or the shared `REDIS_*` settings the
 * cache is in memory, and this storage behaves like the default one.
 *
 * The counter for a throttler is stored under `<prefix>:<name>:<key>`, where
 * `key` already identifies the route and the tracked client (IP address, or
 * the account `getTracker` builds). The entry lives until the end of the
 * window, or until the end of the block when one runs longer.
 *
 * Reading, counting and writing are three steps, so two instances handling the
 * same client at the same moment can read the same count and both write it
 * back: the shared count can fall behind the requests sent. That is enough for
 * abuse protection, where a little slack is acceptable. When every request
 * must be counted exactly, replace this class with one built on `ioredis` and
 * a Lua script (`INCR` plus `PEXPIRE`) that increments atomically.
 */
@Injectable()
export class CacheThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly cache: CacheService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const now = Date.now();
    const cacheKey = `${KEY_PREFIX}:${throttlerName}:${key}`;
    const stored = await this.cache.get<Counter>(cacheKey);

    // A block outlives the window it started in: keep refusing the client
    // until it ends, even when the window has already rolled over.
    if (stored && stored.blockExpiresAt > now) {
      return {
        totalHits: stored.totalHits,
        timeToExpire: secondsUntil(stored.expiresAt, now),
        isBlocked: true,
        timeToBlockExpire: secondsUntil(stored.blockExpiresAt, now),
      };
    }

    // The window is over, or the block just ended: start the client on a
    // fresh budget instead of carrying the hits that caused the block.
    const counter: Counter =
      stored && stored.expiresAt > now && stored.blockExpiresAt === 0
        ? stored
        : { totalHits: 0, expiresAt: now + ttl, blockExpiresAt: 0 };

    // Without a block duration the client is refused only until the window
    // ends, so the limit is checked before counting this request.
    if (blockDuration <= 0) {
      if (counter.totalHits >= limit) {
        return {
          // Report the refused request without storing it, so it does not
          // keep the client blocked past the end of the window.
          totalHits: counter.totalHits + 1,
          timeToExpire: secondsUntil(counter.expiresAt, now),
          isBlocked: true,
          timeToBlockExpire: secondsUntil(counter.expiresAt, now),
        };
      }

      counter.totalHits += 1;
      await this.save(cacheKey, counter, now);

      return {
        totalHits: counter.totalHits,
        timeToExpire: secondsUntil(counter.expiresAt, now),
        isBlocked: false,
        timeToBlockExpire: 0,
      };
    }

    counter.totalHits += 1;
    // The first request over the limit starts the block.
    if (counter.totalHits > limit) {
      counter.blockExpiresAt = now + blockDuration;
    }
    await this.save(cacheKey, counter, now);

    const isBlocked = counter.blockExpiresAt > now;

    return {
      totalHits: counter.totalHits,
      timeToExpire: secondsUntil(counter.expiresAt, now),
      isBlocked,
      timeToBlockExpire: isBlocked
        ? secondsUntil(counter.blockExpiresAt, now)
        : 0,
    };
  }

  /** Write the counter for as long as it is still needed. */
  private save(cacheKey: string, counter: Counter, now: number) {
    const ttl = Math.max(counter.expiresAt, counter.blockExpiresAt) - now;

    return this.cache.set(cacheKey, counter, ttl);
  }
}
