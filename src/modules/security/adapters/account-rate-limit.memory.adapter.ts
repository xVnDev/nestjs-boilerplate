/**
 * @file In-memory account rate-limit adapter (fixed window).
 *
 * Production-shaped fallback. Keys are hashed before storage; raw email or
 * other PII is never used as a key.
 */

import { createHash } from 'node:crypto';
import { ValidationDomainError } from '../../shared/domain/domain-error.js';
import type {
  AccountRateLimitPort,
  AccountRateLimitResult,
} from '../domain/ports/account-rate-limit.port.js';

interface WindowState {
  count: number;
  windowStartMs: number;
}

interface MemoryClock {
  now(): Date | number;
}

export interface InMemoryAccountRateLimitOptions {
  windowSeconds?: number;
  limit?: number;
  clock?: MemoryClock;
  namespace?: string;
}

function toMillis(now: Date | number): number {
  return now instanceof Date ? now.getTime() : Number(now);
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Production-shaped in-memory {@link AccountRateLimitPort} fallback. */
export class InMemoryAccountRateLimitAdapter implements AccountRateLimitPort {
  private readonly store = new Map<string, WindowState>();
  private readonly windowMs: number;
  private readonly limit: number;
  private readonly clock: MemoryClock;
  private readonly namespace: string;

  public constructor(...args: unknown[]) {
    let windowSeconds = 60;
    let limit = 5;
    let clock: MemoryClock | undefined;
    let namespace = 'nestjs-ddd:account-rate-limit';
    for (const arg of args) {
      if (arg === undefined) continue;
      if (typeof arg === 'number') {
        if (windowSeconds === 60) windowSeconds = arg;
        else if (limit === 5) limit = arg;
      } else if (typeof arg === 'string') {
        namespace = arg;
      } else if (arg && typeof arg === 'object') {
        const o = arg as InMemoryAccountRateLimitOptions;
        if (typeof o.windowSeconds === 'number')
          windowSeconds = o.windowSeconds;
        if (typeof o.limit === 'number') limit = o.limit;
        if (o.clock && typeof o.clock.now === 'function') clock = o.clock;
        if (typeof o.namespace === 'string') namespace = o.namespace;
      }
    }
    this.windowMs = Math.max(1, Math.floor(windowSeconds * 1000));
    this.limit = Math.max(1, Math.floor(limit));
    this.clock = clock ?? { now: () => Date.now() };
    this.namespace = namespace;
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
    const now = toMillis(this.clock.now());
    const storeKey = this.keyOf(normalized);
    let state = this.store.get(storeKey);
    if (!state || now - state.windowStartMs >= this.windowMs) {
      state = { count: 0, windowStartMs: now };
    }
    state = { count: state.count + 1, windowStartMs: state.windowStartMs };
    this.store.set(storeKey, state);

    const allowed = state.count <= this.limit;
    const retryAfter = allowed
      ? 0
      : Math.max(
          0,
          Math.ceil((state.windowStartMs + this.windowMs - now) / 1000),
        );
    return { allowed, retryAfter };
  }
}

// Backwards-compatible aliases.
export const MemoryAccountRateLimitAdapter = InMemoryAccountRateLimitAdapter;
export const AccountRateLimitMemoryAdapter = InMemoryAccountRateLimitAdapter;
