import { Inject, Injectable } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';

/**
 * Read-through access to the shared cache with single-flight loading.
 *
 * Wrap expensive work in `getOrSet()` instead of calling `get()` and `set()`
 * yourself: concurrent calls for the same key in this process share one
 * in-flight computation, so a hot key that expires sends one query to the
 * database instead of one per request.
 *
 * The single flight is local to the process. With several app instances, each
 * one runs the factory once; add a distributed lock (or jittered TTLs) when
 * exactly one instance may compute the value.
 */
@Injectable()
export class CacheService {
  constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {}

  get<T>(key: string): Promise<T | undefined> {
    return this.cache.get<T>(key);
  }

  set<T>(key: string, value: T, ttl?: number): Promise<T> {
    return this.cache.set(key, value, ttl);
  }

  del(key: string): Promise<boolean> {
    return this.cache.del(key);
  }

  /**
   * Return the cached value for `key`, or run `factory` once and cache its
   * result. `ttl` overrides the default `CACHE_TTL_MS` for this entry.
   *
   * `cache-manager`'s `wrap()` coalesces the whole read-and-load, so the
   * factory, the cache read and the write all happen once while callers wait.
   */
  getOrSet<T>(
    key: string,
    factory: () => T | Promise<T>,
    ttl?: number,
  ): Promise<T> {
    return this.cache.wrap(key, factory, ttl);
  }
}
