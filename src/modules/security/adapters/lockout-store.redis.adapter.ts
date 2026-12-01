/**
 * @file Redis/Keyv-backed lockout store adapter.
 */

import { hashLockoutKey } from '../domain/ports/lockout-store.port.js';
import type { LockoutStorePort } from '../domain/ports/lockout-store.port.js';
import { LockoutPolicy } from '../domain/lockout-policy.js';
import {
  resolveKeyvArgs,
  type KeyvLike as KeyvLikeType,
} from '../../../common/keyv/keyv-adapter.utils.js';

type KeyvLike = KeyvLikeType;

interface StoredEntry {
  failures: number;
  firstFailureAt: number;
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
      policyOpts.lockSeconds === undefined
    ) {
      policyOpts.lockSeconds = resolved.numbers[2];
    }
    this.policy = new LockoutPolicy(policyOpts);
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
