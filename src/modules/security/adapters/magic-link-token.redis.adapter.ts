/**
 * @file Redis/Keyv-backed magic link token adapter.
 */

import Keyv from 'keyv';
import { randomBytes } from 'node:crypto';
import type { MagicLinkTokenPort } from '../domain/ports/magic-link-token.port.js';
import {
  MagicLinkToken,
  MagicLinkPurpose,
} from '../domain/value-objects/magic-link-token.vo.js';

type KeyvLike = {
  get(key: string): Promise<unknown> | unknown;
  set(key: string, value: unknown, ttl?: number): Promise<unknown> | unknown;
  delete(key: string): Promise<boolean> | boolean;
};

interface Stored {
  subject: string;
  purpose: MagicLinkPurpose;
  expiresAt: number;
  consumed: boolean;
}

interface RedisOptions {
  keyv?: KeyvLike;
  namespace?: string;
  ttlMs?: number;
  redisUrl?: string;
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
      'ttlMs' in (value as Record<string, unknown>) ||
      'redisUrl' in (value as Record<string, unknown>))
  );
}

export class MagicLinkTokenRedisAdapter implements MagicLinkTokenPort {
  private readonly keyv: KeyvLike;
  private readonly namespace: string;
  private readonly ttlMs: number;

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
        if (typeof o.ttlMs === 'number') opts.ttlMs = o.ttlMs;
        if (o.redisUrl && !keyv) {
          keyv = new Keyv() as unknown as KeyvLike;
        }
      } else if (typeof arg === 'number') {
        opts.ttlMs = arg;
      } else if (typeof arg === 'string') {
        if (arg.startsWith('redis://') || arg.startsWith('rediss://')) {
          opts.redisUrl = arg;
          if (!keyv) keyv = new Keyv() as unknown as KeyvLike;
        } else {
          opts.namespace = arg;
        }
      }
    }
    this.keyv = keyv ?? (new Keyv() as unknown as KeyvLike);
    this.namespace = opts.namespace ?? 'nestjs-ddd:magic-link';
    this.ttlMs = opts.ttlMs ?? 15 * 60 * 1000;
  }

  private keyOf(token: string): string {
    return `${this.namespace}:${token}`;
  }

  public async issue(
    subject: string,
    purpose: MagicLinkPurpose,
  ): Promise<string> {
    const token = randomBytes(32).toString('hex');
    const entry: Stored = {
      subject,
      purpose,
      expiresAt: Date.now() + this.ttlMs,
      consumed: false,
    };
    try {
      await this.keyv.set(this.keyOf(token), entry, this.ttlMs);
    } catch {
      // ignore
    }
    return token;
  }

  public async find(token: string): Promise<MagicLinkToken | null> {
    let entry: Stored | null = null;
    try {
      const raw = await this.keyv.get(this.keyOf(token));
      if (raw && typeof raw === 'object') entry = raw as Stored;
    } catch {
      entry = null;
    }
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) return null;
    if (entry.consumed) return null;
    return new MagicLinkToken(
      token,
      entry.subject,
      entry.purpose,
      entry.expiresAt,
      entry.consumed,
    );
  }

  public async consume(token: string): Promise<MagicLinkToken | null> {
    let entry: Stored | null = null;
    try {
      const raw = await this.keyv.get(this.keyOf(token));
      if (raw && typeof raw === 'object') entry = raw as Stored;
    } catch {
      entry = null;
    }
    if (!entry) return null;
    if (entry.consumed) return null;
    if (Date.now() > entry.expiresAt) return null;
    entry.consumed = true;
    try {
      await this.keyv.delete(this.keyOf(token));
    } catch {
      // ignore
    }
    return new MagicLinkToken(
      token,
      entry.subject,
      entry.purpose,
      entry.expiresAt,
      true,
    );
  }
}

export const KeyvMagicLinkTokenAdapter = MagicLinkTokenRedisAdapter;
export const MagicLinkTokenKeyvAdapter = MagicLinkTokenRedisAdapter;
