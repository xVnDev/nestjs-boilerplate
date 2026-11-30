/**
 * @file In-memory lockout store fallback adapter.
 */

import { hashLockoutKey } from '../domain/ports/lockout-store.port.js';
import type { LockoutStorePort } from '../domain/ports/lockout-store.port.js';
import { LockoutPolicy } from '../domain/lockout-policy.js';

interface StoredEntry {
  failures: number;
  firstFailureAt: number;
}

interface MemoryClock {
  now(): Date | number;
}

interface MemoryOptions {
  maxFailedAttempts?: number;
  windowSeconds?: number;
  lockSeconds?: number;
  maxAttempts?: number;
  window?: number;
  lock?: number;
  clock?: MemoryClock | { now(): Date | number };
  namespace?: string;
}

function toMillis(now: Date | number): number {
  return now instanceof Date ? now.getTime() : Number(now);
}

function isClock(value: unknown): value is { now(): Date | number } {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as { now?: unknown }).now === 'function'
  );
}

function isOptions(value: unknown): value is MemoryOptions {
  return (
    !!value &&
    typeof value === 'object' &&
    !isClock(value) &&
    ('maxFailedAttempts' in (value as Record<string, unknown>) ||
      'windowSeconds' in (value as Record<string, unknown>) ||
      'lockSeconds' in (value as Record<string, unknown>) ||
      'maxAttempts' in (value as Record<string, unknown>) ||
      'clock' in (value as Record<string, unknown>) ||
      'namespace' in (value as Record<string, unknown>))
  );
}

export class InMemoryLockoutStoreAdapter implements LockoutStorePort {
  private readonly store = new Map<string, StoredEntry>();
  private readonly clock: { now(): Date | number };
  private readonly policy: LockoutPolicy;
  private readonly namespace: string;

  public constructor(...args: unknown[]) {
    const opts: MemoryOptions = {};
    for (const arg of args) {
      if (arg === undefined) continue;
      if (isClock(arg)) {
        opts.clock = arg as MemoryOptions['clock'];
      } else if (isOptions(arg)) {
        const o = arg as MemoryOptions;
        if (o.clock) opts.clock = o.clock;
        if (o.maxFailedAttempts !== undefined)
          opts.maxFailedAttempts = o.maxFailedAttempts;
        if (o.maxAttempts !== undefined) opts.maxAttempts = o.maxAttempts;
        if (o.windowSeconds !== undefined) opts.windowSeconds = o.windowSeconds;
        if (o.window !== undefined) opts.window = o.window;
        if (o.lockSeconds !== undefined) opts.lockSeconds = o.lockSeconds;
        if (o.lock !== undefined) opts.lock = o.lock;
        if (o.namespace) opts.namespace = o.namespace;
      } else if (typeof arg === 'number') {
        // positional: maxFailedAttempts, windowSeconds, lockSeconds
        if (opts.maxFailedAttempts === undefined) opts.maxFailedAttempts = arg;
        else if (opts.windowSeconds === undefined) opts.windowSeconds = arg;
        else if (opts.lockSeconds === undefined) opts.lockSeconds = arg;
      } else if (typeof arg === 'string') {
        opts.namespace = arg;
      }
    }

    this.clock = (opts.clock as { now(): Date | number }) ?? {
      now: () => Date.now(),
    };
    this.policy = new LockoutPolicy({
      maxFailedAttempts: opts.maxFailedAttempts ?? opts.maxAttempts,
      windowSeconds: opts.windowSeconds ?? opts.window,
      lockSeconds: opts.lockSeconds ?? opts.lock,
    });
    this.namespace = opts.namespace ?? 'nestjs-ddd:lockout';
  }

  private now(): number {
    return toMillis(this.clock.now());
  }

  private keyOf(identifier: string): string {
    return `${this.namespace}:${hashLockoutKey(identifier)}`;
  }

  public async recordFailure(
    identifier: string,
    now?: number | Date,
  ): Promise<number> {
    const current = now === undefined ? this.now() : toMillis(now);
    const key = this.keyOf(identifier);
    const existing = this.store.get(key);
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
    this.store.set(key, { failures, firstFailureAt: first });
    return failures;
  }

  public async isLocked(
    identifier: string,
    now?: number | Date,
  ): Promise<boolean> {
    const current = now === undefined ? this.now() : toMillis(now);
    const key = this.keyOf(identifier);
    const entry = this.store.get(key);
    if (!entry) return false;
    return this.policy.isLocked(entry.failures, entry.firstFailureAt, current);
  }

  public async reset(identifier: string): Promise<void> {
    this.store.delete(this.keyOf(identifier));
  }
}

// Backwards-compatible alias.
export const MemoryLockoutStoreAdapter = InMemoryLockoutStoreAdapter;
