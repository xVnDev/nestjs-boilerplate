/**
 * @file Redis password reset token adapter (Keyv-backed).
 */

import Keyv from 'keyv';
import { randomBytes } from 'node:crypto';
import type { PasswordResetTokenPort } from './password-reset-token.port.js';

type KeyvLike = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, ttl?: number): Promise<unknown>;
  delete(key: string): Promise<boolean>;
  has?(key: string): Promise<boolean>;
};

interface RedisPasswordResetTokenOptions {
  keyv?: KeyvLike;
  namespace?: string;
  redisUrl?: string;
}

export class RedisPasswordResetTokenAdapter implements PasswordResetTokenPort {
  private readonly keyv: KeyvLike;
  private readonly namespace: string;

  public constructor(
    keyvOrOptions:
      | KeyvLike
      | RedisPasswordResetTokenOptions = {} as never,
    namespace?: string,
  ) {
    if (
      keyvOrOptions &&
      typeof keyvOrOptions === 'object' &&
      ('get' in keyvOrOptions || 'set' in keyvOrOptions)
    ) {
      this.keyv = keyvOrOptions as KeyvLike;
      this.namespace = namespace ?? 'nestjs-ddd:password-reset';
    } else {
      const opts = (keyvOrOptions ?? {}) as RedisPasswordResetTokenOptions;
      if (opts.keyv) {
        this.keyv = opts.keyv;
      } else if (opts.redisUrl) {
        this.keyv = new Keyv() as unknown as KeyvLike;
      } else {
        this.keyv = new Keyv() as unknown as KeyvLike;
      }
      this.namespace = opts.namespace ?? namespace ?? 'nestjs-ddd:password-reset';
    }
  }

  private prefix(token: string): string {
    return `${this.namespace}:${token}`;
  }

  public async issue(userId: string, ttl: number): Promise<string> {
    const token = randomBytes(32).toString('hex');
    const ttlMs = Math.max(0, (Number.isFinite(ttl) ? ttl : 0) * 1000);
    await this.keyv.set(this.prefix(token), userId, ttlMs);
    return token;
  }

  public async consume(token: string): Promise<string | null> {
    const key = this.prefix(token);
    let value: unknown;
    if (typeof this.keyv.has === 'function' && !(await this.keyv.has(key))) {
      // fall through to get for compatibility
    }
    value = await this.keyv.get(key);
    if (value === undefined || value === null) return null;
    await this.keyv.delete(key);
    return String(value);
  }
}

// Backwards-compatible alias.
export const KeyvPasswordResetTokenAdapter = RedisPasswordResetTokenAdapter;
