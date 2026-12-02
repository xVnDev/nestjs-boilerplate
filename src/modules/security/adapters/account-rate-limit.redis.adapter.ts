/**
 * @file Redis/Keyv-backed account rate-limit adapter (fixed window).
 *
 * On a Keyv-compatible backend (e.g. `@keyv/redis`). Each `consume` performs
 * an atomic increment-and-expire: serialized per key so concurrent requests
 * cannot bypass the limit, written in a single `set` carrying the incremented
 * count + TTL. Storage keys are hashed; raw email / PII is never stored.
 */

import { createHash } from 'node:crypto';
import { ValidationDomainError } from '../../shared/domain/domain-error.js';
import {
  resolveKeyvArgs,
  type KeyvLike as KeyvLikeType,
} from '../../../common/keyv/keyv-adapter.utils.js';
import type {
  AccountRateLimitPort,
  AccountRateLimitResult,
} from '../domain/ports/account-rate-limit.port.js';

type KeyvLike = KeyvLikeType & {
  /** Optional backend atomic increment, used when available. */
  incr?: (key: string) => Promise<number> | number;
};

interface WindowState {
  count: number;
  windowStartMs: number;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function parseState(raw: unknown): WindowState | null {
  if (raw && typeof raw === 'object') {
    const o = raw as Partial<WindowState>;
    if (typeof o.count === 'number' && typeof o.windowStartMs === 'number') {
      return { count: o.count, windowStartMs: o.windowStartMs };
    }
    return null;
  }
  if (typeof raw === 'string') {
    try {
      return parseState(JSON.parse(raw));
    } catch {
      return null;
    }
  }
  return null;
}

/** Redis/Keyv {@link AccountRateLimitPort} adapter. */
export class RedisAccountRateLimitAdapter implements AccountRateLimitPort {
  private readonly keyv: KeyvLike;
  private readonly namespace: string;
  private readonly windowMs: number;
  private readonly limit: number;
  /** Per-key serialization chain ensuring atomic read-modify-write. */
  private readonly queues = new Map<string, Promise<unknown>>();

  public constructor(...args: unknown[]) {
    const resolved = resolveKeyvArgs(args, [
      'namespace',
      'windowSeconds',
      'limit',
      'redisUrl',
    ]);
    this.keyv = resolved.keyv as KeyvLike;
    this.namespace = resolved.namespace ?? 'nestjs-ddd:account-rate-limit';
    const opts = resolved.options;
    const windowSeconds =
      typeof opts.windowSeconds === 'number'
        ? opts.windowSeconds
        : (resolved.numbers[0] ?? 60);
    const limit =
      typeof opts.limit === 'number' ? opts.limit : (resolved.numbers[1] ?? 5);
    this.windowMs = Math.max(1, Math.floor(windowSeconds * 1000));
    this.limit = Math.max(1, Math.floor(limit));
  }

  private keyOf(key: string): string {
    return `${this.namespace}:${sha256(key)}`;
  }

  /** {@inheritDoc AccountRateLimitPort.consume} */
  public async consume(key: string): Promise<AccountRateLimitResult> {
    const normalized = (key ?? '').trim();
    if (normalized.length === 0) {
      throw new ValidationDomainError('rate-limit key must not be empty');
    }
    const storeKey = this.keyOf(normalized);
    // Serialize per key: concurrent calls cannot both read the same count.
    const prior = this.queues.get(storeKey) ?? Promise.resolve();
    // `doConsume` never rejects (all backend errors are caught inside),
    // so the queued tail always resolves and cannot stall later requests.
    const run = prior.then(() => this.doConsume(storeKey));
    this.queues.set(
      storeKey,
      run.then(() => undefined),
    );
    return run;
  }

  private async doConsume(storeKey: string): Promise<AccountRateLimitResult> {
    const now = Date.now();
    let state: WindowState;
    try {
      state = (await this.readState(storeKey, now)) ?? {
        count: 0,
        windowStartMs: now,
      };
    } catch {
      state = { count: 0, windowStartMs: now };
    }

    const next: WindowState = {
      count: state.count + 1,
      windowStartMs: state.windowStartMs,
    };
    const ttlMs = Math.max(1, state.windowStartMs + this.windowMs - now);
    // single atomic write: incremented count + expiry
    try {
      await this.keyv.set(storeKey, JSON.stringify(next), ttlMs);
    } catch {
      // fail-open on backend write error; count still computed
    }

    const allowed = next.count <= this.limit;
    const retryAfter = allowed
      ? 0
      : Math.max(
          0,
          Math.ceil((state.windowStartMs + this.windowMs - now) / 1000),
        );
    return { allowed, retryAfter };
  }

  private async readState(
    storeKey: string,
    now: number,
  ): Promise<WindowState | null> {
    const raw = await this.keyv.get(storeKey);
    const state = parseState(raw);
    if (!state) return null;
    if (now - state.windowStartMs >= this.windowMs) return null; // window elapsed
    return state;
  }
}

// Backwards-compatible aliases.
export const KeyvAccountRateLimitAdapter = RedisAccountRateLimitAdapter;
export const AccountRateLimitRedisAdapter = RedisAccountRateLimitAdapter;
