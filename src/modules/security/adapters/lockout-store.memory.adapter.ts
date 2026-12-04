/**
 * @file In-memory lockout store fallback adapter.
 */

import { hashLockoutKey } from '../domain/ports/lockout-store.port.js';
import type {
  LockoutState,
  LockoutStorePort,
} from '../domain/ports/lockout-store.port.js';
import { LockoutPolicy, type LockoutLevel } from '../domain/lockout-policy.js';

interface StoredEntry {
  failures: number;
  firstFailureAt: number;
  lockedUntil: number | null;
  lockoutLevel: LockoutLevel | null;
  temporaryLockCount: number;
}

interface MemoryClock {
  now(): Date | number;
}

interface MemoryOptions {
  maxFailedAttempts?: number;
  windowSeconds?: number;
  lockSeconds?: number;
  temporaryLockSeconds?: number;
  permanentAfterCycles?: number;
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
      'temporaryLockSeconds' in (value as Record<string, unknown>) ||
      'permanentAfterCycles' in (value as Record<string, unknown>) ||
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
        if (o.temporaryLockSeconds !== undefined)
          opts.temporaryLockSeconds = o.temporaryLockSeconds;
        if (o.permanentAfterCycles !== undefined)
          opts.permanentAfterCycles = o.permanentAfterCycles;
        if (o.lock !== undefined) opts.lock = o.lock;
        if (o.namespace) opts.namespace = o.namespace;
      } else if (typeof arg === 'number') {
        if (opts.maxFailedAttempts === undefined) opts.maxFailedAttempts = arg;
        else if (opts.windowSeconds === undefined) opts.windowSeconds = arg;
        else if (opts.lockSeconds === undefined) opts.lockSeconds = arg;
        else if (opts.permanentAfterCycles === undefined)
          opts.permanentAfterCycles = arg;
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
      temporaryLockSeconds:
        opts.temporaryLockSeconds ?? opts.lockSeconds ?? opts.lock,
      permanentAfterCycles: opts.permanentAfterCycles,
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
    const decision = this.policy.registerFailure(
      {
        failedAttempts: existing?.failures ?? 0,
        firstFailedAt: existing?.firstFailureAt ?? null,
        lockedUntil: existing?.lockedUntil ?? null,
        lockoutLevel: existing?.lockoutLevel ?? null,
        temporaryLockCount: existing?.temporaryLockCount ?? 0,
      },
      current,
    );

    const next: StoredEntry = {
      failures: decision.failedAttempts,
      firstFailureAt:
        existing?.firstFailureAt &&
        decision.failedAttempts > 0 &&
        !this.policy.isWindowExpired(existing.firstFailureAt, current)
          ? existing.firstFailureAt
          : decision.failedAttempts > 0
            ? current
            : 0,
      lockedUntil: decision.lockedUntil,
      lockoutLevel: decision.level,
      temporaryLockCount: decision.temporaryLockCount,
    };
    // preserve original first failure in window when policy incremented
    if (existing && decision.failedAttempts > (existing.failures ?? 0)) {
      if (!this.policy.isWindowExpired(existing.firstFailureAt, current)) {
        next.firstFailureAt = existing.firstFailureAt;
      }
    }
    this.store.set(key, next);
    return decision.failedAttempts;
  }

  public async isLocked(
    identifier: string,
    now?: number | Date,
  ): Promise<boolean> {
    const current = now === undefined ? this.now() : toMillis(now);
    const key = this.keyOf(identifier);
    const entry = this.store.get(key);
    if (!entry) return false;
    const decision = this.policy.evaluate(
      {
        failedAttempts: entry.failures,
        firstFailedAt: entry.firstFailureAt,
        lockedUntil: entry.lockedUntil,
        lockoutLevel: entry.lockoutLevel,
        temporaryLockCount: entry.temporaryLockCount,
      },
      current,
    );
    if (!decision.locked && entry.lockoutLevel === 'temporary') {
      // temporary lock expired: keep temporaryLockCount for escalation, clear lock
      this.store.set(key, {
        ...entry,
        lockedUntil: null,
        lockoutLevel: null,
        failures: decision.failedAttempts,
      });
    }
    return decision.locked;
  }

  public async getState(
    identifier: string,
    now?: number | Date,
  ): Promise<LockoutState | null> {
    const current = now === undefined ? this.now() : toMillis(now);
    const key = this.keyOf(identifier);
    const entry = this.store.get(key);
    if (!entry) return null;
    const decision = this.policy.evaluate(
      {
        failedAttempts: entry.failures,
        firstFailedAt: entry.firstFailureAt,
        lockedUntil: entry.lockedUntil,
        lockoutLevel: entry.lockoutLevel,
        temporaryLockCount: entry.temporaryLockCount,
      },
      current,
    );
    return {
      failedAttempts: decision.failedAttempts,
      firstFailedAt: entry.firstFailureAt,
      lockedUntil: decision.lockedUntil,
      lockoutLevel: decision.level,
      temporaryLockCount: decision.temporaryLockCount,
    };
  }

  public async reset(identifier: string): Promise<void> {
    this.store.delete(this.keyOf(identifier));
  }
}

// Backwards-compatible alias.
export const MemoryLockoutStoreAdapter = InMemoryLockoutStoreAdapter;
