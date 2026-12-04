/**
 * @file Redis/Keyv-backed lockout store adapter.
 */

import { hashLockoutKey } from '../domain/ports/lockout-store.port.js';
import type {
  LockoutState,
  LockoutStorePort,
} from '../domain/ports/lockout-store.port.js';
import { LockoutPolicy, type LockoutLevel } from '../domain/lockout-policy.js';
import {
  resolveKeyvArgs,
  type KeyvLike as KeyvLikeType,
} from '../../../common/keyv/keyv-adapter.utils.js';

type KeyvLike = KeyvLikeType;

interface StoredEntry {
  failures: number;
  firstFailureAt: number;
  lockedUntil: number | null;
  lockoutLevel: LockoutLevel | null;
  temporaryLockCount: number;
}

function toMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  return Number(value);
}

export class RedisLockoutStoreAdapter implements LockoutStorePort {
  private readonly keyv: KeyvLike;
  private readonly namespace: string;
  private readonly policy: LockoutPolicy;

  public constructor(...args: unknown[]) {
    const resolved = resolveKeyvArgs(args, [
      'namespace',
      'maxFailedAttempts',
      'maxAttempts',
      'windowSeconds',
      'window',
      'lockSeconds',
      'temporaryLockSeconds',
      'permanentAfterCycles',
      'lock',
      'redisUrl',
    ]);
    this.keyv = resolved.keyv;
    this.namespace = resolved.namespace ?? 'nestjs-ddd:lockout';
    const opts = resolved.options;
    const policyOpts: Record<string, unknown> = { ...opts };
    if (
      resolved.numbers[0] !== undefined &&
      policyOpts.maxFailedAttempts === undefined
    ) {
      policyOpts.maxFailedAttempts = resolved.numbers[0];
    }
    if (
      resolved.numbers[1] !== undefined &&
      policyOpts.windowSeconds === undefined
    ) {
      policyOpts.windowSeconds = resolved.numbers[1];
    }
    if (
      resolved.numbers[2] !== undefined &&
      policyOpts.temporaryLockSeconds === undefined &&
      policyOpts.lockSeconds === undefined
    ) {
      policyOpts.lockSeconds = resolved.numbers[2];
    }
    if (
      resolved.numbers[3] !== undefined &&
      policyOpts.permanentAfterCycles === undefined
    ) {
      policyOpts.permanentAfterCycles = resolved.numbers[3];
    }
    this.policy = new LockoutPolicy(policyOpts);
  }

  private keyOf(identifier: string): string {
    return `${this.namespace}:${hashLockoutKey(identifier)}`;
  }

  private ttlMs(): number {
    // keep state long enough for escalation window; permanent lockout is explicit reset
    return (
      Math.max(this.policy.windowSeconds, this.policy.temporaryLockSeconds) *
      1000 *
      10
    );
  }

  private async read(key: string): Promise<StoredEntry | null> {
    try {
      const raw = await this.keyv.get(key);
      if (raw && typeof raw === 'object') return raw as StoredEntry;
    } catch {
      return null;
    }
    return null;
  }

  public async recordFailure(
    identifier: string,
    now?: number | Date,
  ): Promise<number> {
    const current = now === undefined ? Date.now() : toMillis(now);
    const key = this.keyOf(identifier);
    const existing = await this.read(key);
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
    if (existing && decision.failedAttempts > (existing.failures ?? 0)) {
      if (!this.policy.isWindowExpired(existing.firstFailureAt, current)) {
        next.firstFailureAt = existing.firstFailureAt;
      }
    }
    try {
      await this.keyv.set(key, next, this.ttlMs());
    } catch {
      // ignore
    }
    return decision.failedAttempts;
  }

  public async isLocked(
    identifier: string,
    now?: number | Date,
  ): Promise<boolean> {
    const current = now === undefined ? Date.now() : toMillis(now);
    const key = this.keyOf(identifier);
    const existing = await this.read(key);
    if (!existing) return false;
    const decision = this.policy.evaluate(
      {
        failedAttempts: existing.failures,
        firstFailedAt: existing.firstFailureAt,
        lockedUntil: existing.lockedUntil,
        lockoutLevel: existing.lockoutLevel,
        temporaryLockCount: existing.temporaryLockCount,
      },
      current,
    );
    if (!decision.locked && existing.lockoutLevel === 'temporary') {
      try {
        await this.keyv.set(
          key,
          {
            ...existing,
            lockoutLevel: null,
            lockedUntil: null,
            failures: decision.failedAttempts,
          },
          this.ttlMs(),
        );
      } catch {
        // ignore
      }
    }
    return decision.locked;
  }

  public async getState(
    identifier: string,
    now?: number | Date,
  ): Promise<LockoutState | null> {
    const current = now === undefined ? Date.now() : toMillis(now);
    const existing = await this.read(this.keyOf(identifier));
    if (!existing) return null;
    const decision = this.policy.evaluate(
      {
        failedAttempts: existing.failures,
        firstFailedAt: existing.firstFailureAt,
        lockedUntil: existing.lockedUntil,
        lockoutLevel: existing.lockoutLevel,
        temporaryLockCount: existing.temporaryLockCount,
      },
      current,
    );
    return {
      failedAttempts: decision.failedAttempts,
      firstFailedAt: existing.firstFailureAt,
      lockedUntil: decision.lockedUntil,
      lockoutLevel: decision.level,
      temporaryLockCount: decision.temporaryLockCount,
    };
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
