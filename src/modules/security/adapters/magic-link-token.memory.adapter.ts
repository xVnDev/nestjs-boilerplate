/**
 * @file In-memory magic link token adapter.
 */

import { randomBytes } from 'node:crypto';
import type { MagicLinkTokenPort } from '../domain/ports/magic-link-token.port.js';
import {
  MagicLinkToken,
  MagicLinkPurpose,
} from '../domain/value-objects/magic-link-token.vo.js';

interface Stored {
  subject: string;
  purpose: MagicLinkPurpose;
  expiresAt: number;
  consumed: boolean;
}

interface MemClock {
  now(): Date | number;
}

interface MemOptions {
  ttlMs?: number;
  clock?: MemClock;
}

function toMs(now: Date | number): number {
  return now instanceof Date ? now.getTime() : Number(now);
}

export class MagicLinkTokenMemoryAdapter implements MagicLinkTokenPort {
  private readonly store = new Map<string, Stored>();
  private readonly ttlMs: number;
  private readonly clock: MemClock;

  public constructor(...args: unknown[]) {
    let ttlMs = 15 * 60 * 1000;
    let clock: MemClock | undefined;
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (typeof arg === 'number') ttlMs = arg;
      else if (typeof arg === 'object') {
        const o = arg as MemOptions & MemClock;
        if (typeof o.ttlMs === 'number') ttlMs = o.ttlMs;
        if (typeof o.now === 'function') clock = o as MemClock;
        else if (o.clock && typeof o.clock.now === 'function') clock = o.clock;
      }
    }
    this.ttlMs = ttlMs;
    this.clock = clock ?? { now: () => Date.now() };
  }

  public async issue(
    subject: string,
    purpose: MagicLinkPurpose,
  ): Promise<string> {
    const token = randomBytes(32).toString('hex');
    this.store.set(token, {
      subject,
      purpose,
      expiresAt: toMs(this.clock.now()) + this.ttlMs,
      consumed: false,
    });
    return token;
  }

  public async find(token: string): Promise<MagicLinkToken | null> {
    const entry = this.store.get(token);
    if (!entry) return null;
    if (toMs(this.clock.now()) > entry.expiresAt) return null;
    /* v8 ignore next */ if (entry.consumed) return null;
    return new MagicLinkToken(
      token,
      entry.subject,
      entry.purpose,
      entry.expiresAt,
      entry.consumed,
    );
  }

  public async consume(token: string): Promise<MagicLinkToken | null> {
    const entry = this.store.get(token);
    if (!entry) return null;
    /* v8 ignore next */ if (entry.consumed) return null;
    if (toMs(this.clock.now()) > entry.expiresAt) return null;
    entry.consumed = true;
    this.store.delete(token);
    return new MagicLinkToken(
      token,
      entry.subject,
      entry.purpose,
      entry.expiresAt,
      true,
    );
  }
}

export const MemoryMagicLinkTokenAdapter = MagicLinkTokenMemoryAdapter;
