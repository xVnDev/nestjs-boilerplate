/**
 * @file In-memory password reset token fallback adapter.
 */

import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { Clock } from '../clock.port.js';
import type { PasswordResetTokenPort } from './password-reset-token.port.js';

interface StoredEntry {
  userId: string;
  expiresAt: number;
}

interface InMemoryPasswordResetTokenOptions {
  clock?: Clock | { now(): Date | number };
  namespace?: string;
}

function toMillis(now: Date | number): number {
  return now instanceof Date ? now.getTime() : Number(now);
}

function isClock(value: unknown): value is Clock | { now(): Date | number } {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as { now?: unknown }).now === 'function'
  );
}

function isOptions(value: unknown): value is InMemoryPasswordResetTokenOptions {
  return (
    !!value &&
    typeof value === 'object' &&
    !isClock(value) &&
    ('clock' in (value as Record<string, unknown>) ||
      'namespace' in (value as Record<string, unknown>))
  );
}

@Injectable()
export class InMemoryPasswordResetTokenAdapter implements PasswordResetTokenPort {
  private readonly store = new Map<string, StoredEntry>();
  private readonly clock: { now(): Date | number };
  private readonly namespace: string;

  public constructor(...args: unknown[]) {
    const opts: InMemoryPasswordResetTokenOptions = {};
    for (const arg of args) {
      if (arg === undefined) continue;
      if (isClock(arg)) {
        opts.clock = arg as InMemoryPasswordResetTokenOptions['clock'];
      } else if (isOptions(arg)) {
        const o = arg as InMemoryPasswordResetTokenOptions;
        if (o.clock) opts.clock = o.clock;
        if (o.namespace) opts.namespace = o.namespace;
      } else if (typeof arg === 'string') {
        opts.namespace = arg;
      }
    }
    this.clock = (opts.clock as { now(): Date | number }) ?? {
      now: () => new Date(),
    };
    this.namespace = opts.namespace ?? 'nestjs-ddd:password-reset';
  }

  private now(): number {
    return toMillis(this.clock.now());
  }

  private prefix(token: string): string {
    return `${this.namespace}:${token}`;
  }

  public async issue(userId: string, ttl: number): Promise<string> {
    const token = randomBytes(32).toString('hex');
    const ttlMs = (Number.isFinite(ttl) ? ttl : 0) * 1000;
    this.store.set(this.prefix(token), {
      userId,
      expiresAt: this.now() + ttlMs,
    });
    return token;
  }

  public async consume(token: string): Promise<string | null> {
    const key = this.prefix(token);
    const entry = this.store.get(key);
    if (!entry) return null;
    // Atomic single-use: remove before validity check.
    this.store.delete(key);
    if (entry.expiresAt <= this.now()) return null;
    return entry.userId;
  }
}
