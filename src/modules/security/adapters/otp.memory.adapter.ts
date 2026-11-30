/**
 * @file In-memory OTP adapter.
 */

import { createHash, randomInt } from 'node:crypto';
import type { OtpPort } from '../domain/ports/otp.port.js';
import { OtpPurpose } from '../domain/value-objects/otp-challenge.vo.js';

interface MemClock {
  now(): Date | number;
}

interface MemOptions {
  ttlMs?: number;
  ttl?: number;
  maxAttempts?: number;
  clock?: MemClock;
}

function toMs(now: Date | number): number {
  return now instanceof Date ? now.getTime() : Number(now);
}

function hashSubject(subject: string, purpose: OtpPurpose): string {
  return createHash('sha256')
    .update(`${String(subject).trim().toLowerCase()}:${purpose}`)
    .digest('hex');
}

function hashCode(code: string): string {
  return createHash('sha256').update(String(code)).digest('hex');
}

export class OtpMemoryAdapter implements OtpPort {
  private readonly store = new Map<
    string,
    { codeHash: string; expiresAt: number; attempts: number; maxAttempts: number }
  >();
  private readonly ttlMs: number;
  private readonly maxAttempts: number;
  private readonly clock: MemClock;

  public constructor(...args: unknown[]) {
    let ttlMs = 5 * 60 * 1000;
    let maxAttempts = 5;
    let clock: MemClock | undefined;
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (typeof arg === 'number') {
        if (ttlMs === 5 * 60 * 1000 && arg > 1000) ttlMs = arg;
        else maxAttempts = arg;
      } else if (typeof arg === 'object') {
        const o = arg as MemOptions & MemClock;
        if (typeof o.ttlMs === 'number') ttlMs = o.ttlMs;
        if (typeof o.ttl === 'number') ttlMs = o.ttl;
        if (typeof o.maxAttempts === 'number') maxAttempts = o.maxAttempts;
        if (typeof o.now === 'function') clock = o as MemClock;
        else if (o.clock && typeof o.clock.now === 'function') clock = o.clock;
      }
    }
    this.ttlMs = ttlMs;
    this.maxAttempts = maxAttempts;
    this.clock = clock ?? { now: () => Date.now() };
  }

  private now(): number {
    return toMs(this.clock.now());
  }

  private key(subject: string, purpose: OtpPurpose): string {
    return hashSubject(subject, purpose);
  }

  public async issue(subject: string, purpose: OtpPurpose): Promise<string> {
    const key = this.key(subject, purpose);
    // resend invalidates prior
    this.store.delete(key);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    this.store.set(key, {
      codeHash: hashCode(code),
      expiresAt: this.now() + this.ttlMs,
      attempts: 0,
      maxAttempts: this.maxAttempts,
    });
    return code;
  }

  public async verify(
    code: string,
    subject: string,
    purpose: OtpPurpose,
  ): Promise<boolean> {
    const key = this.key(subject, purpose);
    const entry = this.store.get(key);
    if (!entry) return false;
    const now = this.now();
    if (now > entry.expiresAt) {
      this.store.delete(key);
      return false;
    }
    if (entry.attempts >= entry.maxAttempts) {
      return false;
    }
    entry.attempts += 1;
    const ok = hashCode(code) === entry.codeHash;
    if (ok) {
      // single-use
      this.store.delete(key);
    }
    return ok;
  }

  public async invalidate(subject: string, purpose: OtpPurpose): Promise<void> {
    this.store.delete(this.key(subject, purpose));
  }
}