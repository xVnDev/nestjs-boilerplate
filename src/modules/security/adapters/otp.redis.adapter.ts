/**
 * @file Redis/Keyv-backed OTP adapter.
 */

import Keyv from 'keyv';
import { createHash, randomInt } from 'node:crypto';
import type { OtpPort } from '../domain/ports/otp.port.js';
import { OtpPurpose } from '../domain/value-objects/otp-challenge.vo.js';

type KeyvLike = {
  get(key: string): Promise<unknown> | unknown;
  set(key: string, value: unknown, ttl?: number): Promise<unknown> | unknown;
  delete(key: string): Promise<boolean> | boolean;
};

interface StoredEntry {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  maxAttempts: number;
}

interface RedisOptions {
  keyv?: KeyvLike;
  namespace?: string;
  ttlMs?: number;
  maxAttempts?: number;
  redisUrl?: string;
}

function toMs(value: unknown): number {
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
      'ttlMs' in (value as Record<string, unknown>) ||
      'maxAttempts' in (value as Record<string, unknown>) ||
      'redisUrl' in (value as Record<string, unknown>))
  );
}

function hashSubject(subject: string, purpose: OtpPurpose): string {
  return createHash('sha256')
    .update(`${String(subject).trim().toLowerCase()}:${purpose}`)
    .digest('hex');
}

function hashCode(code: string): string {
  return createHash('sha256').update(String(code)).digest('hex');
}

export class OtpRedisAdapter implements OtpPort {
  private readonly keyv: KeyvLike;
  private readonly namespace: string;
  private readonly ttlMs: number;
  private readonly maxAttempts: number;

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
        if (typeof o.maxAttempts === 'number') opts.maxAttempts = o.maxAttempts;
        if (o.redisUrl && !keyv) {
          keyv = new Keyv() as unknown as KeyvLike;
        }
      } else if (typeof arg === 'number') {
        if (opts.ttlMs === undefined) opts.ttlMs = arg;
        else if (opts.maxAttempts === undefined) opts.maxAttempts = arg;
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
    this.namespace = opts.namespace ?? 'nestjs-ddd:otp';
    this.ttlMs = opts.ttlMs ?? 5 * 60 * 1000;
    this.maxAttempts = opts.maxAttempts ?? 5;
  }

  private keyOf(subject: string, purpose: OtpPurpose): string {
    return `${this.namespace}:${hashSubject(subject, purpose)}`;
  }

  public async issue(subject: string, purpose: OtpPurpose): Promise<string> {
    const key = this.keyOf(subject, purpose);
    // resend invalidates prior
    try {
      await this.keyv.delete(key);
    } catch {
      // ignore
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const entry: StoredEntry = {
      codeHash: hashCode(code),
      expiresAt: Date.now() + this.ttlMs,
      attempts: 0,
      maxAttempts: this.maxAttempts,
    };
    try {
      await this.keyv.set(key, entry, this.ttlMs);
    } catch {
      // ignore
    }
    return code;
  }

  public async verify(
    code: string,
    subject: string,
    purpose: OtpPurpose,
  ): Promise<boolean> {
    const key = this.keyOf(subject, purpose);
    let entry: StoredEntry | null = null;
    try {
      const raw = await this.keyv.get(key);
      if (raw && typeof raw === 'object') entry = raw as StoredEntry;
    } catch {
      entry = null;
    }
    if (!entry) return false;
    if (Date.now() > entry.expiresAt) {
      try {
        await this.keyv.delete(key);
      } catch {
        // ignore
      }
      return false;
    }
    if (entry.attempts >= entry.maxAttempts) return false;
    entry.attempts += 1;
    const ok = hashCode(code) === entry.codeHash;
    if (ok) {
      try {
        await this.keyv.delete(key);
      } catch {
        // ignore
      }
    } else {
      try {
        await this.keyv.set(key, entry, Math.max(1, entry.expiresAt - Date.now()));
      } catch {
        // ignore
      }
    }
    return ok;
  }

  public async invalidate(subject: string, purpose: OtpPurpose): Promise<void> {
    try {
      await this.keyv.delete(this.keyOf(subject, purpose));
    } catch {
      // ignore
    }
  }
}

export const KeyvOtpAdapter = OtpRedisAdapter;
export const OtpKeyvAdapter = OtpRedisAdapter;