/**
 * @file Redis/Keyv-backed OTP adapter.
 */

import type { OtpPort } from '../domain/ports/otp.port.js';
import { OtpPurpose } from '../domain/value-objects/otp-challenge.vo.js';
import { generateOtpCode, hashOtpCode, hashOtpSubject } from './otp-utils.js';
import {
  resolveKeyvArgs,
  type KeyvLike as KeyvLikeType,
} from '../../../common/keyv/keyv-adapter.utils.js';

type KeyvLike = KeyvLikeType;

interface StoredEntry {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  maxAttempts: number;
}

export class OtpRedisAdapter implements OtpPort {
  private readonly keyv: KeyvLike;
  private readonly namespace: string;
  private readonly ttlMs: number;
  private readonly maxAttempts: number;

  public constructor(...args: unknown[]) {
    const resolved = resolveKeyvArgs(args, [
      'namespace',
      'ttlMs',
      'maxAttempts',
      'redisUrl',
    ]);
    this.keyv = resolved.keyv;
    this.namespace = resolved.namespace ?? 'nestjs-ddd:otp';
    const opts = resolved.options;
    this.ttlMs =
      (typeof opts.ttlMs === 'number' ? opts.ttlMs : resolved.numbers[0]) ??
      5 * 60 * 1000;
    this.maxAttempts =
      (typeof opts.maxAttempts === 'number'
        ? opts.maxAttempts
        : resolved.numbers[1]) ?? 5;
  }

  private keyOf(subject: string, purpose: OtpPurpose): string {
    return `${this.namespace}:${hashOtpSubject(subject, purpose)}`;
  }

  public async issue(subject: string, purpose: OtpPurpose): Promise<string> {
    const key = this.keyOf(subject, purpose);
    // resend invalidates prior
    try {
      await this.keyv.delete(key);
    } catch {
      // ignore
    }
    const code = generateOtpCode();
    const entry: StoredEntry = {
      codeHash: hashOtpCode(code),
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
    const ok = hashOtpCode(code) === entry.codeHash;
    if (ok) {
      try {
        await this.keyv.delete(key);
      } catch {
        // ignore
      }
    } else {
      try {
        await this.keyv.set(
          key,
          entry,
          Math.max(1, entry.expiresAt - Date.now()),
        );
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
