/**
 * @file Redis/Keyv-backed lockout store adapter.
 */

import Keyv from 'keyv';
import { hashLockoutKey } from '../domain/ports/lockout-store.port.js';
import type { LockoutStorePort } from '../domain/ports/lockout-store.port.js';
import { LockoutPolicy } from '../domain/lockout-policy.js';

type KeyvLike = {
  get(key: string): Promise<unknown> | unknown;
  set(key: string, value: unknown, ttl?: number): Promise<unknown> | unknown;
  delete(key: string): Promise<boolean> | boolean;
  has?(key: string): Promise<boolean> | boolean;
};

interface StoredEntry {
  failures: number;
  firstFailureAt: number;
}

interface RedisOptions {
  keyv?: KeyvLike;
  namespace?: string;
  maxFailedAttempts?: number;
  windowSeconds?: number;
  lockSeconds?: number;
  maxAttempts?: number;
  window?: number;
  lock?: number;
  redisUrl?: string;
}

function toMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  return Number(value);
}

function isKeyvLike(value: unknown): value is KeyvLike {
  return (
    !!value &&
    typeof value === 'object' &&
    ('get' in (value as Record<string, unknown>) ||
      'set' in (value as Record<string, unknown>))
  );
}

function isOptions(value: unknown): value is RedisOptions {
  return (
    !!value &&
    typeof value === 'object' &&
    !isKeyvLike(value) &&
    ('keyv' in (value as Record<string, unknown>) ||
      'namespace' in (value as Record<string, unknown>) ||
      'maxFailedAttempts' in (value as Record<string, unknown>) ||
      'windowSeconds' in (value as Record<string, unknown>) ||
      'lockSeconds' in (value as Record<string, unknown>) ||
      'redisUrl' in (value as Record<string, unknown>))
  );
}

export class RedisLockoutStoreAdapter implements LockoutStorePort {
  private readonly keyv: KeyvLike;
  private readonly namespace: string;
  private readonly policy: LockoutPolicy;

  public constructor(...args: unknown[]) {
    const opts: RedisOptions = {};
    let keyv: KeyvLike | undefined;

    for (const arg of args) {
      if (arg === undefined) continue;
      if (isKeyvLike(arg) && !isOptions(arg)) {
        keyv = arg as KeyvLike;
      } else if (isOptions(arg)) {
        const o = arg as RedisOptions;
        if (o.keyv) keyv = o.keyv;
        if (o.namespace) opts.namespace = o.namespace;
        if (o.maxFailedAttempts !== undefined)
          opts.maxFailedAttempts = o.maxFailedAttempts;
        if (o.maxAttempts !== undefined) opts.maxAttempts = o.maxAttempts;
        if (o.windowSeconds !== undefined) opts.windowSeconds = o.windowSeconds;
        if (o.window !== undefined) opts.window = o.window;
        if (o.lockSeconds !== undefined) opts.lockSeconds = o.lockSeconds;
        if (o.lock !== undefined) opts.lock = o.lock;
        if (o.redisUrl && !keyv) {
          keyv = new Keyv() as unknown as KeyvLike;
        }
      } else if (typeof arg === 'number') {
        if (opts.maxFailedAttempts === undefined) opts.maxFailedAttempts = arg;
        else if (opts.windowSeconds === undefined) opts.windowSeconds = arg;
        else if (opts.lockSeconds === undefined) opts.lockSeconds = arg;
      } else if (typeof arg === 'string') {
        // could be namespace or redis url
        if (arg.startsWith('redis://') || arg.startsWith('rediss://')) {
          opts.redisUrl = arg;
          if (!keyv) keyv = new Keyv() as unknown as KeyvLike;
        } else {
          opts.namespace = arg;
        }
      }
    }

    this.keyv = keyv ?? (new Keyv() as unknown as KeyvLike);
    this.namespace = opts.namespace ?? 'nestjs-ddd:lockout';
    this.policy = new LockoutPolicy({
      maxFailedAttempts: opts.maxFailedAttempts ?? opts.maxAttempts,
      windowSeconds: opts.windowSeconds ?? opts.window,
      lockSeconds: opts.lockSeconds ?? opts.lock,
    });
  }

  private keyOf(identifier: string): string {
    return `${this.namespace}:${hashLockoutKey(identifier)}`;
  }

  private ttlMs(): number {
    return Math.max(this.policy.windowSeconds, this.policy.lockSeconds) * 1000;
  }

  public async recordFailure(
    identifier: string,
    now?: number | Date,
  ): Promise<number> {
    const current = now === undefined ? Date.now() : toMillis(now);
    const key = this.keyOf(identifier);
    let existing: StoredEntry | null = null;
    try {
      const raw = await this.keyv.get(key);
      if (raw && typeof raw === 'object') existing = raw as StoredEntry;
    } catch {
      existing = null;
    }
    let failures = 1;
    let first = current;
    if (existing) {
      if (
        current - existing.firstFailureAt <=
        this.policy.windowSeconds * 1000
      ) {
        failures = existing.failures + 1;
        first = existing.firstFailureAt;
      }
    }
    const entry: StoredEntry = { failures, firstFailureAt: first };
    try {
      await this.keyv.set(key, entry, this.ttlMs());
    } catch {
      // ignore
    }
    return failures;
  }

  public async isLocked(
    identifier: string,
    now?: number | Date,
  ): Promise<boolean> {
    const current = now === undefined ? Date.now() : toMillis(now);
    const key = this.keyOf(identifier);
    let existing: StoredEntry | null = null;
    try {
      const raw = await this.keyv.get(key);
      if (raw && typeof raw === 'object') existing = raw as StoredEntry;
    } catch {
      existing = null;
    }
    if (!existing) return false;
    return this.policy.isLocked(
      existing.failures,
      existing.firstFailureAt,
      current,
    );
  }

  public async reset(identifier: string): Promise<void> {
    try {
      await this.keyv.delete(this.keyOf(identifier));
    } catch {
      // ignore
    }
  }
}

// Backwards-compatible aliases.
export const KeyvLockoutStoreAdapter = RedisLockoutStoreAdapter;
export const LockoutStoreRedisAdapter = RedisLockoutStoreAdapter;
